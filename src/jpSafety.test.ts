/**
 * @file jpSafety.test.ts — 긴급·안전 정보가 확인된 값만 담았는지 고정한다.
 * 전화번호·운영시간·관할·공식 링크가 비거나 중복되면 실패한다.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { JP_EMERGENCY } from './curation.ts'
import {
  JP_CONSULATE, JP_DISASTER, JP_MEDICAL, JP_PASSPORT_LOSS, JP_SAFETY_CHECKED_AT, JP_SAFETY_LINKS,
  JP_SAFETY_PHONES, JP_SAFETY_SOURCES, JP_TOURIST_SUPPORT,
} from './jpSafety.ts'

test('확인일은 ISO 날짜이고 공식 출처가 있다', () => {
  assert.match(JP_SAFETY_CHECKED_AT, /^\d{4}-\d{2}-\d{2}$/)
  assert.ok(JP_SAFETY_SOURCES.length >= 4)
  for (const source of JP_SAFETY_SOURCES) {
    assert.ok(source.label.trim(), '출처 이름 누락')
    assert.match(source.url, /^https:\/\//, `${source.label} https 아님`)
  }
})

test('긴급 전화는 JP_EMERGENCY 한 곳에서 오고 tel 링크가 맞다', () => {
  assert.equal(JP_SAFETY_PHONES.length, JP_EMERGENCY.items.length)
  const values = JP_SAFETY_PHONES.map(phone => phone.value)
  assert.ok(values.includes('110'), '경찰 110 누락')
  assert.ok(values.includes('119'), '소방 119 누락')
  assert.ok(values.some(value => value.includes('050-3816-2787')), 'JNTO 누락')
  assert.ok(values.some(value => value.includes('4256-2345')), '총영사관 누락')
  for (const phone of JP_SAFETY_PHONES) {
    assert.ok(phone.label.trim(), '전화 이름 누락')
    assert.match(phone.tel, /^tel:\+?\d{2,}$/, `${phone.label} tel 형식 오류`)
    assert.equal(phone.tel.replace(/\D/g, ''), phone.value.replace(/\D/g, ''), `${phone.label} 번호 불일치`)
  }
})

test('총영사관은 관할·주소·운영시간·연락 방법을 모두 보여준다', () => {
  assert.match(JP_CONSULATE.jurisdiction, /오사카부/)
  assert.match(JP_CONSULATE.jurisdiction, /와카야마현/)
  assert.match(JP_CONSULATE.address, /大阪府大阪市中央区/)
  assert.match(JP_CONSULATE.access, /난바역/)
  assert.ok(JP_CONSULATE.hours.length >= 3)
  assert.ok(JP_CONSULATE.hours.some(hours => hours.includes('09:00~16:00')))
  assert.ok(JP_CONSULATE.emails.every(email => email.value.includes('@')))
  assert.match(JP_CONSULATE.source.url, /^https:\/\//)
})

test('여권 분실 대응은 경찰 신고 → 총영사관 → 귀국 순서와 수수료를 담는다', () => {
  assert.equal(JP_PASSPORT_LOSS.steps.length, 5)
  assert.match(JP_PASSPORT_LOSS.steps[0].detail, /경찰/)
  assert.match(JP_PASSPORT_LOSS.steps[1].detail, /09:00~16:00/)
  assert.match(JP_PASSPORT_LOSS.steps[3].detail, /6,240엔/)
  assert.match(JP_PASSPORT_LOSS.steps[4].detail, /귀국/)
  assert.ok(JP_PASSPORT_LOSS.links.every(link => link.url.startsWith('https://')))
  assert.match(JP_PASSPORT_LOSS.note, /취소/)
})

test('지진·재난·의료 안내는 단계와 공식 링크를 가진다', () => {
  for (const guide of [JP_DISASTER, JP_MEDICAL]) {
    assert.ok(guide.steps.length >= 4)
    assert.ok(guide.steps.every(step => step.title.trim() && step.detail.trim()))
    assert.ok(guide.links.length >= 3)
    assert.ok(guide.links.every(link => link.url.startsWith('https://')))
    assert.ok(guide.note.trim())
  }
  assert.ok(JP_DISASTER.steps.some(step => step.detail.includes('지진해일')))
  assert.ok(JP_DISASTER.links.some(link => link.url.includes('jnto.go.jp/safety-tips')))
  assert.ok(JP_DISASTER.links.some(link => link.url.includes('bousai.go.jp')))
  assert.ok(JP_MEDICAL.steps.some(step => step.detail.includes('119')))
  assert.ok(JP_MEDICAL.links.some(link => link.url.includes('mfis.pref.osaka.jp')))
})

test('관광객 지원 서비스는 전화·운영시간·공식 링크가 있고 링크가 중복되지 않는다', () => {
  assert.ok(JP_TOURIST_SUPPORT.length >= 3)
  for (const service of JP_TOURIST_SUPPORT) {
    assert.ok(service.name.trim())
    assert.ok(service.detail.trim())
    assert.match(service.source.url, /^https:\/\//)
  }
  const jnto = JP_TOURIST_SUPPORT.find(service => service.name.includes('JNTO'))
  assert.ok(jnto)
  assert.equal(jnto.tel, 'tel:+815038162787')
  assert.match(jnto.detail, /24시간/)
  const kix = JP_TOURIST_SUPPORT.find(service => service.name.includes('KIX'))
  assert.ok(kix)
  assert.match(kix.detail, /09:00~19:00/)

  // 같은 공식 페이지를 여러 섹션에서 참조하는 것은 정상이다. 각 목록 안에서만 중복을 막는다.
  for (const links of [JP_SAFETY_LINKS, JP_SAFETY_SOURCES, JP_DISASTER.links, JP_MEDICAL.links, JP_PASSPORT_LOSS.links]) {
    const urls = links.map(link => link.url)
    assert.equal(new Set(urls).size, urls.length, '같은 링크를 한 목록에 두 번 담았다')
  }
})
