---
title: Claude Managed Agents overview
date: 2026-12-15
---

- 원문은 [Anthropic의 원 글](https://platform.claude.com/docs/en/managed-agents/overview)을 확인해주세요.

Claude Managed Agents는 관리형 인프라에서 바로 쓸 수 있는 에이전트 하네스(harness)를 제공합니다. 에이전트의 실행을 제어하는 이 하네스는 용도에 맞게 설정할 수 있으며, 실행 시간이 긴 작업과 비동기 작업에 특히 적합합니다.

Anthropic은 Claude로 애플리케이션을 개발하는 두 가지 방식을 제공합니다. 어느 쪽이 적합한지는 용도에 따라 다릅니다.

| 구분 | Messages API | Claude Managed Agents |
| --- | --- | --- |
| **제공하는 기능** | 모델에 직접 프롬프트를 보내는 API | 관리형 인프라에서 실행되며 필요에 맞게 설정할 수 있는 에이전트 하네스 |
| **적합한 용도** | 에이전트 루프를 직접 구현하고 동작을 세밀하게 제어하는 작업 | 실행 시간이 긴 작업과 비동기 작업 |

Claude Managed Agents는 Claude를 자율 에이전트로 실행하는 데 필요한 하네스와 인프라를 제공합니다. 개발자가 에이전트 루프와 도구 실행 로직, 런타임을 직접 구현할 필요가 없습니다. 완전 관리형 환경에서 Claude는 안전하게 파일을 읽고, 명령어를 실행하고, 웹을 탐색하고, 코드를 실행할 수 있습니다. 하네스에는 프롬프트 캐싱과 컨텍스트 압축(compaction)을 비롯한 여러 성능 최적화 기능이 내장돼 있어 에이전트가 효율적으로 좋은 결과를 내도록 돕습니다.

모델을 직접 호출해 에이전트 루프를 구현하려면 [Messages API 사용법](https://platform.claude.com/docs/en/build-with-claude/working-with-messages)을 참고하세요.

> Claude Managed Agents는 [Amazon Bedrock](https://platform.claude.com/docs/en/managed-agents/amazon-bedrock), [Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws#claude-managed-agents), [Claude Models on Google Cloud(Anthropic 관리형)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed#claude-managed-agents)에서도 사용할 수 있습니다. 이들 플랫폼에서는 일부 기능과 세션 동작이 Claude API와 다릅니다. 구체적인 차이는 각 플랫폼의 문서에서 확인하세요.

- [빠른 시작](https://platform.claude.com/docs/en/managed-agents/quickstart)에서 첫 에이전트 세션을 만들어 봅니다.
- [세션 시작하기](https://platform.claude.com/docs/en/managed-agents/sessions)에서는 세션을 만들고 첫 이벤트를 보냅니다.
- [참조 문서](https://platform.claude.com/docs/en/managed-agents/reference)에서는 이벤트 유형, 요청 한도, CLI 플래그 등을 표로 확인할 수 있습니다.

## 핵심 개념

Claude Managed Agents를 이해하는 데 필요한 핵심 개념은 네 가지입니다.

| 개념 | 설명 |
| --- | --- |
| **에이전트(Agent)** | 모델, 시스템 프롬프트, 도구, MCP 서버, 스킬을 하나로 묶은 구성입니다. |
| **환경(Environment)** | 세션을 어디에서 실행할지 정하는 설정입니다. Anthropic이 관리하는 클라우드 샌드박스와 자체 인프라에서 직접 호스팅하는 샌드박스 중에서 선택합니다. |
| **세션(Session)** | 지정한 환경에서 실행 중인 에이전트 인스턴스입니다. 특정 작업을 수행하고 결과물을 생성합니다. |
| **이벤트(Events)** | 애플리케이션과 에이전트가 주고받는 메시지입니다. 사용자 입력, 도구 실행 결과, 상태 변경 알림 등이 여기에 해당합니다. |

## 작동 방식

### 1. 에이전트 만들기

모델, 시스템 프롬프트, 도구, MCP 서버, 스킬을 정의합니다. 에이전트를 한 번 만들면 여러 세션에서 ID로 참조해 다시 사용할 수 있습니다.

### 2. 환경 만들기

[에이전트를 실행할 환경을 설정합니다](https://platform.claude.com/docs/en/managed-agents/choosing-an-environment). 클라우드 샌드박스나 자체 인프라에서 [직접 호스팅하는 샌드박스](https://platform.claude.com/docs/en/managed-agents/self-hosted-sandboxes)를 선택합니다.

### 3. 세션 시작하기

앞서 만든 에이전트와 환경 설정을 참조하는 세션을 시작합니다.

### 4. 이벤트를 보내고 스트리밍으로 응답 받기

사용자 메시지를 이벤트로 보냅니다. Claude는 스스로 도구를 실행하고 서버 전송 이벤트(Server-Sent Events, SSE)를 통해 결과를 실시간으로 보내 줍니다. Managed Agents 서비스가 이벤트 기록을 보관하므로 전체 기록을 조회할 수도 있습니다.

### 5. 실행 방향 조정하기 또는 중단하기

에이전트가 작업하는 동안 사용자 이벤트를 추가로 보내 다음에 할 일을 안내하거나, 실행을 중단하고 작업 방향을 바꿀 수 있습니다.

## Claude Managed Agents가 적합한 경우

다음과 같은 요구사항이 있는 작업에 Claude Managed Agents가 특히 잘 맞습니다.

- **장시간 실행**이 필요합니다. 여러 차례 도구를 호출하면서 몇 분에서 몇 시간에 걸쳐 작업을 수행합니다.
- **클라우드 인프라**가 필요합니다. 패키지가 미리 설치돼 있고 네트워크에 접근할 수 있는 안전한 샌드박스를 사용합니다.
- **자체 인프라에서 작업을 실행**해야 합니다. 규제나 데이터 저장 위치에 관한 요건을 충족하기 위해 직접 관리하는 인프라에 샌드박스를 둡니다.
- **서비스 전체를 직접 운영**해야 합니다. [자체 호스팅 방식의 Claude Managed Agents](https://platform.claude.com/docs/en/managed-agents/self-hosted)를 사용하면 자체 인프라에서 Managed Agents 서비스 전체를 실행할 수 있습니다.
- **직접 구축할 인프라를 최소화**하고 싶습니다. 에이전트 루프와 샌드박스, 도구 실행 계층을 직접 만들 필요가 없습니다.
- **상태를 유지하는 세션**이 필요합니다. 여러 차례 대화를 주고받는 동안 파일 시스템과 대화 기록을 유지합니다.
- **예약 실행**이 필요합니다. [예약 배포](https://platform.claude.com/docs/en/managed-agents/scheduled-deployments)를 통해 cron 일정에 따라 에이전트를 주기적으로 실행합니다.

## 지원하는 도구

Claude Managed Agents에서 Claude는 다음과 같은 내장 도구를 사용할 수 있습니다.

- **Bash**로 샌드박스에서 셸 명령어를 실행합니다.
- **파일 작업 도구**로 샌드박스 안의 파일을 읽고 쓰고 편집합니다. 파일 이름 패턴으로 파일을 찾거나(glob) 파일 내용을 검색할 수도 있습니다(grep).
- **웹 검색 및 가져오기 도구**로 웹을 검색하고 URL에서 콘텐츠를 가져옵니다. 필요하면 도메인 허용 목록이나 차단 목록으로 접근 범위를 제한할 수 있습니다.
- **MCP 서버**를 통해 외부 도구 제공업체에 연결합니다.

전체 목록과 설정 옵션은 [도구 문서](https://platform.claude.com/docs/en/managed-agents/tools)에서 확인하세요.

## 베타 사용 방법

> Claude Managed Agents는 현재 베타 단계입니다. 모든 Managed Agents 엔드포인트에 `managed-agents-2026-04-01` 베타 헤더가 필요합니다. SDK를 사용하면 이 헤더가 자동으로 설정됩니다. Anthropic은 결과물의 품질을 높이기 위해 릴리스 사이에 세부 동작을 조정할 수 있습니다.

시작하려면 다음 세 가지가 필요합니다.

1. Claude Console에서 발급받은 [Claude API 키](https://platform.claude.com/keys/api-keys)
2. 모든 요청에 포함할 `managed-agents-2026-04-01` 베타 헤더
3. Claude Managed Agents 사용 권한(모든 API 계정에 기본 부여)

베타 기능 중 [MCP 터널](https://platform.claude.com/docs/en/agents-and-tools/mcp-tunnels/overview)과 [dreaming](https://platform.claude.com/docs/en/managed-agents/dreams)은 사용 대상이 더 제한된 연구 프리뷰 단계입니다. 두 기능을 활성화하려면 [연구 프리뷰 사용 권한을 신청하세요](https://claude.com/form/claude-managed-agents).

Claude Managed Agents는 상태를 유지하도록 설계됐습니다. 세션은 장시간 실행할 수 있고, 잠시 멈춘 뒤에도 중단한 지점부터 이어서 작업할 수 있습니다. 대화 기록과 샌드박스 상태, 결과물은 서버에 저장됩니다. 이런 이유로 현재 Managed Agents에는 [데이터 무보관(Zero Data Retention, ZDR)](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#zero-data-retention-zdr-scope) 정책이나 HIPAA에 따른 업무 제휴 계약(Business Associate Agreement, BAA)이 적용되지 않습니다. 다만 데이터를 직접 보관하는 자체 호스팅 방식의 Claude Managed Agents에는 ZDR 예외가 있습니다. 자세한 내용은 [데이터 보관 기간](https://platform.claude.com/docs/en/managed-agents/self-hosted-data-and-access#how-long-data-is-kept)을 참고하세요.

데이터는 사용자가 직접 관리할 수 있습니다. 언제든지 API로 [세션을 삭제](https://platform.claude.com/docs/en/managed-agents/session-operations#deleting-a-session)할 수 있고, 업로드한 [파일](https://platform.claude.com/docs/en/build-with-claude/files#delete-a-file)도 별도로 삭제할 수 있습니다. 전체 기능별 적용 여부는 [API와 데이터 보관](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility)에서 확인하세요.

참조 문서의 [요청 한도](https://platform.claude.com/docs/en/managed-agents/reference#rate-limits)와 [브랜딩 지침](https://platform.claude.com/docs/en/managed-agents/reference#branding-guidelines)도 참고하세요.

## 지원 범위

Managed Agents는 모든 모델에서 베타로 제공됩니다. 사용 요건은 지원하는 모든 플랫폼에서 동일합니다.

### API 지원 현황

| 상태 | 클라우드 플랫폼 | 모델 |
| --- | --- | --- |
| 베타 | Claude API, [Amazon Bedrock](https://platform.claude.com/docs/en/build-with-claude/claude-in-amazon-bedrock), [Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws), [Claude Models on Google Cloud(Anthropic 관리형)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed) | [모든 모델](https://platform.claude.com/docs/en/models/overview) |

### 필수 베타 헤더

[베타 헤더 개요](https://platform.claude.com/docs/en/api/beta-headers)

베타 헤더를 사용하면 실험 단계의 기능과 모델의 새로운 기능이 표준 API에 포함되기 전에 미리 써 볼 수 있습니다.

- `managed-agents-2026-04-01`

### 데이터 처리

[데이터 처리 개요](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility)

| 항목 | 데이터 무보관(ZDR) | HIPAA |
| --- | --- | --- |
| 적용 여부 | 적용 대상 아님 | 적용 대상 아님 |
| 세부 사항 | Legacy ZDR이 적용되는 자체 호스팅 방식의 Managed Agents만 예외입니다. 세션은 상태를 유지하는 리소스이므로 대화 기록은 직접 삭제할 때까지 보관됩니다. [자세히 알아보기](https://platform.claude.com/docs/en/managed-agents/self-hosted-data-and-access#how-long-data-is-kept) | Managed Agents의 모든 하위 기능이 HIPAA 적용 대상에서 제외됩니다. |

다음 엔드포인트에 해당합니다.

- `/v1/agents`
- `/v1/sessions`
- `/v1/environments`
