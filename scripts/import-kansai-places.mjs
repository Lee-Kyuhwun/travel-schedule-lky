/**
 * 간사이 장소 패키지들을 앱 내장 검색 데이터(src/kansaiPlaces.json)로 바꾼다.
 *
 * 사용: node scripts/import-kansai-places.mjs <명소·거점 폴더> [맛집 폴더] [탐닉 폴더]
 * - 명소·거점: kansai_spots_and_places_all.json (Google Place ID·Google 좌표 → 30일 만료 d)
 * - 맛집: kansai_restaurants_all.json (타베로그·OSM 좌표 → Google 아님, 만료 없음, ID 는 pinlog-kansai-gourmet-<id>)
 * - 탐닉: space_tamnik_kansai_restaurants.json (Google Place ID·Google 좌표 → 수집일부터 30일 만료 d)
 * Google 약관(2026-12-08 사용자 결정): Google 평점·리뷰 수·영어 이름·사진은 넣지 않는다.
 * Place ID 는 영구 저장 가능, Google 좌표는 최대 30일 → 확인일(d)부터 30일이 지나면 앱이 쓰지 않고
 * src/kansaiPlaces.test.ts 가 실패한다. 새 패키지로 다시 실행하거나 데이터를 지운다.
 * 사진은 이미 public/kansai/{spots,gourmet}, public/tamnik 와 src/kansaiPhotos.json 에 있어 여기서 다루지 않는다.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [spotsDir, gourmetDir, tamnikDir] = process.argv.slice(2)
const read = (dir, file) => {
  if (!dir || !existsSync(join(dir, file))) throw new Error(`${file} 이 있는 폴더를 인자로 주세요`)
  return JSON.parse(readFileSync(join(dir, file), 'utf8'))
}

const PLACE_ID = /^[A-Za-z0-9_-]{10,300}$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const norm = s => s.normalize('NFKC').replace(/[\s·・()\-]/g, '').toLowerCase()
const CITY = { 오사카: 'osaka', 교토: 'kyoto', 나라: 'nara', osaka: 'osaka', kyoto: 'kyoto', nara: 'nara' }

const rows = []
const ids = new Set()
const placeIds = new Set()
const names = new Set() // 같은 가게가 맛집·탐닉 양쪽에 있으면 먼저 넣은 쪽만 남긴다
const add = (row, check) => {
  if (!check || !row.ko || !row.ja || !num(row.lat) || !num(row.lng) || !row.city) throw new Error(`잘못된 항목: ${row.id}`)
  if (ids.has(row.id) || placeIds.has(row.p) || names.has(`${row.city}|${norm(row.ja)}`)) return false
  ids.add(row.id); placeIds.add(row.p); names.add(`${row.city}|${norm(row.ja)}`)
  rows.push(row)
  return true
}

// 1) 명소 570 + 일반 거점 162 (통합본에 일반 거점이 두 번 들어 있어 ID 로 거른다)
const pkg = read(spotsDir, 'kansai_spots_and_places_all.json')
for (const x of [...pkg.spots, ...pkg.generalPlaces]) {
  if (ids.has(x.id)) continue
  add({ id: x.id, p: x.googlePlaceId, ko: x.nameKr?.trim(), ja: x.nameJp?.trim(), city: x.city, area: x.area ?? '',
    c: x.category ?? '', sc: x.subCategory ?? '', lat: x.lat, lng: x.lng, d: x.checkedAt },
  /^(osaka|kyoto|nara)_(spot|place)_\d{3}$/.test(x.id) && PLACE_ID.test(x.googlePlaceId ?? '') && DATE.test(x.checkedAt ?? ''))
}
const counts = { spots: rows.length, gourmet: 0, tamnik: 0 }

// 2) 맛집 543 (좌표 없는 2곳은 지도에 둘 수 없어 뺀다)
if (gourmetDir) {
  for (const x of read(gourmetDir, 'kansai_restaurants_all.json').restaurants) {
    if (!num(x.lat) || !num(x.lng)) continue
    const ok = add({ id: `gourmet_${x.id}`, p: `pinlog-kansai-gourmet-${x.id}`, ko: x.nameKr?.trim(), ja: x.nameJp?.trim(), city: x.city,
      area: x.area ?? '', c: '음식점', sc: x.category ?? '', lat: x.lat, lng: x.lng,
      // 타베로그 점수·리뷰 수·매장 URL (첨부 자료 값, Google 평점 아님) → 검색 결과·상세에 '타베로그 ★' 로 표시
      ...(num(x.tabelogScore) ? { ts: x.tabelogScore } : {}), ...(num(x.tabelogReviews) ? { tr: x.tabelogReviews } : {}),
      ...(/^https:\/\/tabelog\.com\//.test(x.tabelogUrl ?? '') ? { tu: x.tabelogUrl } : {}) }, /^[a-z0-9-]{3,80}$/.test(x.id))
    if (ok) counts.gourmet++
  }
}

// 3) 탐닉 145
if (tamnikDir) {
  const t = read(tamnikDir, 'space_tamnik_kansai_restaurants.json')
  const d = t.meta?.collectedAt
  if (!DATE.test(d ?? '')) throw new Error('탐닉 meta.collectedAt 이 없습니다')
  for (const x of t.restaurants) {
    // 115곳은 한국어·일본어 이름 중 하나가 비어 있다 → 대표 이름(name, 크리에이터 표기)으로 채운다.
    const ko = x.nameKo?.trim() || x.name?.trim(), ja = x.nameJp?.trim() || x.name?.trim()
    const ok = add({ id: `tamnik_${x.placeId}`, p: x.placeId, ko, ja, city: CITY[x.city],
      area: x.area ?? '', c: '음식점', sc: x.category ?? '', lat: x.lat, lng: x.lng, d }, PLACE_ID.test(x.placeId ?? ''))
    if (ok) counts.tamnik++
  }
}

writeFileSync('src/kansaiPlaces.json', JSON.stringify(rows))
console.log(`검색 데이터 ${rows.length}곳 (명소·거점 ${counts.spots}, 맛집 ${counts.gourmet}, 탐닉 ${counts.tamnik}). ` +
  `Google 좌표 확인일 ${[...new Set(rows.flatMap(r => r.d ? [r.d] : []))].join(', ')} → 30일 안에 다시 실행`)
