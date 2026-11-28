#!/usr/bin/env node
/**
 * @file bench.mjs — PINLOG 성능·비용 벤치마크(오프라인)
 *
 * 역할: (1) 프로덕션 빌드의 클라이언트 자산 크기(원본/gzip)를 잰다.
 *       (2) 성능·비용에 직결되는 코드 불변식을 검사한다. 하나라도 깨지면 exit 1.
 * 왜 이 항목만 자동화하는가: Google API 호출 수·응답 시간은 실제 할당량과 브라우저가 필요하다.
 *       여기서는 네트워크 없이 반복 가능한 것(번들 크기, 캐시 TTL, 디바운스, 요청 병합,
 *       불필요 렌더 방지, 이미지 재요청 방지)만 검사한다.
 * 사용: npm run build && npm run bench:perf
 * Java 대응: Maven verify 에 붙는 정적 검사 + 산출물 크기 리포트.
 */

import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

// scripts/ 의 부모 = 프로젝트 루트
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
// 상대 경로를 UTF-8 문자열로 읽는다
const read = rel => readFileSync(join(root, rel), 'utf8')

// 디렉터리를 재귀 순회해 확장자가 맞는 파일만 모은다
function walk(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    const st = statSync(p)
    if (st.isDirectory()) walk(p, out)
    else if (['.js', '.css'].includes(extname(p))) out.push(p)
  }
  return out
}

// ---- 1. 번들 크기 ----
// 실제 전송은 파일별 gzip 이지만, 이전 측정과 같은 조건으로 비교하려고
// 모든 js/css 를 이어 붙여 한 번에 gzip -9 한 값도 함께 낸다.
const files = walk(join(root, '.next/static'))
let raw = 0
let gzip = 0
if (files.length) {
  const buffers = files.map(f => readFileSync(f))
  raw = buffers.reduce((n, b) => n + b.length, 0)
  gzip = gzipSync(Buffer.concat(buffers), { level: 9 }).length
}

// ---- 2. 성능·비용 불변식 ----
// 파일 내용을 문자열로 검사한다. 리팩터링으로 아래 패턴이 바뀌면 실패하므로,
// 의도적으로 구조를 바꿨다면 이 목록도 함께 갱신한다.
const invariants = [
  {
    name: '지도 fitKey 에 시트 상태가 없다 (카메라 초기화 방지)',
    file: 'src/Editor.tsx',
    ok: s => /fitKey=\{trip\.id \+ ':' \+ tab\}/.test(s),
  },
  {
    name: '지도 컴포넌트가 memo 로 감싸져 있다 (불필요 렌더 방지)',
    file: 'src/GoogleMap.tsx',
    ok: s => /export const GoogleMap = memo\(MapCanvas\)/.test(s),
  },
  {
    name: '카테고리 연속 변경이 250ms 디바운스된다',
    file: 'src/Editor.tsx',
    ok: s => /kind: 'nearby', cat: c \}\) \}, 250\)/.test(s),
  },
  {
    name: '같은 카테고리 재탭은 재조회하지 않는다',
    file: 'src/Editor.tsx',
    ok: s => /if \(c === cat && !q && explore\.status === 'ok'\)/.test(s),
  },
  {
    name: '검색 캐시 TTL 이 60초다',
    file: 'src/usageLimits.ts',
    ok: s => /SEARCH_CACHE_MS = 60_000/.test(s),
  },
  {
    name: '동일 검색 요청을 병합한다 (sharedRequest)',
    file: 'src/places.ts',
    ok: s => /sharedRequest\(/.test(s),
  },
  {
    name: '여행 진입 시 보관함 장소를 조회하지 않는다',
    file: 'src/Editor.tsx',
    ok: s => /\.\.\.trip\.stays\.map\(s => s\.placeId\)\]/.test(s) && !/state\.vault\.map\(v => v\.placeId\)/.test(s),
  },
  {
    name: '실패한 사진 URL 을 기억해 다시 걸지 않는다',
    file: 'src/PlaceDetail.tsx',
    ok: s => /const brokenPhotos = new Set<string>\(\)/.test(s),
  },
]

const results = invariants.map(check => {
  let passed = false
  try {
    passed = check.ok(read(check.file))
  } catch {
    passed = false
  }
  return { ...check, passed }
})

// ---- 3. 참고 수치 (실패 조건 아님) ----
const placesSrc = read('src/places.ts')
const googleCallSites = (placesSrc.match(/withGoogleUsage\(/g) ?? []).length

// ---- 출력 ----
const kb = n => `${Math.round(n / 1024)} KiB`
console.log('PINLOG 성능 벤치마크 (오프라인, 네트워크/Google API 호출 없음)')
console.log('')
if (files.length) {
  console.log(`[번들] .next/static js+css ${files.length}개 · ${raw.toLocaleString()} B (${kb(raw)}) · gzip ${gzip.toLocaleString()} B`)
} else {
  console.log('[번들] .next/static 이 없습니다. `npm run build` 후 다시 실행하세요.')
}
console.log(`[코드] Google 호출 지점(withGoogleUsage) ${googleCallSites}곳 · places.ts`)
console.log('')
console.log('[불변식]')
for (const r of results) console.log(` ${r.passed ? '✓' : '✗'} ${r.name}  (${r.file})`)

const failed = results.filter(r => !r.passed)
console.log('')
console.log(`${results.length - failed.length}/${results.length} 통과`)
// 불변식이 깨지면 CI/커밋 전에 실패로 알린다
if (failed.length) process.exit(1)
