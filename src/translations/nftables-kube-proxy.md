---
title: NFTables mode for kube-proxy
date: 2026-12-15
---

- 원문은 [Kubernetes의 원 글](https://kubernetes.io/blog/2025/02/28/nftables-kube-proxy/)을 확인해주세요.
- Dan Winship(Red Hat)이 2025년 2월 28일에 발표한 글을 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)에 따라 한국어로 옮겼습니다. 기능 상태와 향후 계획은 원문 발행 당시를 기준으로 합니다.

Kubernetes 1.29에서 kube-proxy의 새로운 nftables 모드가 알파 기능으로 도입됐습니다. 현재는 베타 단계이며 1.33에서 정식 출시(GA)될 것으로 예상합니다. 이 모드는 iptables 모드의 오랜 성능 문제를 해결합니다. 비교적 최신 커널을 쓰는 시스템이라면 누구나 한번 사용해 보길 권합니다. 다만 호환성 때문에 nftables가 정식 출시된 뒤에도 *기본값*은 여전히 iptables입니다.

## 왜 nftables인가? 1부 — 데이터 플레인 지연 시간

iptables API는 간단한 방화벽을 구현하기 위해 설계됐습니다. 그래서 Service가 수만 개에 이르는 대규모 Kubernetes 클러스터에서 Service 프록시 역할을 맡기기에는 확장성에 한계가 있습니다.

일반적으로 kube-proxy가 iptables 모드에서 생성하는 규칙의 수는 Service 수와 전체 엔드포인트 수를 합한 값에 비례합니다. 특히 최상위에는 패킷의 목적지가 될 수 있는 Service IP와 포트 조합마다 하나씩 확인 규칙이 있습니다.

```
# If the packet is addressed to 172.30.0.41:80, then jump to the chain
# KUBE-SVC-XPGD46QRK7WJZT7O for further processing
-A KUBE-SERVICES -m comment --comment "namespace1/service1:p80 cluster IP" -m tcp -p tcp -d 172.30.0.41 --dport 80 -j KUBE-SVC-XPGD46QRK7WJZT7O

# If the packet is addressed to 172.30.0.42:443, then...
-A KUBE-SERVICES -m comment --comment "namespace2/service2:p443 cluster IP" -m tcp -p tcp -d 172.30.0.42 --dport 443 -j KUBE-SVC-GNZBNJ2PO5MGZ6GT

# etc...
-A KUBE-SERVICES -m comment --comment "namespace3/service3:p80 cluster IP" -m tcp -p tcp -d 172.30.0.43 --dport 80 -j KUBE-SVC-X27LE4BHSL4DOUIK
```

Service 수를 n이라고 하면, 커널이 들어온 패킷을 모든 Service 규칙과 대조하는 데 걸리는 시간은 **O(n)입니다**. Service가 많아질수록 새 연결의 첫 패킷을 처리할 때 평균 지연 시간과 최대 지연 시간이 모두 늘어납니다. 최선과 평균, 최악의 경우 사이에 얼마나 차이가 나는지는 주로 해당 Service IP 주소가 `KUBE-SERVICES` 체인의 앞쪽에 있는지 뒤쪽에 있는지에 달려 있습니다.

![클러스터 규모별로 본 kube-proxy iptables 모드의 첫 패킷 지연 시간 백분위수](https://kubernetes.io/blog/2025/02/28/nftables-kube-proxy/iptables-only.svg)

nftables에서는 보통 이런 규칙 집합을 작성할 때 규칙을 *하나만* 두고, 패킷을 어디로 보낼지 ‘판정 맵(verdict map)’을 조회해 결정합니다.

```
table ip kube-proxy {

        # The service-ips verdict map indicates the action to take for each matching packet.
	map service-ips {
		type ipv4_addr . inet_proto . inet_service : verdict
		comment "ClusterIP, ExternalIP and LoadBalancer IP traffic"
		elements = { 172.30.0.41 . tcp . 80 : goto service-ULMVA6XW-namespace1/service1/tcp/p80,
                             172.30.0.42 . tcp . 443 : goto service-42NFTM6N-namespace2/service2/tcp/p443,
                             172.30.0.43 . tcp . 80 : goto service-4AT6LBPK-namespace3/service3/tcp/p80,
                             ... }
        }

        # Now we just need a single rule to process all packets matching an
        # element in the map. (This rule says, "construct a tuple from the
        # destination IP address, layer 4 protocol, and destination port; look
        # that tuple up in "service-ips"; and if there's a match, execute the
        # associated verdict.)
	chain services {
		ip daddr . meta l4proto . th dport vmap @service-ips
	}

        ...
}
```

규칙이 하나뿐이고 맵 조회 시간도 대략 **O(1)로 일정하므로** 클러스터 규모와 관계없이 패킷 처리 시간은 거의 일정합니다. 최선과 평균, 최악의 경우에도 차이가 거의 없습니다.

![클러스터 규모별로 본 kube-proxy nftables 모드의 첫 패킷 지연 시간 백분위수](https://kubernetes.io/blog/2025/02/28/nftables-kube-proxy/nftables-only.svg)

그런데 두 그래프의 세로축 눈금이 얼마나 다른지 주목해 보세요. Service가 5,000개인 클러스터와 10,000개인 클러스터에서 nftables의 p50(중앙값) 지연 시간은 iptables의 p01(거의 최선의 경우)과 비슷합니다. Service가 30,000개인 클러스터에서는 nftables의 p99(거의 최악의 경우) 지연 시간이 iptables의 p01보다도 몇 마이크로초 짧습니다. 두 결과를 한 그래프에 그려 보면 nftables의 수치는 눈을 크게 뜨고 봐야 겨우 보일 정도입니다.

![클러스터 규모에 따른 kube-proxy iptables 모드와 nftables 모드의 첫 패킷 지연 시간 백분위수 비교](https://kubernetes.io/blog/2025/02/28/nftables-kube-proxy/iptables-vs-nftables.svg)

## 왜 nftables인가? 2부 — 컨트롤 플레인 지연 시간

대규모 클러스터에서 데이터 플레인의 지연 시간이 줄어드는 것도 반가운 일입니다. 하지만 iptables 모드로 kube-proxy를 쓰다 보면 다른 문제로 인해 클러스터를 그 정도 규모로 키우기조차 어려운 경우가 많습니다. Service와 엔드포인트가 바뀔 때 kube-proxy가 새 iptables 규칙을 적용하는 데 시간이 걸리기 때문입니다.

Service 수와 엔드포인트 수를 합한 값을 n이라고 합시다. iptables와 nftables 모두 실제 규칙과 관련 데이터를 포함한 규칙 집합의 전체 크기는 **O(n)입니다**. 원래 iptables 백엔드는 업데이트할 때마다 모든 규칙을 다시 썼습니다. Service가 수만 개라면 iptables 규칙은 수십만 개에 달할 수도 있습니다.

Kubernetes 1.26부터는 변경되지 않은 규칙 *대부분*을 업데이트 대상에서 제외할 수 있도록 kube-proxy를 개선하기 시작했습니다. 하지만 `iptables-restore`를 API로 쓰는 데 따르는 제약 탓에 매번 전송할 업데이트의 크기는 여전히 **O(n)입니다**. 여기서 n은 Service 수입니다. 이전보다 상수 계수가 눈에 띄게 작아지기는 했습니다. 이렇게 최적화한 뒤에도 kube-proxy가 온종일 iptables 업데이트를 적용하는 데만 시간을 쓰지 않도록 `minSyncPeriod` 설정을 조정해야 할 때가 있습니다.

nftables API를 쓰면 훨씬 더 세밀하게 변경분만 업데이트할 수 있습니다. nftables 모드에서 kube-proxy가 전송하는 업데이트의 크기도 **O(n)입니다**. 다만 여기서 n은 마지막 동기화 이후 *변경된* Service 수와 엔드포인트 수의 합입니다. 클러스터에 있는 Service와 엔드포인트의 전체 개수는 영향을 주지 않습니다. 또 nftables API는 구성 요소마다 전용 테이블을 둘 수 있어 iptables에서처럼 구성 요소끼리 전역 잠금을 두고 경합할 일도 없습니다. 덕분에 kube-proxy가 iptables를 쓸 때보다 훨씬 효율적으로 업데이트를 적용할 수 있습니다.

(아쉽게도 이 부분은 보여 드릴 만한 멋진 그래프가 없습니다.)

## nftables 도입을 망설일 만한 이유

그렇다고 지금 당장 nftables 백엔드로 전환하기에는 몇 가지 걸리는 점이 있습니다.

첫째, 코드가 아직 비교적 새롭습니다. 단위 테스트가 충분히 갖춰져 있고 저희 CI 시스템에서도 정상적으로 동작하며 실제 환경에서 사용해 본 사용자도 여럿 있습니다. 하지만 iptables 백엔드에 비하면 실제 사용 사례가 턱없이 적습니다. 그래서 iptables 백엔드만큼 안정적이고 버그가 적다고 장담할 수는 없습니다.

둘째, 오래된 Linux 배포판에서는 nftables 모드가 작동하지 않습니다. 현재는 커널 5.13 이상이 필요합니다. 또 `nft` 명령줄 도구의 초기 버전에 버그가 있어 호스트 파일 시스템에 1.0.0 미만 버전의 `nft`가 설치된 노드에서는 kube-proxy를 nftables 모드로 실행하면 안 됩니다. 시스템에서 nftables를 사용하는 다른 구성 요소에 kube-proxy가 영향을 줄 수 있기 때문입니다.

셋째, 클러스터의 다른 네트워킹 구성 요소가 아직 kube-proxy의 nftables 모드를 지원하지 않을 수 있습니다. Pod 네트워크나 NetworkPolicy 구현체가 그 예입니다. 각 구성 요소의 문서나 포럼, 버그 추적 시스템에서 nftables 모드와 관련된 문제가 있는지 확인하세요. 대부분은 문제가 없을 겁니다. kube-proxy의 iptables 규칙에 직접 접근하거나 규칙을 덮어쓰려고 하지 않는다면 kube-proxy가 iptables를 쓰든 nftables를 쓰든 상관없기 때문입니다. 다만 아직 업데이트되지 않은 관측 및 모니터링 도구는 kube-proxy가 nftables 모드로 실행될 때 iptables 모드에서보다 적은 데이터를 제공할 수 있습니다.

마지막으로 kube-proxy의 nftables 모드는 의도적으로 iptables 모드와 100% 호환되지는 *않습니다*. kube-proxy의 오래된 기능 중에는 기본 동작이 보안이나 성능, 직관성 면에서 아쉬워도 기본값을 바꾸면 호환성이 깨질 것 같아 그대로 둔 것들이 있습니다. nftables 모드는 사용자가 직접 선택해야 하므로, 변화를 예상하지 못한 사용자에게 영향을 주지 않고도 이런 기본값을 바로잡을 기회가 생겼습니다.

대표적인 예가 NodePort Service의 기본 동작입니다. iptables 모드에서는 127.0.0.1을 포함한 노드의 모든 IP로 접속할 수 있었지만 nftables 모드에서는 각 노드의 기본 IP로만 접속할 수 있습니다. [kube-proxy 문서](https://kubernetes.io/docs/reference/networking/virtual-ips/#migrating-from-iptables-mode-to-nftables)에서 자세한 내용을 확인할 수 있습니다. 동작이 달라진 기능에 의존하고 있는지 판단하려면 어떤 지표를 살펴봐야 하는지, 이전과 더 비슷하게 동작하도록 하려면 어떤 설정을 바꿀 수 있는지도 설명합니다.

## nftables 모드 사용해 보기

직접 사용해 볼 준비가 되셨나요? Kubernetes 1.31 이상에서는 kube-proxy에 `--proxy-mode nftables`를 전달하거나 kube-proxy 설정 파일에 `mode: nftables`를 지정하면 됩니다.

kubeadm으로 클러스터를 구성한다면 kubeadm 문서에서 [`kubeadm init`에 `KubeProxyConfiguration`을 전달하는 방법](https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/control-plane-flags/#customizing-kube-proxy)을 확인하세요. [kind로 nftables 기반 클러스터를 배포](https://kind.sigs.k8s.io/docs/user/configuration/#kube-proxy-mode)할 수도 있습니다.

기존 클러스터에서도 kube-proxy 설정을 변경하고 kube-proxy Pod를 재시작하면 iptables나 ipvs 모드에서 nftables 모드로 전환할 수 있습니다. 노드를 재부팅할 필요는 없습니다. kube-proxy가 nftables 모드로 다시 시작하면서 기존 iptables 또는 ipvs 규칙을 삭제하기 때문입니다. 나중에 iptables나 ipvs 모드로 되돌리면 마찬가지로 기존 nftables 규칙을 삭제합니다.

## 향후 계획

앞서 이야기했듯 지금 kube-proxy에서 *가장 좋은* 모드는 nftables이지만 *기본값*은 아닙니다. 아직 기본값을 변경할 계획도 없습니다. 앞으로도 오랫동안 iptables 모드를 지원할 예정입니다.

kube-proxy의 IPVS 모드가 앞으로 어떻게 될지는 그보다 불확실합니다. IPVS가 iptables보다 나은 점은 주로 속도였습니다. 하지만 IPVS 아키텍처와 API에는 kube-proxy의 용도에 맞지 않는 부분이 있었습니다. 가령 `kube-ipvs0` 장치에 *모든* Service IP 주소를 할당해야 했습니다. Kubernetes가 Service 트래픽을 프록시할 때 요구하는 동작 가운데 IPVS로 구현하기 어려운 것도 있었습니다. 특히 일부 Service는 접속하는 클라이언트가 로컬에 있는지 원격에 있는지에 따라 서로 다른 엔드포인트를 써야 했습니다. 이제 nftables 모드는 이런 단점 없이 IPVS 모드와 같은 성능을 냅니다. 실제로는 조금 더 빠릅니다.

![클러스터 규모에 따른 kube-proxy IPVS 모드와 nftables 모드의 첫 패킷 지연 시간 백분위수 비교](https://kubernetes.io/blog/2025/02/28/nftables-kube-proxy/ipvs-vs-nftables.svg)

이론상 IPVS 모드에는 엔드포인트 간 부하를 분산할 때 다른 ‘스케줄러’를 선택하는 등 IPVS의 여러 기능을 활용할 수 있다는 장점도 있습니다. 실제로는 별 도움이 되지 않았습니다. kube-proxy는 각 노드에서 독립적으로 실행되는데, 노드별 IPVS 스케줄러가 다른 노드의 프록시와 상태를 공유할 방법이 없어서 트래픽을 더 정교하게 분산하려는 시도가 효과를 거두지 못했기 때문입니다.

Kubernetes 프로젝트가 당장 IPVS 백엔드 지원을 중단할 계획은 없지만 장기적으로는 사라질 가능성이 큽니다. 현재 IPVS 모드를 사용하고 있다면 nftables 모드로 전환해 보길 권합니다. nftables 모드에 필요한 기능이 빠져 있고 다른 방법으로 해결할 수도 없다면 버그를 신고해 주세요.

## 더 알아보기

- [KEP-3866: Add an nftables-based kube-proxy backend](https://github.com/kubernetes/enhancements/blob/master/keps/sig-network/3866-nftables-proxy/README.md)에서 이 기능을 도입한 과정을 살펴볼 수 있습니다.
- KubeCon/CloudNativeCon North America 2024 발표 [How the Tables Have Turned: Kubernetes Says Goodbye to IPTables](https://youtu.be/yOGHb2HjslY?si=6O4PVJu7fGpReo1U)에서는 kube-proxy와 Calico를 iptables에서 nftables로 이식하는 과정을 다룹니다.
- 같은 행사에서 발표한 [From Observability to Performance](https://youtu.be/uYo2O3jbJLk?si=py2AXzMJZ4PuhxNg)는 이 글에서 사용한 kube-proxy 지연 시간 데이터의 출처입니다. [그래프의 원본 데이터](https://docs.google.com/spreadsheets/d/1-ryDNc6gZocnMHEXC7mNtqknKSOv5uhXFKDx8Hu3AYA/edit)도 확인할 수 있습니다.
