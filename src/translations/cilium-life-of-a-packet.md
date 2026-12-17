---
title: Life of a Packet
date: 2026-12-15
---

- 원문은 [Cilium의 원 글](https://docs.cilium.io/en/stable/network/ebpf/lifeofapacket/)을 확인해주세요.
- Cilium 1.20.5 문서를 기준으로 번역했습니다.

이 글에서는 세 가지 사례를 통해 패킷이 eBPF 데이터 경로(datapath)를 따라 어떻게 처리되는지 살펴봅니다.

> **동영상**
>
> [eCHO 51화 — Life of a Packet with Cilium](https://www.youtube.com/watch?v=0BKU6avwS98&t=494s)에서는 패킷의 이동 과정을 영상으로 설명합니다. 이 과정을 이해하는 데 도움이 되는 Cilium 도구도 함께 소개합니다.

## 같은 노드의 엔드포인트 간 통신

먼저 같은 노드에 있는 두 엔드포인트 사이에서 패킷이 어떻게 이동하는지 살펴보겠습니다. 필요에 따라 송신(egress)과 수신(ingress) 양쪽에 애플리케이션 계층(L7) 정책을 적용할 수 있습니다. 이어서 소켓 계층에서 정책을 적용하면 같은 두 엔드포인트 사이의 통신 경로가 어떻게 달라지는지 살펴봅니다.

소켓 계층에서 TCP 트래픽에 정책을 적용하는 경우, 연결을 맺기 위해 주고받는 핸드셰이크 패킷은 TCP 상태가 `ESTABLISHED`로 바뀔 때까지 엔드포인트 정책 객체를 거칩니다. 연결이 성립한 뒤에는 L7 정책 객체만 거치면 됩니다.

![../../../_images/cilium_bpf_endpoint.svg](https://docs.cilium.io/en/stable/_images/cilium_bpf_endpoint.svg)

## 엔드포인트에서 나가는 패킷

이번에는 로컬 엔드포인트에서 패킷이 나가는 경로를 살펴보겠습니다. 이때 오버레이 네트워크를 사용할 수도 있습니다. 오버레이를 사용하면 패킷은 해당 오버레이에 대응하는 Linux 네트워크 인터페이스를 통해 나갑니다. 이 인터페이스의 기본 이름은 `cilium_vxlan`입니다.

앞에서 살펴본 것처럼 소켓 계층에서 정책을 적용하고 L7 프록시를 사용하면, TCP 트래픽은 엔드포인트와 L7 정책 사이에 있는 엔드포인트 정책 처리 단계를 건너뛸 수 있습니다. 네트워크 계층(L3) 암호화 기능을 켜 두었다면 이 과정에서 패킷도 암호화합니다.

![../../../_images/cilium_bpf_egress.svg](https://docs.cilium.io/en/stable/_images/cilium_bpf_egress.svg)

## 엔드포인트로 들어오는 패킷

마지막으로 패킷이 로컬 엔드포인트로 들어오는 경로를 살펴보겠습니다. 이때도 오버레이 네트워크를 사용할 수 있습니다. 앞선 사례와 마찬가지로 소켓 계층에서 정책을 적용하면 프록시와 엔드포인트 소켓 사이에서 거치는 일련의 정책 검사 단계를 생략할 수 있습니다. 암호화된 패킷을 받으면 먼저 복호화한 뒤 일반적인 처리 절차를 따릅니다.

![../../../_images/cilium_bpf_ingress.svg](https://docs.cilium.io/en/stable/_images/cilium_bpf_ingress.svg)

이상으로 데이터 경로를 살펴봤습니다. BPF에 관한 세부 사항은 [BPF 및 XDP 참조 가이드](https://docs.cilium.io/en/stable/reference-guides/bpf/#bpf-guide)에서, L7 정책을 확장하는 방법은 [Envoy 문서](https://docs.cilium.io/en/stable/security/network/proxy/envoy/#envoy)에서 확인할 수 있습니다.
