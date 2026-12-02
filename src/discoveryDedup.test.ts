import test from 'node:test'
import assert from 'node:assert/strict'
import { SpotDeduper, normalizeSpotName, type DedupSpot } from './discoveryDedup.ts'

const spot = (key: string, ko: string, ja: string, lat = 34.6687, lng = 135.5013): DedupSpot => ({
  key, ko, ja, lat, lng,
})

test('동일 key와 동일 placeId는 한 화면에 1회만 노출한다', () => {
  const deduper = new SpotDeduper()
  const a = spot('osaka:fukutaro', '후쿠타로 본점', '福太郎 本店')
  const b = spot('osaka:fukutaro-dup', '후쿠타로', '福太郎')
  const c = spot('osaka:imai', '도톤보리 이마이 본점', '道頓堀 今井 本店', 34.6686, 135.5027)

  assert.equal(deduper.claim(a, 'ChIJ-fukutaro'), true)
  // 같은 key 재등록 거부
  assert.equal(deduper.claim(a, 'ChIJ-fukutaro'), false)
  // key가 달라도 placeId가 같으면 거부
  assert.equal(deduper.claim(b, 'ChIJ-fukutaro'), false)
  // 다른 장소는 허용
  assert.equal(deduper.claim(c, 'ChIJ-imai'), true)
})

test('key가 달라도 80m 이내 같은 상호는 중복으로 제외하고, 다른 지점(1km 이상)은 유지한다', () => {
  const deduper = new SpotDeduper()
  const namba = spot('osaka:rikuro', '리쿠로오지상 난바 본점', 'りくろーおじさんの店 なんば本店', 34.6649, 135.5016)
  const nearSame = spot('osm:rikuro', '리쿠로오지상 난바 본점', 'りくろーおじさんの店', 34.6651, 135.5017)
  const umeda = spot('osaka:rikuro-umeda', '리쿠로오지상 그랑프론트 오사카점', 'りくろーおじさんの店 グランフロント大阪店', 34.70488, 135.4923)

  assert.equal(deduper.claim(namba), true)
  // 80m 이내 동일 상호는 중복 차단
  assert.equal(deduper.claim(nearSame), false)
  // 우메다 지점은 거리가 멀므로 별도 허용(이름도 다름)
  assert.equal(deduper.claim(umeda), true)
})

test('take는 이미 노출된 장소를 건너뛰고 limit 개수만큼 우선순위대로 채운다', () => {
  const deduper = new SpotDeduper()
  const a = spot('osaka:a', '가게 A', '店A', 34.66, 135.50)
  const b = spot('osaka:b', '가게 B', '店B', 34.67, 135.51)
  const c = spot('osaka:c', '가게 C', '店C', 34.68, 135.52)
  const d = spot('osaka:d', '가게 D', '店D', 34.69, 135.53)

  deduper.claim(a)
  const picked = deduper.take([a, b, c, d], x => x, 2)
  assert.deepEqual(picked.map(x => x.key), ['osaka:b', 'osaka:c'])
  // 다음 섹션에서는 b, c도 제외되고 d만 남는다
  const next = deduper.take([a, b, c, d], x => x, 5)
  assert.deepEqual(next.map(x => x.key), ['osaka:d'])
})

test('normalizeSpotName은 공백과 구분 문자를 제거한다', () => {
  assert.equal(normalizeSpotName('리쿠로오지상 (본점)'), '리쿠로오지상본점')
})
