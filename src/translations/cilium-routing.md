---
title: Routing
date: 2026-12-15
---

- 원문은 [Cilium의 원 글](https://docs.cilium.io/en/stable/network/concepts/routing/)을 확인해주세요.
- Cilium 1.20.5 문서를 기준으로 번역했습니다.

## 캡슐화(Encapsulation)

별도로 설정하지 않으면 Cilium은 자동으로 캡슐화 모드로 동작합니다. 기반 네트워크 인프라에 요구하는 조건이 가장 적기 때문입니다.

이 모드에서는 클러스터의 모든 노드가 UDP 기반 캡슐화 프로토콜인 [VXLAN](https://docs.cilium.io/en/stable/glossary/#term-VXLAN)이나 [Geneve](https://docs.cilium.io/en/stable/glossary/#term-Geneve)를 사용해 서로 터널을 연결합니다. 이렇게 구성한 터널망을 통해 Cilium 노드 간의 모든 트래픽을 캡슐화해 전달합니다.

### 네트워크 요구사항

- 캡슐화는 일반적인 노드 간 연결을 이용합니다. Cilium 노드끼리 이미 통신할 수 있다면 라우팅에 필요한 조건은 모두 충족한 셈입니다.
- 기반 네트워크와 방화벽이 캡슐화된 패킷을 허용해야 합니다.

| 캡슐화 방식 | 포트/프로토콜 |
| --- | --- |
| VXLAN(기본값) | 8472/UDP |
| Geneve | 6081/UDP |

### 장점

**구성이 단순합니다.** 클러스터 노드를 연결하는 네트워크는 각 노드에 할당된 파드 IP 주소 범위(PodCIDR)를 몰라도 됩니다. 클러스터의 노드들이 여러 라우팅 도메인이나 링크 계층 도메인에 분산돼 있어도 됩니다. 노드 간에 IP와 UDP로 통신할 수만 있다면 기반 네트워크의 구조는 중요하지 않습니다.

**주소 공간을 넓게 쓸 수 있습니다.** 기반 네트워크의 제약을 받지 않으므로 사용할 수 있는 주소 공간이 훨씬 커질 수 있습니다. 노드당 실행할 파드 수에 맞춰 PodCIDR 크기를 설정하면 필요한 만큼 파드에 IP를 할당할 수 있습니다.

**자동으로 구성됩니다.** Kubernetes 같은 오케스트레이션 시스템과 함께 실행하면 각 에이전트가 클러스터의 전체 노드 목록과 노드별로 할당된 주소 접두사(prefix)를 자동으로 받습니다. 클러스터에 새 노드가 합류하면 기존 터널망에도 자동으로 연결됩니다.

**보안 식별 정보를 함께 전달할 수 있습니다.** 캡슐화 프로토콜은 네트워크 패킷에 메타데이터를 함께 실어 보낼 수 있습니다. Cilium은 이 기능을 활용해 출발지의 보안 식별자(security identity) 같은 메타데이터를 전달합니다. 이렇게 식별자를 함께 보내면 상대 노드에서 식별자를 조회하는 횟수를 한 번 줄일 수 있습니다.

### 단점

**캡슐화 헤더가 최대 전송 단위(MTU)의 일부를 차지합니다.** 캡슐화 헤더를 추가하면 네이티브 라우팅에 비해 패킷 하나에 실을 수 있는 실제 데이터의 양이 줄어듭니다. VXLAN에서는 패킷마다 50바이트가 더 필요합니다. 그만큼 개별 네트워크 연결에서 달성할 수 있는 최대 처리량도 줄어듭니다. 점보 프레임을 활성화하면 이 영향을 크게 줄일 수 있습니다. 1,500바이트마다 50바이트가 들던 오버헤드가 9,000바이트마다 50바이트로 줄기 때문입니다.

### 설정

다음 옵션으로 캡슐화 방식을 설정할 수 있습니다.

- `tunnel-protocol`로 캡슐화 프로토콜을 `vxlan` 또는 `geneve`로 지정합니다. 기본값은 `vxlan`입니다.
- `underlay-protocol`로 기반 네트워크(underlay)에서 사용할 IP 버전을 지정합니다. 기본값은 `auto`입니다. 이 경우 Cilium이 데몬 설정에 따라 적절한 프로토콜을 자동으로 선택합니다. IPv4와 IPv6가 모두 활성화돼 있으면 IPv4를 우선합니다. 기반 네트워크에서 해당 프로토콜을 지원해야 합니다.
- `tunnel-port`로 캡슐화 프로토콜이 사용할 포트를 지정합니다. 기본값은 `vxlan`의 경우 `8472`, `geneve`의 경우 `6081`입니다.

## 네이티브 라우팅(Native Routing)

`routing-mode: native`를 설정하면 네이티브 라우팅 데이터 경로(datapath)가 활성화됩니다. 이 모드에서는 패킷을 캡슐화하지 않고 Cilium이 실행되는 네트워크의 라우팅 기능을 이용해 패킷을 전달합니다.

![../../../_images/native_routing.png](https://docs.cilium.io/en/stable/_images/native_routing.png)

네이티브 라우팅 모드에서 Cilium은 목적지가 같은 노드의 다른 엔드포인트인 경우를 제외하고 모든 패킷을 Linux 커널의 라우팅 서브시스템에 넘깁니다. 그러면 커널은 로컬 프로세스가 보낸 패킷과 같은 방식으로 라우팅합니다. 따라서 클러스터 노드를 연결하는 네트워크가 각 PodCIDR로 패킷을 라우팅할 수 있어야 합니다.

네이티브 라우팅을 설정하면 Cilium이 Linux 커널의 IP 포워딩을 자동으로 활성화합니다.

### 네트워크 요구사항

- Cilium이 실행되는 호스트들을 연결하는 네트워크에서 파드나 다른 워크로드에 할당된 주소로 IP 트래픽을 전달할 수 있어야 합니다.
- 각 노드의 Linux 커널은 Cilium이 실행되는 모든 노드의 파드나 다른 워크로드로 패킷을 전달하는 방법을 알아야 합니다. 이를 구성하는 방법은 두 가지입니다.

1. **라우터에 전달을 맡깁니다.** 노드 자체는 모든 파드 IP로 가는 경로를 알지 못하지만, 네트워크에 다른 모든 파드로 가는 경로를 아는 라우터가 있습니다. 이 경우 Linux 노드의 기본 경로가 해당 라우터를 가리키도록 설정합니다. 클라우드 제공업체의 네트워크와 연동할 때 이 방식을 사용합니다. 자세한 내용은 [Google Cloud](https://docs.cilium.io/en/stable/network/concepts/routing/#gke-datapath), [AWS ENI](https://docs.cilium.io/en/stable/network/concepts/routing/#aws-eni-datapath), [Azure IPAM](https://docs.cilium.io/en/stable/network/concepts/ipam/azure/#ipam-azure)을 참고하세요.
2. **각 노드에 경로를 설정합니다.** 각 노드가 다른 모든 노드의 파드 IP를 알 수 있도록 Linux 커널의 라우팅 테이블에 해당 경로를 추가합니다. 모든 노드가 같은 L2 네트워크를 공유하면 `auto-direct-node-routes: true`를 설정하는 것만으로 충분합니다. 그렇지 않으면 경로를 배포하기 위해 BGP 데몬 같은 별도의 구성 요소를 실행해야 합니다. kube-router 프로젝트를 활용하는 방법은 [Kube-Router로 BGP 실행하기(사용 중단 예정)](https://docs.cilium.io/en/stable/network/kube-router/#kube-router)를 참고하세요.

### 설정

네이티브 라우팅 모드로 데이터 경로를 구성하려면 다음 옵션을 설정해야 합니다.

- `routing-mode: native`로 네이티브 라우팅 모드를 활성화합니다.
- `ipv4-native-routing-cidr: x.x.x.x/y`로 네이티브 라우팅이 가능한 주소 범위(CIDR)를 지정합니다.

다음 옵션은 선택 사항입니다.

- `direct-routing-skip-unreachable`은 BGP 데몬이 실행 중이고 클러스터의 기반 네트워크가 여러 서브넷으로 나뉘어 있을 때 사용할 수 있습니다. `auto-direct-node-routes`와 함께 `direct-routing-skip-unreachable: true`를 설정하면 각 영역 안에서 노드끼리 L2로 직접 통신할 수 있어 모든 트래픽이 BGP 라우터를 거칠 필요가 없습니다.

## AWS ENI

Cilium을 `--ipam=eni` 옵션으로 실행하면 AWS ENI 데이터 경로가 활성화됩니다. AWS 환경에서 Cilium을 실행할 때 유용한 전용 데이터 경로입니다.

### 장점

- 파드에 AWS VPC 안에서 직접 라우팅할 수 있는 탄력적 네트워크 인터페이스(ENI)의 IP 주소를 할당합니다. 덕분에 VPC 내부의 파드 통신이 단순해지고 출발지 네트워크 주소 변환(SNAT)이 필요 없어집니다.
- 파드 IP에 보안 그룹을 할당합니다. 파드에 적용할 보안 그룹은 노드별로 설정하므로 노드 풀을 구성해 파드마다 서로 다른 보안 그룹을 적용할 수 있습니다. 자세한 내용은 [AWS ENI](https://docs.cilium.io/en/stable/network/concepts/ipam/eni/#ipam-eni)를 참고하세요.

### 단점

- 인스턴스마다 할당할 수 있는 ENI IP 수에는 한도가 있습니다. 이 한도는 EC2 인스턴스 유형에 따라 다릅니다. 아주 작은 인스턴스에서 많은 파드를 실행하려고 할 때 문제가 될 수 있습니다.
- ENI와 ENI IP를 할당하려면 EC2 API를 호출해야 하는데, 이 API에는 호출 빈도 제한이 있습니다. Cilium은 주로 오퍼레이터 설계를 통해 이 문제를 완화합니다. 자세한 내용은 [AWS ENI](https://docs.cilium.io/en/stable/network/concepts/ipam/eni/#ipam-eni)를 참고하세요.

### 아키텍처

#### 수신(Ingress)

1. 인스턴스에 연결된 ENI 중 하나가 트래픽을 수신합니다. 이 ENI는 노드에서 `ethN` 인터페이스로 표시됩니다.
2. IP 라우팅 규칙에 따라 로컬 파드 IP로 향하는 트래픽은 모두 기본 라우팅 테이블(`main`)을 사용합니다.

   ```text
   20:      from all to 192.168.105.44 lookup main
   ```

3. 기본 라우팅 테이블에는 목적지 IP와 정확히 일치하는 경로가 있습니다. 이 경로를 따라 트래픽이 파드에 연결된 가상 이더넷 인터페이스 쌍(veth pair)으로 전달됩니다.

   ```text
   192.168.105.44 dev lxc5a4def8d96c5
   ```

4. 파드로 들어가면서 `lxc5a4def8d96c5`를 지나는 모든 트래픽에 Cilium의 eBPF 프로그램이 적용됩니다. 이 프로그램은 네트워크 정책을 집행하고, 서비스 로드 밸런싱에 따른 역방향 변환을 처리하며, 트래픽을 관찰할 수 있게 합니다.

#### 송신(Egress)

1. 파드의 네트워크 네임스페이스에는 veth 쌍을 거쳐 노드의 라우터 IP로 향하는 기본 경로가 있습니다. veth 쌍의 인터페이스 이름은 파드 안에서 `eth0`, 호스트 네임스페이스에서 `lxcXXXXXX`입니다. 라우터 IP는 ENI 주소 공간에서 할당하므로 경로 MTU(Path MTU)를 파악하는 데 필요한 ICMP 오류 메시지를 이 IP에서 보낼 수 있습니다.
2. 모든 트래픽은 veth 쌍을 통과한 뒤 Linux 라우팅 계층에 도달하기 전에 Cilium의 eBPF 프로그램을 거칩니다. 이 프로그램이 네트워크 정책을 집행하고 로드 밸런싱을 비롯한 네트워크 기능을 제공합니다.
3. 각 엔드포인트에서 나가는 트래픽은 IP 라우팅 규칙에 따라 해당 엔드포인트의 IP를 할당한 ENI의 전용 라우팅 테이블을 사용합니다.

   ```text
   30:      from 192.168.105.44 to 192.168.0.0/16 lookup 92
   ```

4. ENI 전용 라우팅 테이블에는 ENI 인터페이스를 통해 트래픽을 VPC 라우터로 보내는 기본 경로가 있습니다.

   ```text
   default via 192.168.0.1 dev eth2
   192.168.0.1 dev eth2
   ```

### 설정

다음과 같이 설정하면 AWS ENI 데이터 경로가 활성화됩니다.

```yaml
ipam: eni
enable-endpoint-routes: "true"
auto-create-cilium-node-resource: "true"
egress-masquerade-interfaces: eth+
```

- `ipam: eni`는 ENI 전용 IP 주소 관리(IPAM) 백엔드를 활성화하고 ENI IP를 사용한다는 사실을 데이터 경로에 알립니다.
- `enable-endpoint-routes: "true"`를 설정하면 `cilium_host` 인터페이스를 거치지 않고 ENI의 veth 쌍으로 직접 라우팅할 수 있습니다.
- `auto-create-cilium-node-resource: "true"`를 설정하면 필요한 ENI 매개변수를 모두 포함하는 `CiliumNode` 사용자 정의 리소스를 자동으로 생성합니다. 이 옵션을 끄고 직접 리소스를 제공해도 됩니다.
- `egress-masquerade-interfaces: eth+`는 매스커레이딩(masquerading)을 적용할 인터페이스를 선택합니다. `enable-ipv4-masquerade: "false"`로 매스커레이딩을 완전히 비활성화할 수도 있습니다.

ENI IPAM 전용 매개변수를 설정하는 방법은 [AWS ENI](https://docs.cilium.io/en/stable/network/concepts/ipam/eni/#ipam-eni)를 참고하세요.

## Google Cloud

Google Kubernetes Engine(GKE)을 쓰든 Google Cloud에서 클러스터를 직접 운영하든, Cilium을 [네이티브 라우팅](https://docs.cilium.io/en/stable/network/concepts/routing/#native-routing) 모드로 설정하면 [Google Cloud의 네트워크 계층](https://cloud.google.com/products/networking)을 활용할 수 있습니다. 이 방식은 네이티브 네트워킹 성능을 유지하면서 정책 집행, 직접 서버 반환(DSR) 방식의 로드 밸런싱, 효율적인 NodePort·ExternalIP·HostPort 구현, 폭넓은 트래픽 관찰 기능 등 Cilium의 다양한 기능을 제공합니다.

![../../../_images/gke_datapath.png](https://docs.cilium.io/en/stable/_images/gke_datapath.png)

**주소 할당.** Cilium은 각 Kubernetes 노드에 할당된 PodCIDR에서 파드에 IP를 할당합니다. [별칭 IP 범위(Alias IP ranges)](https://cloud.google.com/vpc/docs/alias-ip)를 사용하면 별도로 패킷을 캡슐화하거나 경로를 배포하지 않아도 Google Cloud 네트워크에서 이 IP로 직접 라우팅할 수 있습니다.

**매스커레이딩.** `ipv4-native-routing-cidr` 범위 밖으로 나가는 모든 트래픽은 공용 네트워크에서 라우팅할 수 있도록 출발지 IP를 노드의 IP로 변환합니다.

**로드 밸런싱.** 모든 GKE 버전에서 eBPF로 ClusterIP 로드 밸런싱을 처리합니다.

**정책 집행과 가시성.** NetworkPolicy를 집행하고 네트워크 트래픽을 관찰하는 기능은 모두 eBPF로 제공합니다.

### 설정

GKE에서 이 데이터 경로를 사용하려면 다음 옵션을 설정해야 합니다.

- `gke.enabled: true`로 Google Kubernetes Engine(GKE) 데이터 경로를 활성화합니다. 이 값을 `true`로 설정하면 다음 옵션도 함께 활성화됩니다.
  - `ipam: kubernetes`로 [Kubernetes Host Scope](https://docs.cilium.io/en/stable/network/concepts/ipam/kubernetes/#k8s-hostscope) IPAM을 활성화합니다.
  - `routing-mode: native`로 네이티브 라우팅 모드를 활성화합니다.
  - `enable-endpoint-routes: true`로 노드에서 엔드포인트별 라우팅을 활성화합니다. 이때 로컬 노드 경로는 자동으로 비활성화됩니다.
- `ipv4-native-routing-cidr: x.x.x.x/y`로 네이티브 라우팅을 지원하는 주소 범위(CIDR)를 지정합니다.

Google Kubernetes Engine(GKE)에 Cilium을 설치하는 방법은 [Cilium 빠른 설치 가이드](https://docs.cilium.io/en/stable/gettingstarted/k8s-install-default/#k8s-install-quick)를 참고하세요.
