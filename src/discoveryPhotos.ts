/** 실제 도시와 장소 사진의 저작자·원본·라이선스를 파일과 함께 관리한다. */
export type DiscoveryPhoto = {
  src: string
  page: string
  credit: string
  license: string
  licenseUrl: string
  alt: string
  alterations: string
}

type License = 'by/2.0' | 'by/2.5' | 'by/3.0' | 'by/4.0' | 'by-sa/3.0' | 'by-sa/4.0' | 'cc0/1.0'

function photo(file: string, title: string, credit: string, license: License, alt: string): DiscoveryPhoto {
  const [terms, version] = license.split('/')
  return {
    src: `/discovery/${file}.webp`,
    page: `https://commons.wikimedia.org/wiki/File:${title}`,
    credit,
    license: terms === 'cc0' ? 'CC0 1.0' : `CC ${terms.toUpperCase()} ${version}`,
    licenseUrl: terms === 'cc0' ? 'https://creativecommons.org/publicdomain/zero/1.0/' : `https://creativecommons.org/licenses/${license}/`,
    alt,
    alterations: '크기 조정·WebP 변환',
  }
}

const photos = {
  'osaka': photo(
    'osaka-dotonbori',
    'Dontonbori_Street_at_Night_-_Osaka_(41441002704).jpg',
    'Ajay Suresh from New York, NY, USA', 'by/2.0',
    '네온 간판이 켜진 오사카 도톤보리의 밤거리',
  ),
  'kyoto': photo(
    'kyoto-higashiyama',
    'Yasakanoto_Hokanji-temple_Kyoto.jpg',
    'Tomomarusan', 'by/2.5',
    '교토 히가시야마 골목에서 본 야사카의 탑',
  ),
  'nara': photo(
    'nara-deer',
    '005_Autumn_in_Nara_Park,_Japan_-_Nara_deer_CC-BY_Creative_Commons_Attribution.jpg',
    'Marek Slusarczyk', 'by/3.0',
    '단풍이 물든 나라 공원의 사슴',
  ),
  'osaka:imai': photo(
    'osaka-imai-udon',
    '%E9%81%93%E9%A0%93%E5%A0%80%E4%BB%8A%E4%BA%95%E3%81%AE%E3%81%8D%E3%81%A4%E3%81%AD%E3%81%86%E3%81%A9%E3%82%93_(3739321692).jpg',
    'Kiyonobu Ito from Shizuoka, Japan', 'by/2.0',
    '도톤보리 이마이의 유부를 올린 기쓰네 우동',
  ),
  'osaka:kogaryu': photo(
    'osaka-kogaryu',
    'Takoyaki_and_tea_by_nozawana_in_Amerikamura,_Osaka.jpg',
    'nozawana from Amerikamura, Shinsaibashi, Osaka', 'by/2.0',
    '고가류 다코야키와 차',
  ),
  'kyoto:otagi': photo(
    'kyoto-otagi',
    'Otagi_nenbutsuji01s3200.jpg',
    '663highland', 'by/2.5',
    '오타기 넨부쓰지의 돌 나한상',
  ),
  'kyoto:francois': photo(
    'kyoto-francois',
    'Dome_of_Salon_de_th%C3%A9_Fran%C3%A7ois.JPG',
    'DLW79DGR', 'by-sa/3.0',
    '교토 프랑수아 살롱 드 테의 둥근 천장과 실내',
  ),
  'kyoto:daiichi-asahi': photo(
    'kyoto-daiichi-asahi',
    'Daiichiasahi-ramen.jpg',
    '小倉商事', 'by-sa/4.0',
    '다이이치아사히의 특제 라멘',
  ),
  'nara:gangoji': photo(
    'nara-gangoji',
    'Gango-ji_Gokurakubo.jpg',
    'Bernard Gagnon', 'by-sa/3.0',
    '나라 간고지의 기와지붕과 나무 기둥',
  ),
  'nara:nakatanidou': photo(
    'nara-nakatanidou',
    'Mochi_Herstellung.jpg',
    'Dimethylsulfoxid', 'by-sa/4.0',
    '나라 나카타니도에서 나무 절구에 쑥떡을 치는 모습',
  ),
  'osaka:castle': photo(
    'osaka-castle',
    'Osaka_Castle_02bs3200.jpg',
    '663highland', 'by/2.5',
    '오사카성 천수각과 성곽',
  ),
  'osaka:kuromon': photo(
    'osaka-kuromon',
    'Kuromon-ichiba_in_201408.JPG',
    'Mc681', 'by-sa/4.0',
    '구로몬 시장의 점포와 간판',
  ),
  'osaka:shinsaibashi': photo(
    'osaka-shinsaibashi',
    'Shinsaibashi_Osaka_Japan01-r.jpg',
    'Oilstreet', 'by/2.5',
    '신사이바시스지 상점가의 아케이드',
  ),
  'kyoto:inari': photo(
    'kyoto-inari',
    'Hushimi_Inari_Roumon.jpg',
    'Zeter114514', 'by-sa/4.0',
    '후시미 이나리 대사의 붉은 도리이',
  ),
  'kyoto:nishiki': photo(
    'kyoto-nishiki',
    'A166_Japan_Kyoto_Customer_in_the_Nishiki_Galery_Market_(4764437764).jpg',
    'DANIEL JULIE from Paris, France', 'by/2.0',
    '니시키 시장의 점포를 둘러보는 사람들',
  ),
  'nara:todaiji': photo(
    'nara-todaiji',
    'Todaiji18s3200.jpg',
    '663highland', 'by/2.5',
    '도다이지 대불전',
  ),
  'nara:kasuga': photo(
    'nara-kasuga',
    'Kasuga-taisha11bs3200.jpg',
    '663highland', 'by/2.5',
    '가스가타이샤의 등롱과 회랑',
  ),
  'dish:쿠시카츠': photo(
    'osaka-kushikatsu',
    'Kushikatsu_Daruma_(49252548502).jpg',
    'Dick Thomas Johnson from Tokyo, Japan', 'by/2.0',
    '오사카 쿠시카츠 다루마의 튀김 꼬치',
  ),
  'dish:말차 디저트': photo(
    'kyoto-matcha-parfait',
    'JP_日本_Japan_京都_Kyoto_宇治城_Uji-shi_Uji_Myouraku_shop_Nakamura_Tokichi_Honten_Tea_House_cafe_綠茶甜品_Matcha_cream_June_2026_N13P_14.jpg',
    'HAGAT hOMSZE', 'cc0/1.0',
    '교토 우지 나카무라 도키치 본점에서 찍은 말차 크림 디저트',
  ),
  'dish:감잎 초밥': photo(
    'nara-kakinoha',
    'Kakinoha_(persimmon_leaf)_sushi_in_Nara.jpg',
    'ZhengZhou', 'by-sa/4.0',
    '감잎으로 감싼 나라의 향토 초밥',
  ),
}

export const DISCOVERY_PHOTOS: Readonly<Partial<Record<string, DiscoveryPhoto>>> = {
  ...photos,
  'osaka:dotonbori': photos.osaka,
  'nara:park': photos.nara,
  'dish:다코야키': photos['osaka:kogaryu'],
}
