#!/bin/sh
# 로컬 Supabase의 URL·anon key로 RLS 통합 테스트를 실행한다.
# .env.local이 원격 프로젝트를 가리켜도 로컬 DB 권한을 검증할 수 있다.
# 사용: npm run test:rls:local  (로컬 Supabase가 준비된 상태)
set -eu

eval "$(npx supabase status -o env | grep -E '^(ANON_KEY|API_URL)=')"

NEXT_PUBLIC_SUPABASE_URL="$API_URL" \
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="$ANON_KEY" \
exec node --test tests/rls.test.ts
