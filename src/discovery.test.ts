/**
 * @file discovery.test.ts — 발견 파이프라인 순수 함수 테스트
 * 실행: `npm test`. OSM 중복 병합과 카테고리 근거 필터·MMR 미리보기가 깨지면 여기서 막는다.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DISCOVERY_CITIES, normalizeOsmName, overpassSpotQuery, parseOverpass } from './discoveryOsm.ts'
import { buildDiscoveryFeed, decodeDiscoveryCursor, encodeDiscoveryCursor, mmrPreview, type DiscoveryItem, type EvidenceRow, type PlaceRow } from './discoveryBuild.ts'

const osaka = DISCOVERY_CITIES.find(city => city.id === 'osaka')!

test('OSM 이름은 전각·공백·지점 접미사를 정규화한다', () => {
  assert.equal(normalizeOsmName('一蘭 道頓堀店'), '一蘭道頓堀')
  assert.equal(normalizeOsmName('ＡＢＣ　Ｃａｆｅ'), 'abccafe')
  assert.equal(normalizeOsmName('すし 本店'), 'すし')
})

test('OSM 응답은 이름·좌표가 있는 음식점만 남기고 80m 안 동명 중복을 합친다', () => {
  const payload = {
    elements: [
      { type: 'node', id: 1, lat: 34.6687, lon: 135.5013, tags: { amenity: 'restaurant', name: 'たこ焼き 道頓堀', cuisine: 'takoyaki' } },
      // 같은 가게가 way 로 중복 등록. 태그가 더 많아 이 행이 남는다.
      { type: 'way', id: 2, center: { lat: 34.66871, lon: 135.50131 }, tags: { amenity: 'restaurant', name: 'たこ焼き 道頓堀', cuisine: 'takoyaki', website: 'example.com' } },
      { type: 'node', id: 3, lat: 34.7053, lon: 135.4904, tags: { amenity: 'restaurant', name: '梅田 寿司', cuisine: 'sushi' } },
      { type: 'node', id: 4, lat: 34.70, lon: 135.50, tags: { amenity: 'restaurant' } },
      { type: 'node', id: 5, lat: 34.70, lon: 135.50, tags: { amenity: 'cafe', name: 'Cafe No Cuisine' } },
      { type: 'node', id: 6, lat: 34.70, lon: 135.50, tags: { amenity: 'shop', name: 'Not Food' } },
    ],
  }
  const { places, stats } = parseOverpass(payload, osaka, '2026-11-29')
  assert.equal(stats.candidates, 6)
  assert.equal(stats.named, 4)
  assert.equal(stats.skippedNoName, 1)
  assert.equal(stats.merged, 1)
  assert.equal(places.length, 3)
  assert.deepEqual(places.map(p => p.placeKey).sort(), [
    'osaka:osm-node-3', 'osaka:osm-node-5', 'osaka:osm-way-2',
  ])
  const way = places.find(p => p.placeKey === 'osaka:osm-way-2')!
  assert.equal(way.area, '미나미')
  assert.equal(way.kind, 'food')
  assert.equal(way.tag, '다코야키')
  assert.equal(way.cuisine, 'takoyaki')
  assert.equal(way.website, 'https://example.com/')
  assert.equal(way.sourceUrl, 'https://www.openstreetmap.org/way/2')
  assert.equal(way.sourceLicense, 'ODbL 1.0')
  const cafe = places.find(p => p.placeKey === 'osaka:osm-node-5')!
  assert.equal(cafe.kind, 'cafe')
  assert.equal(cafe.tag, '카페')
})

test('관광지·쇼핑 태그를 별도 종류로 파싱하고 위키백과 문서명을 남긴다', () => {
  const payload = {
    elements: [
      { type: 'node', id: 11, lat: 34.6873, lon: 135.5259, tags: { tourism: 'attraction', name: '大阪城', 'name:ja': '大阪城', wikipedia: 'ja:大阪城' } },
      { type: 'way', id: 12, center: { lat: 34.6687, lon: 135.5013 }, tags: { shop: 'department_store', name: '百貨店', 'name:ko': '백화점' } },
      { type: 'node', id: 13, lat: 34.65, lon: 135.50, tags: { amenity: 'marketplace', name: '市場' } },
      { type: 'node', id: 14, lat: 34.65, lon: 135.50, tags: { historic: 'castle', name: '城' } },
      { type: 'node', id: 15, lat: 34.65, lon: 135.50, tags: { tourism: 'attraction' } },
    ],
  }
  const { places, stats } = parseOverpass(payload, osaka, '2026-11-29')
  assert.equal(stats.skippedNoName, 1)
  assert.deepEqual(places.map(p => p.kind).sort(), ['shopping', 'shopping', 'sight', 'sight'])
  const castle = places.find(p => p.osmId === 11)!
  assert.equal(castle.kind, 'sight')
  assert.equal(castle.tag, '명소')
  assert.equal(castle.wiki, '大阪城')
  const market = places.find(p => p.osmId === 13)!
  assert.equal(market.kind, 'shopping')
  assert.equal(market.tag, '시장')
  assert.match(overpassSpotQuery(osaka), /tourism/)
  assert.match(overpassSpotQuery(osaka), /marketplace/)
})

const place = (key: string, area: string, tag: string, kind: PlaceRow['kind'] = 'food'): PlaceRow => ({
  place_key: key, city: 'osaka', kind, name_ko: key, name_ja: key, area, tag, intro: '소개', lat: 34.67, lng: 135.50,
  cuisine: null, website: null, source_label: 'OpenStreetMap', source_url: 'https://www.openstreetmap.org/node/1',
  source_license: 'ODbL 1.0', source_checked_at: '2026-11-29',
})

const evidence = (key: string, category: EvidenceRow['category'], publisher = '출처', kind: EvidenceRow['source_kind'] = 'editorial', claim: string | null = null): EvidenceRow => ({
  place_key: key, category, source_label: publisher + ' 글', source_url: 'https://example.com/' + key + '/' + category,
  publisher, source_kind: kind, published_at: '2026-11-20', checked_at: '2026-11-29', claim,
})

const awardEvidence = (key: string, label: string, claim: string, url = 'https://guide.michelin.com/jp/ja/osaka-region/osaka/restaurant/example'): EvidenceRow => ({
  place_key: key, category: 'award', source_label: label, source_url: url,
  publisher: label.includes('타베로그') ? '타베로그' : 'MICHELIN Guide', source_kind: 'award',
  published_at: null, checked_at: '2026-11-29', claim,
})

test('DB 신상은 개장 후 180일, SNS는 게시 후 120일 범위만 포함한다', () => {
  const places = [
    { ...place('new', '키타', '쇼핑', 'shopping'), opened_at: '2026-07-09' },
    { ...place('future', '키타', '쇼핑', 'shopping'), opened_at: '2026-12-06' },
    { ...place('old', '키타', '쇼핑', 'shopping'), opened_at: '2026-06-01' },
    place('video', '키타', '공원', 'sight'),
    place('stale-video', '키타', '공원', 'sight'),
  ]
  const rows = [evidence('new', 'new'), evidence('future', 'new'), evidence('old', 'new'),
    evidence('video', 'sns', '영상', 'social'),
    { ...evidence('stale-video', 'sns', '영상', 'social'), published_at: '2026-06-01' }]
  const sections = buildDiscoveryFeed({ city: 'osaka', cityName: '오사카', places, evidence: rows, today: '2026-12-05' }).sections
  assert.deepEqual(sections.find(section => section.category === 'new')?.items.map(item => item.key), ['new'])
  assert.deepEqual(sections.find(section => section.category === 'sns')?.items.map(item => item.key), ['video'])
})

const item = (key: string, area: string, tag: string): DiscoveryItem => ({
  key, city: 'osaka', kind: 'food', ko: key, ja: key, area, tag, intro: '', lat: 0, lng: 0,
  source: { label: 'OSM', url: 'https://www.openstreetmap.org/node/1' }, checkedAt: '2026-11-29',
  evidence: [], rank: 0,
})

test('MMR 미리보기는 같은 지역·음식이 반복되지 않게 고른다', () => {
  const items = [item('a', '미나미', '오코노미야키'), item('b', '미나미', '오코노미야키'), item('c', '키타', '오코노미야키')]
  assert.deepEqual(mmrPreview(items, 2, new Set()), ['a', 'c'])
  // 다른 카테고리에서 이미 쓴 항목은 피한다.
  assert.deepEqual(mmrPreview(items, 1, new Set(['a'])), ['b'])
})

test('카테고리는 해당 근거가 있는 장소만 쓰고 total·previewKeys 를 계산한다', () => {
  const places = [place('a', '미나미', '오코노미야키'), place('b', '미나미', '오코노미야키'), place('c', '키타', '오코노미야키'), place('d', '미나미', '스시')]
  const rows = [
    evidence('a', 'local'), evidence('b', 'local'),
    evidence('a', 'award', '타베로그', 'award'),
    evidence('d', 'budget', '가게 공식 메뉴', 'official', '점심 ¥980'),
    evidence('a', 'table', 'OpenStreetMap', 'open', 'OSM cuisine=okonomiyaki'),
    evidence('b', 'table', 'OpenStreetMap', 'open', 'OSM cuisine=okonomiyaki'),
    evidence('c', 'table', 'OpenStreetMap', 'open', 'OSM cuisine=okonomiyaki'),
  ]
  const feed = buildDiscoveryFeed({ city: 'osaka', cityName: '오사카', places, evidence: rows, today: '2026-11-29' })
  const local = feed.sections.find(s => s.category === 'local')!
  assert.equal(local.total, 2)
  assert.equal(local.items[0].key, 'a')
  assert.match(local.items[0].reason ?? '', /소개/)
  const award = feed.sections.find(s => s.category === 'award')!
  assert.equal(award.total, 1)
  const budget = feed.sections.find(s => s.category === 'budget')!
  assert.equal(budget.total, 1)
  assert.equal(budget.items[0].price, '점심 ¥980')
  const table = feed.sections.find(s => s.category === 'table')!
  assert.equal(table.total, 3)
  // a/b 는 local 대표라 table 미리보기에서는 겹치지 않게 c 만 먼저 보여준다.
  assert.deepEqual(table.previewKeys, ['c'])
  assert.equal(feed.catalogCount, 4)
  assert.match(feed.attribution, /OpenStreetMap/)
})

test('근거가 없는 장소는 어떤 카테고리에도 나오지 않는다', () => {
  const feed = buildDiscoveryFeed({
    city: 'osaka', cityName: '오사카', places: [place('a', '미나미', '음식점')], evidence: [], today: '2026-11-29',
  })
  assert.equal(feed.sections.length, 0)
})

test('유효 기간이 지난 근거는 현재 피드에서 빠지고 원본 행은 남는다', () => {
  const places = [place('a', '미나미', '라멘'), place('b', '키타', '스시')]
  const rows = [
    evidence('a', 'sns', '매체', 'social', '최근 소개'),
    { ...evidence('b', 'sns', '매체', 'social', '지난 소개'), checked_at: '2026-01-01' },
  ]
  const before = rows.map(row => ({ ...row }))
  const feed = buildDiscoveryFeed({ city: 'osaka', cityName: '오사카', places, evidence: rows, today: '2026-11-29' })
  const sns = feed.sections.find(section => section.category === 'sns')!
  // SNS 트렌드 만료는 120일이다. 2026-01-01 확인 근거는 332일 지나 현재 정보가 아니다.
  assert.deepEqual(sns.items.map(item => item.key), ['a'])
  assert.equal(sns.total, 1)
  assert.deepEqual(rows, before)
})

test('선정 탭은 미쉐린 빕·스타·셀렉티드와 타베로그를 구분하고 전체 개수를 먼저 계산한다', () => {
  const places = [
    place('bib', '미나미', '라멘'), place('star', '키타', '스시'),
    place('selected', '미나미', '프렌치'), place('hyaku', '키타', '오코노미야키'), place('ta', '미나미', '이자카야'),
  ]
  const rows = [
    awardEvidence('bib', '미쉐린 가이드 2026', '미쉐린 가이드 2026 빕 구르망 선정 · 라멘'),
    { ...awardEvidence('bib', '미쉐린 가이드 공개 가격대', '미쉐린 가이드 공개 가격대 ¥¥'), category: 'budget' as const },
    awardEvidence('star', '미쉐린 가이드 2026', '미쉐린 가이드 2026 1스타 선정 · 스시 · ¥¥¥'),
    awardEvidence('selected', '미쉐린 가이드 2026', '미쉐린 가이드 2026 셀렉티드 선정 · 프렌치'),
    awardEvidence('hyaku', '2025 타베로그 오코노미야키 백명점', '', 'https://award.tabelog.com/hyakumeiten/okonomiyaki/2025'),
    awardEvidence('ta', 'Tabelog Award 2026 Bronze', '', 'https://award.tabelog.com/en/restaurants'),
  ]
  const feed = buildDiscoveryFeed({ city: 'osaka', cityName: '오사카', places, evidence: rows, today: '2026-11-29' })
  const award = feed.sections.find(section => section.category === 'award')!
  assert.equal(award.total, 5)
  assert.deepEqual(feed.awardFacets?.counts, { all: 5, michelin_bib: 1, michelin_star: 1, tabelog_hyakumeiten: 1, tabelog_award: 1 })
  assert.equal(award.items.find(item => item.key === 'bib')?.reason, '2026 미쉐린 빕 구르망')
  assert.equal(award.items.find(item => item.key === 'selected')?.award?.filter, null)
  assert.equal(award.items.find(item => item.key === 'bib')?.price, '¥¥')

  const bibOnly = buildDiscoveryFeed({
    city: 'osaka', cityName: '오사카', places, evidence: rows, today: '2026-11-29', awardFilter: 'michelin_bib',
  }).sections.find(section => section.category === 'award')!
  assert.equal(bibOnly.total, 1)
  assert.equal(bibOnly.items[0].key, 'bib')

  const selectedOnly = buildDiscoveryFeed({
    city: 'osaka', cityName: '오사카', places, evidence: rows, today: '2026-11-29', awardFilter: 'michelin_star',
  }).sections.find(section => section.category === 'award')!
  assert.deepEqual(selectedOnly.items.map(item => item.key), ['star'])

  const facetFiltered = buildDiscoveryFeed({
    city: 'osaka', cityName: '오사카', places, evidence: rows, today: '2026-11-29',
    awardFilter: 'all', awardPrice: '¥¥¥', awardTag: '스시', awardArea: '키타',
  }).sections.find(section => section.category === 'award')!
  assert.deepEqual(facetFiltered.items.map(item => item.key), ['star'])
})

test('커서 페이지네이션은 전체 순서를 중복·누락 없이 끝까지 읽는다', () => {
  const places = Array.from({ length: 25 }, (_, i) => place('p' + String(i).padStart(2, '0'), '미나미', '오코노미야키'))
  const rows = places.map(p => evidence(p.place_key, 'table', 'OpenStreetMap', 'open', 'OSM cuisine=okonomiyaki'))
  const full = buildDiscoveryFeed({ city: 'osaka', cityName: '오사카', places, evidence: rows, today: '2026-11-29' })
  const expected = full.sections.find(section => section.category === 'table')!.items.map(item => item.key)
  const seen: string[] = []
  let cursor: string | null = null
  for (let page = 0; page < 10; page++) {
    const result = buildDiscoveryFeed({
      city: 'osaka', cityName: '오사카', places, evidence: rows, today: '2026-11-29',
      pageSize: 7, cursors: { table: cursor ?? undefined },
    })
    const section = result.sections.find(item => item.category === 'table')!
    assert.equal(section.total, 25)
    seen.push(...section.items.map(item => item.key))
    cursor = section.nextCursor
    if (!cursor) break
  }
  assert.equal(cursor, null)
  assert.deepEqual(seen, expected)
  assert.equal(new Set(seen).size, 25)
  // 커서는 정렬 튜플을 담고, 잘못된 값은 첫 페이지로 되돌린다.
  const tuple = decodeDiscoveryCursor(encodeDiscoveryCursor([1, 5, 2, 1, 'p00']))
  assert.deepEqual(tuple, [1, 5, 2, 1, 'p00'])
  assert.equal(decodeDiscoveryCursor('not-a-cursor'), null)
})

test('커서 행이 삭제되거나 앞쪽에 새 후보가 생겨도 다음 페이지가 중복되지 않는다', () => {
  const base = Array.from({ length: 25 }, (_, i) => place('p' + String(i).padStart(2, '0'), '미나미', '오코노미야키'))
  const rows = base.map(p => evidence(p.place_key, 'table', 'OpenStreetMap', 'open', 'OSM cuisine=okonomiyaki'))
  const first = buildDiscoveryFeed({ city: 'osaka', cityName: '오사카', places: base, evidence: rows, today: '2026-11-29', pageSize: 10 })
  const section = first.sections.find(item => item.category === 'table')!
  assert.equal(section.items.length, 10)
  // 첫 페이지에 없던 새 후보가 커서 앞쪽에 추가되고, 커서 행 자체는 사라진 상황.
  const changed = base.filter(p => p.place_key !== 'p09')
  changed.push(place('p00a', '미나미', '오코노미야키'))
  const next = buildDiscoveryFeed({
    city: 'osaka', cityName: '오사카', places: changed, evidence: rows, today: '2026-11-29',
    pageSize: 10, cursors: { table: section.nextCursor! },
  }).sections.find(item => item.category === 'table')!
  assert.equal(next.items[0]?.key, 'p10')
  assert.equal(next.items.some(item => section.items.some(seen => seen.key === item.key)), false)
})

test('300곳이 넘는 카테고리도 40곳씩 중복 없이 끝까지 읽는다', () => {
  const places = Array.from({ length: 350 }, (_, i) => place('p' + String(i).padStart(3, '0'), '미나미', '오코노미야키'))
  const rows = places.map(p => evidence(p.place_key, 'table', 'OpenStreetMap', 'open', 'OSM cuisine=okonomiyaki'))
  const seen: string[] = []
  let cursor: string | null = null
  for (let page = 0; page < 20; page++) {
    const result: ReturnType<typeof buildDiscoveryFeed>['sections'][number] = buildDiscoveryFeed({
      city: 'osaka', cityName: '오사카', places, evidence: rows, today: '2026-11-29',
      limit: 40, pageSize: 40, cursors: cursor ? { table: cursor } : undefined,
    }).sections.find(item => item.category === 'table')!
    assert.equal(result.total, 350)
    assert.ok(result.items.length <= 40)
    seen.push(...result.items.map(item => item.key))
    cursor = result.nextCursor
    if (!cursor) break
  }
  assert.equal(cursor, null)
  assert.equal(seen.length, 350)
  assert.equal(new Set(seen).size, 350)
})

test('SNS·신상·인기는 근거 종류와 개업일을 엄격하게 확인한다', () => {
  const sight = place('sight', '미나미', '명소', 'sight')
  const cafe = { ...place('cafe', '미나미', '카페', 'cafe'), opened_at: '2026-11-01' }
  const unknown = { ...place('unknown', '키타', '카페', 'cafe'), opened_at: null }
  const rows: EvidenceRow[] = [
    { ...evidence('sight', 'sns', '관광국', 'official'), platform: 'youtube', source_url: 'https://www.youtube.com/watch?v=abc' },
    { ...evidence('cafe', 'new', '카페 공식', 'official'), published_at: '2026-11-02' },
    evidence('unknown', 'new', '카페 공식', 'official'),
    { ...evidence('cafe', 'sns', '발행처 A', 'social'), published_at: '2026-11-20' },
    { ...evidence('cafe', 'sns', '발행처 B', 'social'), published_at: '2026-11-21' },
  ]
  const feed = buildDiscoveryFeed({ city: 'osaka', cityName: '오사카', places: [sight, cafe, unknown], evidence: rows, today: '2026-11-29' })
  const sns = feed.sections.find(section => section.category === 'sns')!
  assert.deepEqual(sns.items.map(item => item.key), ['cafe', 'sight'])
  assert.equal(sns.items.find(item => item.key === 'sight')!.kind, 'sight')
  const fresh = feed.sections.find(section => section.category === 'new')!
  assert.deepEqual(fresh.items.map(item => item.key), ['cafe'])
  assert.equal(fresh.items[0].openedAt, '2026-11-01')
  const trending = feed.sections.find(section => section.category === 'trending')!
  assert.deepEqual(trending.items.map(item => item.key), ['cafe'])
  assert.equal(trending.basis, '인기 근거 확인')

  // 발행처가 한 곳이면 '요즘 뜨는'에서 제외한다(단순 소개는 인기 근거가 아니다).
  const single = buildDiscoveryFeed({
    city: 'osaka', cityName: '오사카', places: [cafe], today: '2026-11-29',
    evidence: rows.filter(row => row.place_key === 'cafe' && row.category === 'sns').slice(0, 1),
  })
  assert.equal(single.sections.some(section => section.category === 'trending'), false)
})

test('대표 카테고리는 SNS·신상에도 적용되어 미리보기 중복을 줄인다', () => {
  const places = [place('a', '미나미', '라멘'), place('b', '키타', '라멘')]
  const rows: EvidenceRow[] = [
    evidence('a', 'table', 'OpenStreetMap', 'open', 'OSM cuisine=ramen'),
    { ...evidence('a', 'sns', '발행처 A', 'social'), published_at: '2026-11-20' },
    { ...evidence('a', 'sns', '발행처 B', 'social'), published_at: '2026-11-21' },
    evidence('b', 'table', 'OpenStreetMap', 'open', 'OSM cuisine=ramen'),
  ]
  const feed = buildDiscoveryFeed({ city: 'osaka', cityName: '오사카', places, evidence: rows, today: '2026-11-29' })
  const previews = feed.sections.flatMap(section => section.previewKeys)
  assert.equal(new Set(previews).size, previews.length)
  assert.ok(feed.sections.some(section => section.category === 'trending'))
})
