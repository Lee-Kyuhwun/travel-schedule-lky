---
title: 가게 설명 한국어화
type: feature
updated: 2026-11-29
sources: [6139aba, src/translate.ts, src/jaKo.ts, src/app/api/v1/translate/route.ts, supabase/migrations/20261129130000_translation_cache.sql]
---

# 가게 설명 한국어화

Google 이 영어(en-US)로만 내려주는 가게 설명·후기 요약과 Hot Pepper 일본어 소개를 한국어로 바꿔 보여준다. **한국어로 바꾸지 못하면 원문을 그대로 노출하지 않고 숨긴다.**

## 서버: `POST /api/v1/translate`
- 요청 `{ text, persist? }`. 비어 있거나 1200자를 넘으면 400 + 빈 문자열(남용 방지).
- 1순위 구글 번역 gtx 엔드포인트(키 없음, 서버에서만 호출해 CORS·키 노출 회피), 2순위 MyMemory 공개 API(`ja|ko`). 정적 음식 용어는 클라이언트 `staticKo`가 먼저 처리해 API를 부르지 않는다.
- 결과에 한글이 없으면(실패·원문 반환) 다음 방법으로 넘어간다.
- `persist:true`는 ODbL OSM 이름처럼 DB 재사용이 허용된 원문에만 쓴다. SHA-256(`ja\0원문`) 해시로 `translation_cache`를 조회·upsert하고 원문이 바뀌면 다시 번역한다. Google/Hot Pepper 원문은 `persist:false`로 DB에 저장하지 않는다.
- 번역에 실패해도 화면이 깨지지 않도록 200 + 빈 문자열로 응답. 성공 시 `Cache-Control: private, max-age=86400`.

## 클라이언트: `src/translate.ts`
- 세션 캐시(`cache`) + 진행 중 요청 공유(`inflight`)로 같은 문장은 한 번만 번역.
- 동시 요청 최대 2개(`MAX = 2`, 대기열) → 카드 수십 개가 떠도 몰리지 않는다.
- 이미 한글이 들어 있으면 번역하지 않는다(`hasKo`).
- `translateKo(text, { persist })`의 메모리 캐시 키는 `db:`/`mem:` 접두어로 분리한다. `persist`는 OSM 장소명 카드에서만 켠다.

## 장소명도 같은 대기열을 쓴다
한자·로마자 상호는 [장소명 한국어 표시](../concepts/place-names-ko.md) 가 같은 `/api/v1/translate`·캐시·대기열을 재사용해 음역한다. 설명 문장과 달리 실패하면 원문 이름을 그대로 보여준다(이름이 비면 안 되므로).

## 주의
gtx 는 공식 키 없는 비공식 엔드포인트라 언제든 막힐 수 있다 → [issues](../issues.md). 후기 요약 출처는 [Google 장소 규칙](../concepts/google-places-policy.md).
