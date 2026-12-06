/**
 * @file cuisinePhotos.ts — 음식 종류별 대표 사진(사진 없는 PINLOG DB 장소용)
 *
 * 역할: 가게 사진이 없을 때 '무엇을 파는 곳인지' 보여 주는 예시 사진. 실제 가게 사진이 아니므로
 *       화면에 반드시 '대표 사진'이라고 밝히고, 저작자·라이선스를 함께 표시한다.
 * 출처: 각 음식 영문 Wikipedia 문서의 대표 이미지(Wikimedia Commons). 라이선스·저작자는 2026-12-06
 *       Commons API(extmetadata)로 확인했다. GFDL·비자유 이미지는 제외했다.
 * 이미지: Commons 표준 썸네일(330px)을 직접 불러온다(Wikimedia 핫링크 허용). 실패하면 아이콘으로 돌아간다.
 * Java 대응: 정적 Map<String, Photo> 상수.
 */
import type { Cuisine } from './logic'

export type CuisinePhoto = {
  /** 330px 썸네일 */
  url: string
  /** Commons 파일 설명(출처·라이선스 확인) */
  page: string
  credit: string
  license: string
  licenseUrl?: string
}

const P = (url: string, page: string, credit: string, license: string, licenseUrl?: string): CuisinePhoto => ({ url, page, credit, license, ...(licenseUrl ? { licenseUrl } : {}) })

const PHOTOS = {
  "Ramen": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c3/Shoyu_Ramen%EF%BC%88Tokyo_Ramen%EF%BC%89_-_01.jpg/330px-Shoyu_Ramen%EF%BC%88Tokyo_Ramen%EF%BC%89_-_01.jpg", "https://commons.wikimedia.org/wiki/File:Shoyu_Ramen%EF%BC%88Tokyo_Ramen%EF%BC%89_-_01.jpg", "Quercus acuta", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  "Tsukemen": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/5/56/Tsukemen_at_a_Tokyo_restaurant.jpg/330px-Tsukemen_at_a_Tokyo_restaurant.jpg", "https://commons.wikimedia.org/wiki/File:Tsukemen_at_a_Tokyo_restaurant.jpg", "City Foodsters", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0"),
  "Sushi": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/6/60/Sushi_platter.jpg/330px-Sushi_platter.jpg", "https://commons.wikimedia.org/wiki/File:Sushi_platter.jpg", "chidorian from Japan", "CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0"),
  "Kaiten-zushi": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/4/49/Sushi_conyeyor_chain_1.jpg/330px-Sushi_conyeyor_chain_1.jpg", "https://commons.wikimedia.org/wiki/File:Sushi_conyeyor_chain_1.jpg", "NipponBill", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0"),
  "Yakiniku": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/Yakiniku_002.jpg/330px-Yakiniku_002.jpg", "https://commons.wikimedia.org/wiki/File:Yakiniku_002.jpg", "Jonathan Lin", "CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0"),
  "Korean barbecue": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/6/63/Korean_BBQ_Seoul.jpg/330px-Korean_BBQ_Seoul.jpg", "https://commons.wikimedia.org/wiki/File:Korean_BBQ_Seoul.jpg", "kallerna", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  "Barbecue": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/0/00/Barbecued_meats.jpg/330px-Barbecued_meats.jpg", "https://commons.wikimedia.org/wiki/File:Barbecued_meats.jpg", "vxla from Chicago, US", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0"),
  "Japanese curry": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3b/Beef_curry_rice_003.jpg/330px-Beef_curry_rice_003.jpg", "https://commons.wikimedia.org/wiki/File:Beef_curry_rice_003.jpg", "Ocdp", "CC0", "http://creativecommons.org/publicdomain/zero/1.0/deed.en"),
  "Gyūdon": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/4/45/Gyuu-don_001.jpg/330px-Gyuu-don_001.jpg", "https://commons.wikimedia.org/wiki/File:Gyuu-don_001.jpg", "Ocdp", "CC0", "http://creativecommons.org/publicdomain/zero/1.0/deed.en"),
  "Okonomiyaki": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/5/59/Okonomiyaki_001.jpg/330px-Okonomiyaki_001.jpg", "https://commons.wikimedia.org/wiki/File:Okonomiyaki_001.jpg", "ume-y", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0"),
  "Takoyaki": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/b/be/Takoyaki_is_served%3B_November_2010.jpg/330px-Takoyaki_is_served%3B_November_2010.jpg", "https://commons.wikimedia.org/wiki/File:Takoyaki_is_served;_November_2010.jpg", "gaku.", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0"),
  "Udon": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/9/94/%E9%B6%8F%E5%A4%A9%E3%81%AE%E3%81%86%E3%81%A9%E3%82%93.jpg/330px-%E9%B6%8F%E5%A4%A9%E3%81%AE%E3%81%86%E3%81%A9%E3%82%93.jpg", "https://commons.wikimedia.org/wiki/File:%E9%B6%8F%E5%A4%A9%E3%81%AE%E3%81%86%E3%81%A9%E3%82%93.jpg", "加茂川の民", "CC0", "http://creativecommons.org/publicdomain/zero/1.0/deed.en"),
  "Soba": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/%E4%B8%80%E8%88%AC%E7%9A%84%E3%81%AA%E3%81%96%E3%82%8B%E8%95%8E%E9%BA%A6.jpg/330px-%E4%B8%80%E8%88%AC%E7%9A%84%E3%81%AA%E3%81%96%E3%82%8B%E8%95%8E%E9%BA%A6.jpg", "https://commons.wikimedia.org/wiki/File:%E4%B8%80%E8%88%AC%E7%9A%84%E3%81%AA%E3%81%96%E3%82%8B%E8%95%8E%E9%BA%A6.jpg", "加茂川の民2", "CC0", "http://creativecommons.org/publicdomain/zero/1.0/deed.en"),
  "Tonkatsu": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/9/93/%22Amai-Yuwaku%22_Special_Loin_Pork_Cutlet1.jpg/330px-%22Amai-Yuwaku%22_Special_Loin_Pork_Cutlet1.jpg", "https://commons.wikimedia.org/wiki/File:%22Amai-Yuwaku%22_Special_Loin_Pork_Cutlet1.jpg", "ＫｏＺ", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  "Yakitori": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4b/Cooking_yakitori.jpg/330px-Cooking_yakitori.jpg", "https://commons.wikimedia.org/wiki/File:Cooking_yakitori.jpg", "竹麦魚(Searobin)", "CC BY-SA 3.0", "http://creativecommons.org/licenses/by-sa/3.0/"),
  "Tempura": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2e/Tempura_01.jpg/330px-Tempura_01.jpg", "https://commons.wikimedia.org/wiki/File:Tempura_01.jpg", "Yaco*", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0"),
  "Izakaya": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b3/Izakaya_Exterior_Gotanda.jpg/330px-Izakaya_Exterior_Gotanda.jpg", "https://commons.wikimedia.org/wiki/File:Izakaya_Exterior_Gotanda.jpg", "Japanexperterna.se", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0"),
  "Chinese cuisine": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0d/Collage_Chinese_Cuisine_by_User-EME.png/330px-Collage_Chinese_Cuisine_by_User-EME.png", "https://commons.wikimedia.org/wiki/File:Collage_Chinese_Cuisine_by_User-EME.png", "El Mono Español", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  "Dim sum": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/8/81/Chinese_DimSum_%289023590541%29.jpg/330px-Chinese_DimSum_%289023590541%29.jpg", "https://commons.wikimedia.org/wiki/File:Chinese_DimSum_(9023590541).jpg", "LeonardKong", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0"),
  "Korean cuisine": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Han-jeongsik.jpg/330px-Han-jeongsik.jpg", "https://commons.wikimedia.org/wiki/File:Han-jeongsik.jpg", "TheDream 더 드림 더드림", "CC BY-SA 2.5", "https://creativecommons.org/licenses/by-sa/2.5"),
  "Pizza": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/Pizza-3007395.jpg/330px-Pizza-3007395.jpg", "https://commons.wikimedia.org/wiki/File:Pizza-3007395.jpg", "igorovsyannykov", "CC0", "http://creativecommons.org/publicdomain/zero/1.0/deed.en"),
  "Hamburger": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0b/RedDot_Burger.jpg/330px-RedDot_Burger.jpg", "https://commons.wikimedia.org/wiki/File:RedDot_Burger.jpg", "Hongreddotbrewhouse", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0"),
  "French cuisine": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6a/Jacques_Lameloise%2C_escab%C3%A8che_d%27%C3%A9crevisses_sur_gaspacho_d%27asperge_et_cresson.jpg/330px-Jacques_Lameloise%2C_escab%C3%A8che_d%27%C3%A9crevisses_sur_gaspacho_d%27asperge_et_cresson.jpg", "https://commons.wikimedia.org/wiki/File:Jacques_Lameloise,_escab%C3%A8che_d%27%C3%A9crevisses_sur_gaspacho_d%27asperge_et_cresson.jpg", "Jacques Lameloise - Editer par Arnaud 25", "CC BY-SA 3.0", "http://creativecommons.org/licenses/by-sa/3.0/"),
  "Indian cuisine": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ef/Tradtional_Thali.jpg/330px-Tradtional_Thali.jpg", "https://commons.wikimedia.org/wiki/File:Tradtional_Thali.jpg", "VinPrasad", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  "Pho": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/5/52/Bowl_of_Meatball_pho.jpg/330px-Bowl_of_Meatball_pho.jpg", "https://commons.wikimedia.org/wiki/File:Bowl_of_Meatball_pho.jpg", "SerraKnightz", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"),
  "Pad thai": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/3/39/Phat_Thai_kung_Chang_Khien_street_stall.jpg/330px-Phat_Thai_kung_Chang_Khien_street_stall.jpg", "https://commons.wikimedia.org/wiki/File:Phat_Thai_kung_Chang_Khien_street_stall.jpg", "Takeaway", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0"),
  "Steak": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Steak_with_shitaki_mushrooms.jpg/330px-Steak_with_shitaki_mushrooms.jpg", "https://commons.wikimedia.org/wiki/File:Steak_with_shitaki_mushrooms.jpg", "Jon Sullivan", "Public domain", undefined),
  "Coffee": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e4/Latte_and_dark_coffee.jpg/330px-Latte_and_dark_coffee.jpg", "https://commons.wikimedia.org/wiki/File:Latte_and_dark_coffee.jpg", "Bex Walton", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0"),
  "Cake": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/0/04/Pound_layer_cake.jpg/330px-Pound_layer_cake.jpg", "https://commons.wikimedia.org/wiki/File:Pound_layer_cake.jpg", "Scheinwerfermann", "Public domain", undefined),
  "Bread": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Korb_mit_Br%C3%B6tchen.JPG/330px-Korb_mit_Br%C3%B6tchen.JPG", "https://commons.wikimedia.org/wiki/File:Korb_mit_Br%C3%B6tchen.JPG", "3268zauber", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0"),
  "Seafood": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ae/Plateau_van_zeevruchten.jpg/330px-Plateau_van_zeevruchten.jpg", "https://commons.wikimedia.org/wiki/File:Plateau_van_zeevruchten.jpg", "Frits Hoogesteger at nl.wikibooks", "CC BY-SA 3.0", "http://creativecommons.org/licenses/by-sa/3.0/"),
  "Unagi": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5e/%E5%B0%8F%E5%B7%9D%E8%8F%8A%E9%B0%BB%E9%AD%9A%E9%A3%AF_%2849287165332%29.jpg/330px-%E5%B0%8F%E5%B7%9D%E8%8F%8A%E9%B0%BB%E9%AD%9A%E9%A3%AF_%2849287165332%29.jpg", "https://commons.wikimedia.org/wiki/File:%E5%B0%8F%E5%B7%9D%E8%8F%8A%E9%B0%BB%E9%AD%9A%E9%A3%AF_(49287165332).jpg", "Wei-Te Wong from Taipei City, Taiwan, Republic of China", "CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0"),
  "Mexican cuisine": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/2/22/Collage_Mexican_Cuisine_by_User-EME.png/330px-Collage_Mexican_Cuisine_by_User-EME.png", "https://commons.wikimedia.org/wiki/File:Collage_Mexican_Cuisine_by_User-EME.png", "El Mono Español", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  "Spanish cuisine": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d5/Gran_paella.jpg/330px-Gran_paella.jpg", "https://commons.wikimedia.org/wiki/File:Gran_paella.jpg", "Xemenendura", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0"),
  "Sukiyaki": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/3/32/Sukiyaki_01.jpg/330px-Sukiyaki_01.jpg", "https://commons.wikimedia.org/wiki/File:Sukiyaki_01.jpg", "ajari", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0"),
  "Shabu-shabu": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/1/12/Shabu-shabu-01.jpg/330px-Shabu-shabu-01.jpg", "https://commons.wikimedia.org/wiki/File:Shabu-shabu-01.jpg", "jimg944", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0"),
  "Hot pot": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/Hot_Pot.jpg/330px-Hot_Pot.jpg", "https://commons.wikimedia.org/wiki/File:Hot_Pot.jpg", "Praneeth Thalla", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  "Doughnut": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/Glazed-Donut.jpg/330px-Glazed-Donut.jpg", "https://commons.wikimedia.org/wiki/File:Glazed-Donut.jpg", "Evan-Amos", "Public domain", undefined),
  "Ice cream": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f3/Vanilla_Ice_Cream_Cone_at_Camp_Manitoulin.jpg/330px-Vanilla_Ice_Cream_Cone_at_Camp_Manitoulin.jpg", "https://commons.wikimedia.org/wiki/File:Vanilla_Ice_Cream_Cone_at_Camp_Manitoulin.jpg", "Steven Depolo", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0"),
  "Sandwich": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0b/Bacon%2C_lettuce%2C_tomato%2C_and_avocado.jpg/330px-Bacon%2C_lettuce%2C_tomato%2C_and_avocado.jpg", "https://commons.wikimedia.org/wiki/File:Bacon,_lettuce,_tomato,_and_avocado.jpg", "Jami430", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  "Tea": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d3/Longjing_tea_steeping_in_gaiwan.jpg/330px-Longjing_tea_steeping_in_gaiwan.jpg", "https://commons.wikimedia.org/wiki/File:Longjing_tea_steeping_in_gaiwan.jpg", "Difference engine", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
  "Beer": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e0/Jeju_beer_09_%28cropped%29.jpg/330px-Jeju_beer_09_%28cropped%29.jpg", "https://commons.wikimedia.org/wiki/File:Jeju_beer_09_(cropped).jpg", "KOREA.NET - Official page of the Republic of Korea", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0"),
  "Bagel": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/8/85/Bagel_with_sesame_3.jpg/330px-Bagel_with_sesame_3.jpg", "https://commons.wikimedia.org/wiki/File:Bagel_with_sesame_3.jpg", "Shisma", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0"),
  "Soup": P("https://thumb.wikimedia.org/wikipedia/commons/thumb/f/ff/Asparagus_soup_%28spargelsuppe%29.jpg/330px-Asparagus_soup_%28spargelsuppe%29.jpg", "https://commons.wikimedia.org/wiki/File:Asparagus_soup_(spargelsuppe).jpg", "Petar Milošević", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"),
} as const satisfies Record<string, CuisinePhoto>

type Dish = keyof typeof PHOTOS

const BY_LABEL: Readonly<Record<string, Dish>> = {
  라멘: "Ramen",
  "돈코츠 라멘": "Ramen",
  "중식 국수": "Ramen",
  국수: "Ramen",
  츠케멘: "Tsukemen",
  스시: "Sushi",
  회전초밥: "Kaiten-zushi",
  야키니쿠: "Yakiniku",
  "한국식 고기구이": "Korean barbecue",
  바비큐: "Barbecue",
  "일본 카레": "Japanese curry",
  카레: "Japanese curry",
  규동: "Gyūdon",
  오코노미야키: "Okonomiyaki",
  타코야키: "Takoyaki",
  우동: "Udon",
  소바: "Soba",
  돈카츠: "Tonkatsu",
  규카츠: "Tonkatsu",
  가츠동: "Tonkatsu",
  야키토리: "Yakitori",
  텐푸라: "Tempura",
  텐동: "Tempura",
  이자카야: "Izakaya",
  중식: "Chinese cuisine",
  딤섬: "Dim sum",
  한식: "Korean cuisine",
  피자: "Pizza",
  버거: "Hamburger",
  이탈리안: "Pizza",
  프렌치: "French cuisine",
  "인도 음식": "Indian cuisine",
  "베트남 음식": "Pho",
  "태국 음식": "Pad thai",
  스테이크: "Steak",
  커피: "Coffee",
  케이크: "Cake",
  디저트: "Cake",
  빵: "Bread",
  페이스트리: "Bread",
  해산물: "Seafood",
  장어: "Unagi",
  멕시칸: "Mexican cuisine",
  "스페인 음식": "Spanish cuisine",
  스키야키: "Sukiyaki",
  샤부샤부: "Shabu-shabu",
  냄비요리: "Hot pot",
  도넛: "Doughnut",
  아이스크림: "Ice cream",
  샌드위치: "Sandwich",
  찻집: "Tea",
  펍: "Beer",
  브루펍: "Beer",
  비어가든: "Beer",
  스포츠바: "Beer",
  베이글: "Bagel",
  수프: "Soup",
}

const BY_CUISINE: Readonly<Partial<Record<Cuisine, Dish>>> = {
  ramen: "Ramen",
  sushi: "Sushi",
  burger: "Hamburger",
  pizza: "Pizza",
  fish: "Seafood",
  bbq: "Yakiniku",
  dessert: "Cake",
  coffee: "Coffee",
  beer: "Beer",
  bread: "Bread",
}

/** 음식 종류 라벨('야키토리·이자카야'면 앞부터) → 아이콘 분류 순으로 대표 사진을 찾는다. 없으면 undefined. */
export function cuisinePhotoOf(p: { cuisineLabel?: string; cuisine?: Cuisine }): CuisinePhoto | undefined {
  const dish = p.cuisineLabel?.split('·').map(label => BY_LABEL[label.trim()]).find(Boolean) ?? (p.cuisine ? BY_CUISINE[p.cuisine] : undefined)
  return dish ? PHOTOS[dish] : undefined
}

/** 화면 표기용 짧은 출처: '저작자 · 라이선스'. */
export const cuisinePhotoCredit = (photo: CuisinePhoto) => `${photo.credit} · ${photo.license}`

