-- 20261129130000_translation_cache.sql
-- 일본어→한국어 번역 결과를 원본 텍스트 해시로 재사용한다.
-- 원문이 바뀌면 해시가 달라져 새로 번역되고, 같은 원문은 사용자 접속마다 외부 API를 호출하지 않는다.
-- RLS: 로그인 사용자만 읽고 쓸 수 있다. 서비스 롤 키는 앱 런타임에 두지 않는다.

create table if not exists public.translation_cache (
  source_hash text primary key,
  source_text text not null,
  target_text text not null,
  provider text not null default 'google',
  updated_at timestamptz not null default now()
);

alter table public.translation_cache enable row level security;

drop policy if exists "translation_cache_select" on public.translation_cache;
create policy "translation_cache_select"
  on public.translation_cache for select
  to authenticated
  using (true);

drop policy if exists "translation_cache_insert" on public.translation_cache;
create policy "translation_cache_insert"
  on public.translation_cache for insert
  to authenticated
  with check (true);

drop policy if exists "translation_cache_update" on public.translation_cache;
create policy "translation_cache_update"
  on public.translation_cache for update
  to authenticated
  using (true)
  with check (true);

grant select, insert, update on public.translation_cache to authenticated;
