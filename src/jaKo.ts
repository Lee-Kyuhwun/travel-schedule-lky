/**
 * @file jaKo.ts — Hot Pepper 일본어 데이터를 한국어 화면 모델로 바꾸는 순수 모듈
 *
 * 역할:
 *  - 가게 이름에서 광고성 문구(개별룸·무한리필·할인 등)를 분리하고, name_kana 를 한글 음역한다.
 *  - genre/sub_genre/catch/이름에서 확인 가능한 음식 종류를 뽑고, 운영 형태·제공 조건을 별도 속성으로 나눈다.
 *  - 예산·지역·영업시간을 한국어 표기로 바꾸고, 목록용 1줄 요약을 만든다.
 *  - 추천순 목록에서 음식 종류·브랜드·지역이 몰리지 않도록 결정적(daily) 재정렬을 한다.
 *
 * 의존성: `hotpepper.ts` 의 `kanaToHangul`·`nameKey`·타입. React/DOM 에 의존하지 않아 단위 테스트가 쉽다.
 * 데이터 흐름: HotPepperShop → cleanShopName/classifyFood → displayShop → MixedRow·HotPepperTab.
 * 정책: Hot Pepper API 가 주지 않는 대표 메뉴는 만들지 않는다. 분류는 제공된 문자열에 있는 근거만 쓴다.
 * 학습 문법: 유니코드 NFKC 정규화, 정규식, Map/Set, 제네릭, 결정적 해시.
 */

import { kanaToHangul, nameKey, type HotPepperShop, type Mixed } from './hotpepper.ts'
import type { Spot } from './curation.ts'

// ───────── 1. 이름 정리 ─────────

/** 이름 앞뒤에서 떼어 낼 광고성 문구. 이름 자체(상호)가 아니라 조건을 설명하는 말이다. */
const AD_PREFIX = [
  '完全個室', '半個室', '個室', '食べ放題', '飲み放題', '貸切', '宴会', '二次会', '歓迎',
  '時間無制限', '食べ飲み放題', '全席完全個室', '個室完備',
  'デート', '女子会', '接待', '合コン', '大人数', '少人数', '最大', 'クーポン', '現金',
  'キャッシュレス', '話題', '人気', '新規', 'オープン', '記念日', '誕生日', 'サプライズ',
  '夜景', '駅近', '駐車場', 'Wi-Fi', '喫煙', '禁煙', 'ランチ', 'コース', '本格',
]

/** 이름에 붙은 음식 설명. 상호보다 판매 품목을 앞세운 경우가 많아 목록에서는 분리한다. */
const DESC_PREFIX = [
  '熟成肉', '海鮮', '炉端焼き', '炉ばた焼き', '串焼き', '焼き鳥', '焼鳥', '焼肉', '焼とん',
  'もつ鍋', '餃子', '創作料理', '和食', '居酒屋', 'ダイニングバー', 'バル', 'イタリアン',
  'フレンチ', '中華', '韓国料理', 'カフェ', 'スイーツ', 'ラーメン', 'うどん', 'そば', '寿司',
  '鮨', '天ぷら', 'とんかつ', '串カツ', 'お好み焼き', 'たこ焼き', 'カレー', 'しゃぶしゃぶ',
  'すき焼き', 'うなぎ',
]

/** 이름 끝에 붙는 업종·설명. `よいもど居酒屋`처럼 상호 뒤에 붙은 경우만 떼어 낸다. */
const DESC_SUFFIX = [
  '居酒屋', 'ダイニングバー', 'バル', '焼肉', '焼き鳥', '焼鳥', '海鮮', '和食', '創作料理',
  'カフェ', 'スイーツ', 'ラーメン', 'うどん', 'そば', '寿司', '天ぷら', 'とんかつ', '串カツ',
  'お好み焼き', 'たこ焼き', 'カレー', 'しゃぶしゃぶ', 'すき焼き', 'うなぎ',
]

const stripMarks = (s: string) => s.replace(/[！!★☆●◎◆■□♪…\-–—・,、。]/gu, '').trim()

function isAdOrDescPart(part: string): boolean {
  const p = stripMarks(part)
  if (!p) return true
  // 영문·숫자가 섞인 이름(예: 焼とんya)은 브랜드일 수 있으므로 건드리지 않는다.
  if (/[A-Za-z0-9]/.test(p)) return false
  if (AD_PREFIX.some(w => p === w || (p.length > w.length && p.includes(w)))) return true
  if (DESC_PREFIX.some(w => p === w || (p.length > w.length && p.startsWith(w)))) return true
  return false
}

function cleanJapaneseToken(token: string): string {
  let t = token.normalize('NFKC').trim()
  // 영문이 섞인 이름(`焼とんya`)은 브랜드 전체를 보존한다. 음식 접두 제거보다 먼저 처리한다.
  if (/[A-Za-z0-9]/.test(t)) return stripMarks(t)
  // `串カツ肉カブキ`처럼 음식 종류가 브랜드 앞에 붙은 한 토큰은 음식 접두만 떼고 브랜드를 남긴다.
  // 단 `熟成肉と海鮮`처럼 뒤에도 음식 설명이 이어지면 광고/설명 토큰이므로 통째로 버린다.
  for (const w of DESC_PREFIX) {
    if (t.length <= w.length + 1 || !t.startsWith(w)) continue
    const rest = t.slice(w.length).trim()
    if (rest && !DESC_PREFIX.some(x => rest.includes(x))) { t = rest; break }
  }
  // `個室`·`串焼き`처럼 토큰 전체가 광고/음식 설명이면 상호가 아니므로 버린다.
  if (isAdOrDescPart(t)) return ''
  // `焼とんya`처럼 영문이 섞인 토큰은 상호다. 음식 설명으로 오인해 앞부분을 떼지 않는다.
  if (/[A-Za-z0-9]/.test(t)) return stripMarks(t)
  const parts = t.split('・').map(p => p.trim()).filter(Boolean)
  if (parts.length > 1) {
    const kept = parts.filter(p => !isAdOrDescPart(p))
    if (!kept.length) return ''
    t = kept.join('・')
  }
  // 접두 광고·설명은 한 번만 떼어 낸다(브랜드 중간의 글자는 보존).
  for (const w of [...AD_PREFIX, ...DESC_PREFIX]) {
    if (t.startsWith(w) && t.length > w.length + 1) {
      t = t.slice(w.length).trim()
      break
    }
  }
  // `よいもど居酒屋`처럼 상호 뒤에 붙은 업종만 떼어 낸다.
  for (const w of DESC_SUFFIX) {
    if (t.endsWith(w) && t.length > w.length + 1) {
      t = t.slice(0, -w.length).trim()
      break
    }
  }
  return stripMarks(t)
}

/** 가나 읽기에서 이름과 무관한 광고·설명을 통째로 지운다. 띄어쓰기가 없는 name_kana 대응. */
const KANA_NOISE = [
  'ぜんせきかんぜんこしついざかや', 'のむならのみほうだいでたのしむえんかい', 'のみほうだいでたのしむえんかい',
  'ほんかくろばたやき', 'かいせんとひものやき', 'じゅくせいにくとかいせん', 'かいせんりょうり',
  'ほんかくかていりょうり', 'かていりょうり',
  'じかんむせいげん', 'たべのみほうだい', 'かんぜんこしつ', 'はんこしつ', 'たべほうだい', 'のみほうだい',
  'そうさくりょうり', 'おこのみやき', 'しゃぶしゃぶ', 'すきやき', 'くしやき', 'やきとり', 'やきにく',
  'ぎょうざ', 'かいせん', 'わしょく', 'いざかや', 'こしつ', 'えんかい', 'にじかい', 'かしきり',
  'くーぽん', 'らんち', 'こーす', 'ぜんせき', 'かんび',
] as const

const toHiragana = (s: string) => s.replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60))

function cleanKanaReading(kana: string): string {
  let k = toHiragana(kana.normalize('NFKC')).replace(/\[[^\]]*\]/gu, ' ')
  // 긴 표현부터 지워 `かいせん`이 `かいせんりょうり`의 일부만 남기는 일을 막는다.
  for (const phrase of [...KANA_NOISE].sort((a, b) => b.length - a.length)) k = k.split(phrase).join(' ')
  k = k.replace(/[・、,]/gu, ' ').replace(/\s+/g, ' ').trim()
  return kanaToHangul(k)
}

/** `name`과 `name_kana`에서 광고성 문구를 분리한다. 한글 음역은 가나가 있을 때만 만든다. */
export function cleanShopName(shop: Pick<HotPepperShop, 'name' | 'kana'>): { nameKo: string; nameJa: string } {
  const rawJa = shop.name.normalize('NFKC').trim()
  const jaTokens = rawJa.split(/\s+/).filter(Boolean)
  const keptJa = jaTokens
    .map((token, index) => ({ token: cleanJapaneseToken(token), index }))
    .filter(item => item.token)
  const nameJa = (keptJa.length ? keptJa.map(item => item.token) : jaTokens).join(' ').trim() || rawJa

  if (!shop.kana) return { nameKo: '', nameJa }
  const kanaTokens = shop.kana.normalize('NFKC').trim().split(/\s+/).filter(Boolean)
  // 일본어 이름과 읽기의 토큰 수가 같으면, 이름에서 버린 토큰과 같은 위치의 읽기도 버린다.
  // 이렇게 해야 `個室 熟成肉と海鮮 こなれ 難波店`의 읽기에서 `トカイセン` 같은 조각이 남지 않는다.
  // 이름에서 남은 부분이 전부 가나(예: `あっとほーむばー ぼくるーむ`)면 그 부분을 직접 음역한다.
  // 가나 전체를 쓰면 앞의 광고 문구까지 딸려 오므로, 읽기보다 일본어 이름 쪽이 더 정확하다.
  const allKanaName = keptJa.length > 0 && keptJa.every(item =>
    !/[\u3400-\u9fff]/u.test(item.token) && !/[A-Za-z0-9]/u.test(item.token))
  const cleanedKo = allKanaName
    ? keptJa.map(item => kanaToHangul(item.token)).filter(Boolean)
    : kanaTokens.length === jaTokens.length && keptJa.length > 0
      ? keptJa.map(item => cleanKanaReading(kanaTokens[item.index])).filter(Boolean)
      : [cleanKanaReading(shop.kana)].filter(Boolean)
  let nameKo = cleanedKo.join(' ').trim()
  if (!nameKo) nameKo = kanaToHangul(shop.kana)
  // 가나 정리에서 남은 광고 읽기를 한국어 단계에서 한 번 더 지운다(오탈자·긴 체인명 대비).
  for (const noise of ['칸젠코시츠', '한코시츠', '코시츠', '타베노미호다이', '타베호다이', '노미호다이', '지칸무세이겐', '엔카이', '니지카이', '쿠폰', '란치', '코스', '카시키리', '칸비', '젠세키', '이자카야']) {
    nameKo = nameKo.split(noise).join(' ')
  }
  nameKo = nameKo.replace(/\s+/g, ' ').trim()
  if (!nameKo) nameKo = kanaToHangul(shop.kana)
  // 지점 표기는 한국어에서도 `점`으로 통일한다. `혼텐`은 먼저 `본점`으로 바꾼다.
  nameKo = nameKo
    .replace(/혼텐$/u, '본점')
    .replace(/시텐$/u, '지점')
    .replace(/오오사카/gu, '오사카')
    .replace(/텐$/u, '점')
    .replace(/\s+/g, ' ')
    .trim()
  nameKo = spaceBranch(nameKo)
  return { nameKo, nameJa }
}

// ───────── 2. 음식 종류·운영 형태·제공 조건 ─────────

type CuisineRule = { pattern: RegExp; label: string }

/**
 * 구체적인 음식 → 포괄적인 업종 순서. `居酒屋`보다 `うどん`을 먼저 보므로
 * 우동 전문점이 이자카야로만 보이는 오분류를 줄인다.
 */
const CUISINE_RULES: readonly CuisineRule[] = [
  { pattern: /ラーメン|らーめん|中華そば|つけ麺|라멘/u, label: '라멘' },
  { pattern: /うどん|饂飩|우동/u, label: '우동' },
  { pattern: /そば|蕎麦|소바/u, label: '소바' },
  { pattern: /寿司|鮨|すし|스시/u, label: '스시' },
  { pattern: /熟成肉.*海鮮|海鮮.*熟成肉|숙성육.*해산물|해산물.*숙성육/u, label: '숙성육·해산물 요리' },
  { pattern: /熟成肉|숙성육/u, label: '숙성육 요리' },
  { pattern: /海鮮|魚介|炉端|炉ばた|해산물/u, label: '해산물 요리' },
  { pattern: /焼肉|ホルモン|야키니쿠/u, label: '야키니쿠' },
  { pattern: /牛カツ|牛かつ|ビーフカツ|규카츠/u, label: '규카츠' },
  { pattern: /とんかつ|豚カツ|とん勝|돈카츠/u, label: '돈카츠' },
  { pattern: /串カツ|串かつ|串揚げ|쿠시카츠/u, label: '쿠시카츠' },
  { pattern: /焼きとん|焼とん|やきとん|돼지고기\s*꼬치/u, label: '돼지고기 꼬치구이' },
  { pattern: /焼き鳥|焼鳥|やきとり|닭꼬치/u, label: '닭꼬치' },
  { pattern: /餃子|ぎょうざ|교자|일본식\s*만두/u, label: '일본식 만두' },
  { pattern: /お好み焼き|오코노미야키/u, label: '오코노미야키' },
  { pattern: /たこ焼き|타코야키/u, label: '타코야키' },
  { pattern: /カレー|카레/u, label: '카레' },
  { pattern: /しゃぶしゃぶ|すき焼き|샤부샤부|스키야키/u, label: '샤부샤부·스키야키' },
  { pattern: /もつ鍋|鍋|나베/u, label: '나베' },
  { pattern: /天ぷら|덴푸라/u, label: '덴푸라' },
  { pattern: /うなぎ|장어/u, label: '장어' },
  { pattern: /パスタ|ピザ|イタリアン|이탈리안/u, label: '이탈리안' },
  { pattern: /フレンチ|프렌치/u, label: '프렌치' },
  { pattern: /中華|중식|上海|四川|北京|広東/u, label: '중식' },
  { pattern: /韓国|한식/u, label: '한식' },
  { pattern: /タイ|ベトナム|エスニック|아시안/u, label: '아시안' },
  { pattern: /カフェ|スイーツ|카페|디저트/u, label: '카페·디저트' },
  { pattern: /居酒屋|이자카야/u, label: '이자카야' },
  { pattern: /ダイニングバー|バル|バー(?!ベキュー)|다이닝/u, label: '다이닝 바' },
  { pattern: /和食|일본 요리/u, label: '일본 요리' },
  { pattern: /洋食|양식/u, label: '양식' },
  { pattern: /創作料理|창작/u, label: '창작 요리' },
  { pattern: /カラオケ|パーティ|파티/u, label: '파티 공간' },
]

const GENRE_CUISINE: Readonly<Record<string, string>> = {
  '居酒屋': '이자카야',
  '和食': '일본 요리',
  'ダイニングバー・バル': '다이닝 바',
  '焼肉・ホルモン': '야키니쿠',
  'イタリアン・フレンチ': '이탈리안·프렌치',
  'お好み焼き・もんじゃ': '오코노미야키',
  '韓国料理': '한식',
  '中華': '중식',
  'カフェ・スイーツ': '카페·디저트',
  'カラオケ・パーティ': '파티 공간',
}

const STYLE_MAP: Readonly<Record<string, string>> = {
  '居酒屋': '이자카야',
  'ダイニングバー・バル': '다이닝 바',
  'カフェ・スイーツ': '카페',
}

/** 제공 문자열에 실제 근거가 있을 때만 true. `なし`·빈 값은 조건 없음으로 본다. */
const isOn = (v?: string) => !!v && !/^(なし|無し|0|不可|未確認)$/u.test(v.trim())

function offerLabels(shop: HotPepperShop, text: string): string[] {
  const out: string[] = []
  const add = (label: string) => { if (!out.includes(label)) out.push(label) }
  if (/食べ放題/u.test(text) || isOn(shop.freeFood)) add('음식 무한리필')
  if (/飲み放題/u.test(text) || isOn(shop.freeDrink)) add('음료·주류 무제한')
  if (/個室/u.test(text) || isOn(shop.privateRoom)) add('개별룸')
  if (/貸切/u.test(text)) add('단체 대관')
  if (/コース/u.test(text) || isOn(shop.course)) add('코스 요리')
  if (/ランチ/u.test(text) || isOn(shop.lunch)) add('런치')
  if (/宴会/u.test(text) || (shop.partyCapacity ?? 0) > 0) add('단체석')
  if (/クーポン/u.test(text)) add('쿠폰')
  return out
}

export type FoodClass = {
  cuisine: string
  style?: string
  offers: string[]
}

/** 제공된 문자열에서 가장 구체적인 음식 종류를 찾는다. 없으면 빈 문자열. */
export function classifyText(...parts: (string | undefined)[]): string {
  const hay = parts.filter(Boolean).join(' ')
  return CUISINE_RULES.find(rule => rule.pattern.test(hay))?.label ?? ''
}

/** Hot Pepper 가게의 음식 종류·매장 운영 형태·제공 조건을 분리한다. */
export function classifyFood(shop: HotPepperShop): FoodClass {
  const text = [
    shop.genre, shop.subGenre, shop.catch, shop.name, shop.kana, shop.lunch, shop.course,
  ].filter(Boolean).join(' ')
  const cuisine = classifyText(text)
    || (shop.genre ? GENRE_CUISINE[shop.genre] : undefined)
    || (shop.subGenre ? GENRE_CUISINE[shop.subGenre] : undefined)
    || '음식점'
  const style = (shop.genre ? STYLE_MAP[shop.genre] : undefined)
    ?? (shop.subGenre ? STYLE_MAP[shop.subGenre] : undefined)
    ?? (cuisine === '이자카야' ? '이자카야' : undefined)
  return {
    cuisine,
    ...(style ? { style } : {}),
    offers: offerLabels(shop, text),
  }
}

/**
 * 음식점이 아닌 대관·파티 공간을 목록에서 걸러 낸다.
 * `カラオケ・パーティ`라도 이름·소개에 음식 근거가 있으면 음식점으로 남긴다.
 */
export function isFoodVenue(shop: HotPepperShop): boolean {
  const venueText = [shop.name, shop.genre, shop.catch, shop.subGenre].filter(Boolean).join(' ')
  const name = shop.name ?? ''
  const foodSignal = [shop.name, shop.catch, shop.subGenre].filter(Boolean).join(' ')
  if (/パーティースペース|パーティールーム|レンタルスペース|カラオケ/iu.test(name)
    && !/料理|居酒屋|ダイニング|バル|カフェ|食堂/u.test(foodSignal)) return false
  if (!/カラオケ|パーティ/u.test(shop.genre ?? '')) return true
  return /ラーメン|うどん|寿司|焼肉|カツ|海鮮|お好み焼き|串カツ|居酒屋|ダイニング|バル|料理|食堂|カフェ|スイーツ|餃子|焼き鳥/u
    .test(venueText)
}

// ───────── 3. 예산·지역·영업시간 ─────────

/** `4001～5000円` → `¥4,001~5,000`. 범위가 없으면 단일 금액으로 표시한다. */
export function budgetKo(raw?: string): string {
  if (!raw) return ''
  const text = raw.normalize('NFKC').trim()
  if (!text) return ''
  const range = text.match(/([\d,]+)\D+([\d,]+)/u)
  if (range) {
    const a = Number(range[1].replace(/,/g, ''))
    const b = Number(range[2].replace(/,/g, ''))
    if (Number.isFinite(a) && Number.isFinite(b)) {
      return `¥${a.toLocaleString('ko-KR')}~${b.toLocaleString('ko-KR')}`
    }
  }
  const one = text.match(/([\d,]+)/u)
  if (!one) return ''
  const n = Number(one[1].replace(/,/g, ''))
  return Number.isFinite(n) ? `¥${n.toLocaleString('ko-KR')}` : ''
}

const STATION_KO: Readonly<Record<string, string>> = {
  '難波': '난바', 'なんば': '난바', '大阪難波': '오사카난바', '心斎橋': '신사이바시',
  '梅田': '우메다', '大阪梅田': '오사카우메다', '天王寺': '텐노지', '日本橋': '닛폰바시',
  'なんば駅': '난바', '京都': '교토', '京都駅': '교토', '奈良': '나라', '近鉄奈良': '긴테쓰나라',
  '堺筋本町': '사카이스지혼마치', '本町': '혼마치', '谷町九丁目': '다니마치큐초메',
  '京橋': '교바시', '鶴橋': '쓰루하시', '福島': '후쿠시마', '西梅田': '니시우메다',
  '東梅田': '히가시우메다', '淀屋橋': '요도야바시', '北浜': '기타하마', '天満': '덴마',
  'お初天神': '오하츠텐진', 'お初天神前': '오하츠텐진마에',
}

/** 이름 끝의 지점명을 한국어에서도 띄어 읽기 좋게 만든다. `만푸쿠야우메다점` → `만푸쿠야 우메다점`. */
const BRANCH_KO = [
  '난바파크스', '하비스푸라자', '오오사카우메다', '오사카우메다', '오사카난바', '신사이바시', '신사이바지', '오하츠텐진', '가와라마치',
  '신오오미야', '야마토사이다이지', '교토에키마에', '난바', '우메다', '텐마', '교토', '나라', '오사카',
] as const

function spaceBranch(nameKo: string): string {
  for (const branch of BRANCH_KO) {
    // `...난바점`뿐 아니라 `...오오사카우메다`처럼 점 표기가 없는 지점명도 띄어 쓴다.
    for (const suffix of [`${branch}점`, branch]) {
      if (!nameKo.endsWith(suffix) || nameKo.endsWith(` ${suffix}`)) continue
      const head = nameKo.slice(0, -suffix.length).trimEnd()
      // 한 글자만 남는 경우(`오오사카우메다`에서 `오` + `오사카우메다`)는 우연히 겹친 접미사다.
      if (head.length >= 2) return `${head} ${suffix}`
    }
  }
  return nameKo
}

const AREA_CITY: readonly [RegExp, string][] = [
  [/大阪|Osaka/iu, '오사카'],
  [/京都|Kyoto/iu, '교토'],
  [/奈良|Nara/iu, '나라'],
]

/** 역명을 한국어로 바꾼다. 모르는 일본어 역명은 억지 음역하지 않고 도시명으로 낮춘다. */
export function areaKo(shop: Pick<HotPepperShop, 'station' | 'address'>): string {
  const station = shop.station?.normalize('NFKC').trim()
  if (station) {
    const ko = STATION_KO[station] ?? STATION_KO[station.replace(/駅$/u, '')]
    if (ko) return `${ko}역`
  }
  for (const [pattern, city] of AREA_CITY) {
    if (pattern.test(shop.address ?? '')) return city
  }
  return ''
}

/** 일본어 영업시간의 반복 표현을 한국어로 바꾼다. 모든 문장을 번역하지 않고 표시에 필요한 부분만 다룬다. */
export function hoursKo(raw?: string): string {
  if (!raw) return ''
  return raw
    .normalize('NFKC')
    .replace(/月[～〜~]日、祝日、祝前日\s*:/gu, '매일·공휴일 ')
    .replace(/月[～〜~]金\s*:/gu, '평일 ')
    .replace(/土、日、祝日、祝前日\s*:/gu, '주말·공휴일 ')
    .replace(/祝前日/gu, '공휴일 전날')
    .replace(/祝日/gu, '공휴일')
    .replace(/月/gu, '월').replace(/火/gu, '화').replace(/水/gu, '수')
    .replace(/木/gu, '목').replace(/金/gu, '금').replace(/土/gu, '토').replace(/日/gu, '일')
    .replace(/L\.O\./gu, '주문 마감')
    .replace(/料理/gu, '음식')
    .replace(/ドリンク/gu, '음료')
    .replace(/年末年始/gu, '연말연시')
    .replace(/ディナー/gu, '저녁')
    .replace(/ランチ/gu, '점심')
    .replace(/翌/gu, '다음날')
    .replace(/定休日/gu, '휴무')
    .replace(/なし|無し/gu, '없음')
    .replace(/[、・]/gu, ' · ')
    .replace(/[～〜]/gu, '~')
    .replace(/：/gu, ':')
    .replace(/\s+/g, ' ')
    .trim()
}

// ───────── 4. 화면 모델 ─────────

export type ShopDisplay = {
  nameKo: string
  nameJa: string
  cuisine: string
  style?: string
  offers: string[]
  budget: string
  area: string
  summary: string
  hours: string
  close: string
}

/** 목록·상세가 공통으로 쓰는 한국어 표시 모델. 없는 값은 빈 문자열/빈 배열로 둔다. */
export function displayShop(shop: HotPepperShop): ShopDisplay {
  const cleaned = cleanShopName(shop)
  const cls = classifyFood(shop)
  const budget = budgetKo(shop.budget)
  const area = areaKo(shop)
  const features = [
    cls.style && cls.style !== cls.cuisine ? cls.style : '',
    ...cls.offers.slice(0, 2),
  ].filter(Boolean).join(' · ')
  const summary = [features, budget].filter(Boolean).join(' · ')
  return {
    ...cleaned,
    ...cls,
    budget,
    area,
    summary,
    hours: hoursKo(shop.open),
    close: hoursKo(shop.close),
  }
}

/** 정적 용어 사전. 번역 API 를 부르기 전에 정확히 일치하는 반복 용어를 먼저 처리한다. */
const STATIC_KO: Readonly<Record<string, string>> = {
  '居酒屋': '이자카야',
  '和食': '일본 요리',
  'ダイニングバー・バル': '다이닝 바',
  '焼肉・ホルモン': '야키니쿠',
  'イタリアン・フレンチ': '이탈리안·프렌치',
  'お好み焼き・もんじゃ': '오코노미야키',
  '韓国料理': '한식',
  '中華': '중식',
  'カフェ・スイーツ': '카페·디저트',
  'カラオケ・パーティ': '파티 공간',
  '食べ放題': '음식 무한리필',
  '飲み放題': '음료·주류 무제한',
  '個室': '개별룸',
  '貸切': '단체 대관',
  'コース': '코스 요리',
  'ランチ': '런치',
  '宴会': '단체석',
  'クーポン': '쿠폰',
}

export function staticKo(raw?: string): string {
  const key = raw?.normalize('NFKC').trim()
  return key ? STATIC_KO[key] ?? '' : ''
}

// ───────── 5. 추천순 다양성 재정렬 ─────────

type GoogleView = {
  id: string
  name: string
  area?: string
  cuisineLabel?: string
  gist?: { text: string }
  types?: string[]
}

/** 브랜드 묶음 키. 마지막 지점 토큰을 떼어 같은 체인의 다른 지점을 한 브랜드로 본다. */
function brandKey(name: string): string {
  const tokens = name.normalize('NFKC').trim().split(/\s+/).filter(Boolean)
  if (tokens.length > 1 && /(店|점|本店|支店)$/u.test(tokens[tokens.length - 1])) tokens.pop()
  return nameKey(tokens.join(' '))
}

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function mixedKey<G extends GoogleView>(m: Mixed<G>): string {
  return m.google?.id ?? `hp:${m.hp?.id ?? ''}`
}

function mixedCuisine<G extends GoogleView>(m: Mixed<G>): string {
  if (m.hp) return classifyFood(m.hp).cuisine
  return classifyText(m.google?.name, m.google?.cuisineLabel, m.google?.gist?.text) || '음식점'
}

function mixedBrand<G extends GoogleView>(m: Mixed<G>): string {
  return brandKey(m.google?.name ?? m.hp?.name ?? '')
}

function mixedArea<G extends GoogleView>(m: Mixed<G>): string {
  return m.hp ? areaKo(m.hp) : (m.google?.area ?? '')
}

/**
 * Hot Pepper 단독 항목이 전부 목록 뒤로 밀리지 않게 Google 2개당 Hot Pepper 1개를 끼워 넣는다.
 * 평점이 없는 Hot Pepper 를 평점 있는 Google 과 같은 기준으로 속이지 않기 위해, 순서만 노출한다.
 */
function surfaceProviders<G extends GoogleView>(list: Mixed<G>[]): Mixed<G>[] {
  if (list.slice(0, 12).some(m => m.hp && !m.google)) return list
  const hp = list.filter(m => m.hp && !m.google)
  if (!hp.length) return list
  const rest = list.filter(m => !(m.hp && !m.google))
  const out: Mixed<G>[] = []
  let gi = 0, hi = 0
  while (gi < rest.length || hi < hp.length) {
    for (let k = 0; k < 2 && gi < rest.length; k++) out.push(rest[gi++])
    if (hi < hp.length) out.push(hp[hi++])
  }
  return out
}

/**
 * 추천순 결과를 음식 종류 버킷의 라운드로빈으로 재정렬한다.
 * - 같은 브랜드는 첫 바퀴에서 1곳, 같은 지역은 3곳까지만 앞쪽에 둔다(나머지는 뒤로 보존).
 * - 날짜가 같으면 순서가 같고, 날짜가 바뀌면 버킷 시작점만 결정적으로 바뀐다(새로고침 무작위 없음).
 * - `recent`에 있는 key 는 뒤로 미룬다.
 */
export function diversifyMixed<G extends GoogleView>(
  items: readonly Mixed<G>[],
  opts: { date?: string; recent?: readonly string[] } = {},
): Mixed<G>[] {
  const recent = new Set(opts.recent ?? [])
  const buckets = new Map<string, Mixed<G>[]>()
  for (const item of items) {
    const key = mixedCuisine(item)
    const bucket = buckets.get(key)
    if (bucket) bucket.push(item)
    else buckets.set(key, [item])
  }
  const seed = opts.date ?? ''
  const keys = [...buckets.keys()].sort((a, b) => hash(`${seed}:${a}`) - hash(`${seed}:${b}`) || a.localeCompare(b))
  const out: Mixed<G>[] = []
  const deferred: Mixed<G>[] = []
  const usedBrand = new Set<string>()
  const areaCount = new Map<string, number>()
  let remaining = items.length
  while (remaining > 0) {
    let moved = false
    for (const key of keys) {
      const bucket = buckets.get(key)!
      const item = bucket.shift()
      if (!item) continue
      remaining--; moved = true
      const brand = mixedBrand(item)
      const area = mixedArea(item)
      const crowded = (brand && usedBrand.has(brand)) || (area && (areaCount.get(area) ?? 0) >= 3)
      if (recent.has(mixedKey(item)) || crowded) { deferred.push(item); continue }
      out.push(item)
      if (brand) usedBrand.add(brand)
      if (area) areaCount.set(area, (areaCount.get(area) ?? 0) + 1)
    }
    if (!moved) break
  }
  return surfaceProviders([...out, ...deferred])
}

/**
 * PINLOG 추천 맛집(DB 발견 후보)을 매일 다른 순서로 보여준다.
 * 입력 순서(근거·최신성 랭킹)는 버킷 안에서 유지하고, 음식 종류 버킷의 시작점만 날짜로 회전한다.
 */
export function dailyDiverseOrder(
  spots: readonly Spot[],
  opts: { city: string; date: string; recent?: readonly string[] },
): Spot[] {
  const recent = new Set(opts.recent ?? [])
  const seen = new Set<string>()
  const buckets = new Map<string, Spot[]>()
  for (const spot of spots) {
    if (seen.has(spot.key)) continue
    seen.add(spot.key)
    const key = spot.tag || '기타'
    const bucket = buckets.get(key)
    if (bucket) bucket.push(spot)
    else buckets.set(key, [spot])
  }
  const keys = [...buckets.keys()].sort((a, b) =>
    hash(`${opts.city}:${opts.date}:${a}`) - hash(`${opts.city}:${opts.date}:${b}`) || a.localeCompare(b))
  const out: Spot[] = []
  const deferred: Spot[] = []
  const usedBrand = new Set<string>()
  const areaCount = new Map<string, number>()
  let remaining = seen.size
  while (remaining > 0) {
    let moved = false
    for (const key of keys) {
      const bucket = buckets.get(key)!
      const spot = bucket.shift()
      if (!spot) continue
      remaining--; moved = true
      const brand = brandKey(spot.ko || spot.ja)
      const area = spot.area
      const crowded = (brand && usedBrand.has(brand)) || (area && (areaCount.get(area) ?? 0) >= 3)
      if (recent.has(spot.key) || crowded) { deferred.push(spot); continue }
      out.push(spot)
      if (brand) usedBrand.add(brand)
      if (area) areaCount.set(area, (areaCount.get(area) ?? 0) + 1)
    }
    if (!moved) break
  }
  return [...out, ...deferred]
}
