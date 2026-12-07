import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { menuOneLiner, placeOneLiner } from './placeOneLiner.ts'

test('추천 글에서 점수·리뷰·수상·가격 조각을 빼고 설명 문장만 남긴다', () => {
  assert.equal(placeOneLiner('3.85점·리뷰 1,903건. 시모가모의 정원 찻집, 와라비모치와 말차.'), '시모가모의 정원 찻집, 와라비모치와 말차')
  assert.equal(placeOneLiner('3.81점·리뷰 1,230건, 스위츠 WEST 백명점 2026. 교토 파티스리 대표격.'), '교토 파티스리 대표격')
  assert.equal(placeOneLiner('3.69점·리뷰 102건. 교토역 동쪽의 동네 스시집, 2,000~2,999엔.'), '교토역 동쪽의 동네 스시집')
  assert.equal(placeOneLiner('3.65점·리뷰 782건, 아시안·에스닉 WEST 백명점 선정. 비리야니 전문.'), '비리야니 전문')
  // 랭킹·줄·영업 시작 같은 운영 정보 문장은 건너뛴다
  assert.equal(placeOneLiner("오사카 카레 랭킹 1위(4.03), 브론즈 2년 연속. 오전 10:05경 정리권 배포, 11:45 영업 시작. 밤에는 칵테일 바 'Bar Thyme'로 영업."), "밤에는 칵테일 바 'Bar Thyme'로 영업")
})

test('설명 문장이 없으면 장점의 비수치 조각, 그것도 없으면 null', () => {
  assert.equal(placeOneLiner('이탈리안 맛집. 타베로그 3.7점(리뷰 672건), 타베로그 백명점 2025. 점심 ¥1,000～¥1,999, 저녁 ¥5,000～¥5,999.',
    '장점: 타베로그 상위권 평점, 백명점·어워드 이력, 점심 1,500엔 이하 가성비, 역에서 도보권 / 단점: 미확인'), '점심 1,500엔 이하 가성비 · 역에서 도보권')
  assert.equal(placeOneLiner('우동 / 타베로그 3.76, 저녁 ～¥999.', '장점: 타베로그 상위권 평점'), null)
  assert.equal(placeOneLiner(''), null)
  // OpenStreetMap 자동 소개는 카테고리·지역 반복이라 설명으로 치지 않는다
  assert.equal(placeOneLiner('키타의 라멘 음식점. OpenStreetMap에 2026-11-29 기준으로 등록된 장소.'), null)
})

test('첨부 맛집 전체: 결과에 점수·리뷰 수·시각이 남지 않고 길이는 80자 이하', () => {
  const items = JSON.parse(readFileSync(new URL('../kansaiGourmet.json', import.meta.url), 'utf8')) as { why?: string; prosCons?: string }[]
  const lines = items.map(x => placeOneLiner(x.why, x.prosCons)).filter((x): x is string => !!x)
  assert.ok(lines.length >= 400, `설명 줄 ${lines.length}곳`)
  for (const line of lines) {
    assert.ok(line.length <= 80, line)
    assert.doesNotMatch(line, /\d(?:\.\d+)?\s*점|리뷰\s*[\d,]+|\d{1,2}:\d{2}|백명점|OpenStreetMap/u, line)
  }
})

test('설명 문장이 없는 맛집은 대표 메뉴로 트리플식 문장을 만들고, 메뉴가 없으면 null', () => {
  assert.equal(menuOneLiner('기슈오리 소바', '라멘'), '기슈오리 소바를 맛볼 수 있는 라멘 맛집')
  assert.equal(menuOneLiner('오마카세 코스', '야키니쿠'), '오마카세 코스를 맛볼 수 있는 야키니쿠 맛집')
  assert.equal(menuOneLiner('스파이스 카레 (키마·야채 등)', '카레'), '스파이스 카레 (키마·야채 등)를 맛볼 수 있는 카레 맛집')
  assert.equal(menuOneLiner('와풍 곱창 조림', '소고기요리'), '와풍 곱창 조림을 맛볼 수 있는 소고기요리 맛집')
  assert.equal(menuOneLiner('', '라멘'), null)
  assert.equal(menuOneLiner(null, '라멘'), null)
})
