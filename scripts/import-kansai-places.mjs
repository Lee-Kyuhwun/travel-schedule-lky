/**
 * 간사이 장소 패키지(kansai_spots_and_places_all.json + images/)를 앱 내장 검색 데이터로 바꾼다.
 *
 * 사용: node scripts/import-kansai-places.mjs <압축 푼 패키지 폴더>
 * - src/kansaiPlaces.json: 검색용 최소 필드(Place ID·패키지의 한/일 이름·지역·분류·좌표·확인일)
 * Google 약관(2026-12-08 사용자 결정): Google 평점·리뷰 수·영어 이름·사진은 넣지 않는다.
 * Place ID 는 영구 저장 가능, 좌표는 최대 30일 → 확인일(d)부터 30일이 지나면 앱이 쓰지 않고
 * src/kansaiPlaces.test.ts 가 실패한다. 새 패키지로 다시 실행하거나 데이터를 지운다.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
if (!dir || !existsSync(join(dir, 'kansai_spots_and_places_all.json'))) throw new Error('패키지 폴더(kansai_spots_and_places_all.json 포함)를 인자로 주세요')
const pkg = JSON.parse(readFileSync(join(dir, 'kansai_spots_and_places_all.json'), 'utf8'))

const ID = /^(osaka|kyoto|nara)_(spot|place)_\d{3}$/
const PLACE_ID = /^[A-Za-z0-9_-]{10,300}$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

const seen = new Set()
const rows = []
for (const x of [...pkg.spots, ...pkg.generalPlaces]) {
  if (seen.has(x.id)) continue // 통합본에 일반 거점이 두 번 들어 있다
  if (!ID.test(x.id) || !PLACE_ID.test(x.googlePlaceId ?? '') || !DATE.test(x.checkedAt ?? '') ||
      !num(x.lat) || !num(x.lng) || !x.nameKr?.trim() || !x.nameJp?.trim()) throw new Error(`잘못된 항목: ${x.id}`)
  seen.add(x.id)
  rows.push({
    id: x.id, p: x.googlePlaceId, ko: x.nameKr.trim(), ja: x.nameJp.trim(),
    city: x.city, area: x.area ?? '', c: x.category ?? '', sc: x.subCategory ?? '', lat: x.lat, lng: x.lng, d: x.checkedAt,
  })
}
writeFileSync('src/kansaiPlaces.json', JSON.stringify(rows))
console.log(`검색 데이터 ${rows.length}곳 (좌표 확인일 ${[...new Set(rows.map(r => r.d))].join(', ')}, 30일 안에 다시 실행)`)
