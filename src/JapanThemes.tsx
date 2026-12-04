/**
 * @file JapanThemes.tsx — 여행 홈의 일본 음식·쇼핑 테마 가이드
 *
 * 역할: 음식 종류별 해설과 기존 추천 장소, 지역별 쇼핑 상권과 공식 매장 링크를 한 화면에서 보여준다.
 *       장소 카드는 기존 상세 모달로 열려 저장·일정 추가·지도 보기를 그대로 쓴다.
 * 데이터: `themeGuide.ts`의 정적 데이터와 TripHome이 이미 읽은 `SPOTS`·`discovery_places` 항목만 쓴다.
 *       이 화면 자체는 외부 API를 호출하지 않는다. 검색 버튼을 눌렀을 때만 기존 Google·Hot Pepper 검색을 쓴다.
 * 의존성: `themeGuide.ts`, `curation.ts`(Spot), `logic.ts`(Trip), `ui` 공통 컴포넌트, `TripDiscovery`의 사진.
 */

import { useEffect, useMemo, useState } from 'react'
import type { City } from './cities'
import type { Spot } from './curation'
import type { Trip } from './logic'
import {
  FOOD_GROUPS, FOOD_THEMES, SHOPPING_AREAS, SHOPPING_CATEGORIES, THEME_CHECKED_AT,
  foodSpotsFor, shoppingAreaOf, shoppingCategoryOf, shoppingSpotsFor,
  type FoodGroupId, type FoodTheme, type ShoppingArea, type ShoppingCategory,
} from './themeGuide'
import { Button, FilterChip } from './ui'
import { freshnessSuffix } from './freshness'
import { SpotPhoto } from './TripDiscovery'
import { BroadcastFoodGuide } from './BroadcastFoodGuide'

type Props = {
  trip: Trip
  city: City
  /** 정적 추천 + 이미 읽어 둔 discovery_places 항목. 새 API 호출은 없다. */
  spots: Spot[]
  saved: (spot: Spot) => boolean
  onOpen: (spot: Spot) => void
  onSave: (spot: Spot) => void
  /** 기존 Google·Hot Pepper 검색을 실행한다. 이 가이드는 직접 호출하지 않는다. */
  onSearch: (term: string, label: string, kind: 'food' | 'shopping') => void
  onOpenShopping: () => void
  onOpenConvini: () => void
}

const badgeOf = (spot: Spot) =>
  spot.award ? '미쉐린·타베로그' : spot.evidence ? 'DB 근거' : 'PINLOG 추천'

function PlaceRow({ spot, saved, onOpen, onSave }: {
  spot: Spot; saved: boolean; onOpen: () => void; onSave: () => void
}) {
  return (
    <li className="jt-place">
      <button type="button" className="jt-place-main" onClick={onOpen} aria-label={`${spot.ko} 상세 보기`}>
        <SpotPhoto spot={spot} className="jt-photo" plain />
        <span className="jt-place-body">
          <span className="jt-place-meta">{badgeOf(spot)} · {spot.tag} · {spot.area}</span>
          <b>{spot.ko}</b>
          <small lang="ja">{spot.ja}</small>
          {spot.evidence?.price && <small className="jt-price">{spot.evidence.price}</small>}
        </span>
      </button>
      <button type="button" className={'jt-save' + (saved ? ' on' : '')} aria-pressed={saved}
        aria-label={`${spot.ko} ${saved ? '저장됨 · 저장 해제' : '저장'}`} onClick={onSave}>
        {saved ? '저장됨' : '저장'}
      </button>
    </li>
  )
}

function ThemePlaceList({ spots, saved, onOpen, onSave }: {
  spots: Spot[]; saved: (spot: Spot) => boolean; onOpen: (spot: Spot) => void; onSave: (spot: Spot) => void
}) {
  if (!spots.length) return <p className="jt-empty">연결된 추천 장소가 아직 없어요. 아래 검색으로 주변 가게를 찾아보세요.</p>
  return (
    <ul className="jt-places">
      {spots.map(spot => (
        <PlaceRow key={spot.key} spot={spot} saved={saved(spot)} onOpen={() => onOpen(spot)} onSave={() => onSave(spot)} />
      ))}
    </ul>
  )
}

function SourceLine({ sources }: { sources: { label: string; url: string }[] }) {
  return (
    <p className="jt-source">
      출처 확인일 {THEME_CHECKED_AT}{freshnessSuffix({ kind: 'generalGuide', checkedAt: THEME_CHECKED_AT, sourceUrl: sources[0]?.url ?? null })} ·{' '}
      {sources.map((source, index) => (
        <span key={source.url}>{index > 0 && ' · '}<a href={source.url} target="_blank" rel="noreferrer">{source.label} ↗</a></span>
      ))}
    </p>
  )
}

function FoodArticle({ theme, spots, saved, onOpen, onSave, onSearch }: {
  theme: FoodTheme
  spots: Spot[]
  saved: (spot: Spot) => boolean
  onOpen: (spot: Spot) => void
  onSave: (spot: Spot) => void
  onSearch: Props['onSearch']
}) {
  const places = useMemo(() => foodSpotsFor(theme, spots, 4), [theme, spots])
  return (
    <article className="jt-article" aria-labelledby={'jt-food-' + theme.id}>
      <p className="jt-kicker">{theme.kicker}</p>
      <div className="jt-title-row">
        <div>
          <h3 id={'jt-food-' + theme.id}>{theme.ko}</h3>
          <p className="jt-ja" lang="ja">{theme.ja}</p>
        </div>
        <Button onClick={() => onSearch(theme.searchText, theme.ko, 'food')}>이 음식으로 찾기</Button>
      </div>
      <p className="jt-lead">{theme.summary}</p>
      <dl className="jt-facts">
        <div><dt>무엇인가요</dt><dd>{theme.what}</dd></div>
        <div>
          <dt>세부 종류</dt>
          <dd><ul className="jt-subtypes">{theme.subtypes.map(item => (
            <li key={item.ko}><b>{item.ko}</b> <span lang="ja">{item.ja}</span> — {item.note}</li>
          ))}</ul></dd>
        </div>
        <div>
          <dt>주문 방법</dt>
          <dd><ol className="jt-order">{theme.order.map(step => <li key={step}>{step}</li>)}</ol></dd>
        </div>
        <div>
          <dt>가격</dt>
          <dd>
            {theme.price
              ? <><b>{theme.price.text}</b><span className="jt-note">{theme.price.note} <a href={theme.price.source.url} target="_blank" rel="noreferrer">{theme.price.source.label} ↗</a></span></>
              : <span className="jt-note">공개 가격 미확인 — 공식 출처에서 일반 가격대를 확인하지 못했어요. 매장 메뉴에서 확인하세요.</span>}
          </dd>
        </div>
      </dl>
      <div className="jt-places-head">
        <h4>PINLOG 추천 장소</h4>
        <small>기존 추천·선정·SNS 근거에서 같은 가게는 한 번만 표시해요.</small>
      </div>
      <ThemePlaceList spots={places} saved={saved} onOpen={onOpen} onSave={onSave} />
      <SourceLine sources={theme.sources} />
    </article>
  )
}

function AreaArticle({ area, spots, saved, onOpen, onSave, onCategory, onOpenShopping }: {
  area: ShoppingArea
  spots: Spot[]
  saved: (spot: Spot) => boolean
  onOpen: (spot: Spot) => void
  onSave: (spot: Spot) => void
  onCategory: (id: string) => void
  onOpenShopping: () => void
}) {
  const places = shoppingSpotsFor(area, spots)
  return (
    <article className="jt-article" aria-labelledby={'jt-area-' + area.id}>
      <p className="jt-kicker">{area.city === 'osaka' ? 'OSAKA' : area.city === 'kyoto' ? 'KYOTO' : 'NARA'} · {area.ja}</p>
      <div className="jt-title-row">
        <div><h3 id={'jt-area-' + area.id}>{area.ko}</h3><p className="jt-ja">{area.station}</p></div>
        <Button onClick={() => onOpenShopping()}>사올 것 보기</Button>
      </div>
      <p className="jt-lead">{area.intro}</p>
      <div className="jt-tags">
        {area.categories.map(id => {
          const category = shoppingCategoryOf(id)
          return category ? <button key={id} type="button" className="jt-tag" onClick={() => onCategory(id)}>{category.ko}</button> : null
        })}
      </div>
      <h4>대표 매장·시설</h4>
      <ul className="jt-brands">
        {area.brands.map(brand => (
          <li key={brand.name}>
            <a href={brand.url} target="_blank" rel="noreferrer"><b>{brand.name}</b> ↗</a>
            <span>{brand.note}</span>
          </li>
        ))}
      </ul>
      <div className="jt-places-head">
        <h4>지도·저장·일정에 연결할 장소</h4>
        <small>장소를 열면 기존 상세에서 저장·일정 추가·지도 보기를 할 수 있어요.</small>
      </div>
      <ThemePlaceList spots={places} saved={saved} onOpen={onOpen} onSave={onSave} />
      <SourceLine sources={area.sources} />
    </article>
  )
}

function CategoryArticle({ category, onArea }: { category: ShoppingCategory; onArea: (id: string) => void }) {
  return (
    <article className="jt-article" aria-labelledby={'jt-category-' + category.id}>
      <p className="jt-kicker">{category.ja}</p>
      <h3 id={'jt-category-' + category.id}>{category.ko}</h3>
      <p className="jt-lead">{category.intro}</p>
      <dl className="jt-facts">
        <div><dt>살 만한 것</dt><dd><ul className="jt-subtypes">{category.lookFor.map(item => <li key={item}>{item}</li>)}</ul></dd></div>
        <div><dt>확인할 점</dt><dd className="jt-note">{category.watch}</dd></div>
      </dl>
      {category.areaIds.length > 0 && (
        <div className="jt-tags">
          {category.areaIds.map(id => {
            const area = shoppingAreaOf(id)
            return area ? <button key={id} type="button" className="jt-tag" onClick={() => onArea(id)}>{area.ko} 상권</button> : null
          })}
        </div>
      )}
      {category.links.length > 0 && (
        <p className="jt-source">
          {category.links.map((link, index) => (
            <span key={link.url}>{index > 0 && ' · '}<a href={link.url} target="_blank" rel="noreferrer">{link.label} ↗</a></span>
          ))}
        </p>
      )}
      {category.id === 'convini' && <p className="jt-note">편의점 도감에서 상품을 고르면 기존 사올 것 리스트에 상품명·가격·사진·원본 링크가 자동으로 들어갑니다.</p>}
    </article>
  )
}

export function JapanThemes({ trip, city, spots, saved, onOpen, onSave, onSearch, onOpenShopping, onOpenConvini }: Props) {
  const [tab, setTab] = useState<'food' | 'broadcast' | 'shopping'>('food')
  const [group, setGroup] = useState<FoodGroupId>('all')
  const [foodId, setFoodId] = useState('okonomiyaki')
  const [shopView, setShopView] = useState<'areas' | 'categories'>('areas')
  const [areaId, setAreaId] = useState(() => city.id === 'kyoto' ? 'kyoto' : city.id === 'nara' ? 'nara' : 'namba')
  const [categoryId, setCategoryId] = useState('fashion')

  // 도시를 바꾸면 그 도시의 상권을 먼저 보여준다.
  useEffect(() => {
    setAreaId(city.id === 'kyoto' ? 'kyoto' : city.id === 'nara' ? 'nara' : 'namba')
  }, [city.id])

  const foods = group === 'all' ? FOOD_THEMES : FOOD_THEMES.filter(theme => theme.group === group)
  const food = FOOD_THEMES.find(theme => theme.id === foodId) ?? foods[0] ?? FOOD_THEMES[0]
  const area = shoppingAreaOf(areaId) ?? SHOPPING_AREAS[0]
  const category = shoppingCategoryOf(categoryId as ShoppingCategory['id']) ?? SHOPPING_CATEGORIES[0]

  const pickGroup = (id: FoodGroupId) => {
    setGroup(id)
    const next = id === 'all' ? FOOD_THEMES : FOOD_THEMES.filter(theme => theme.group === id)
    if (next.length && !next.some(theme => theme.id === foodId)) setFoodId(next[0].id)
  }
  const pickArea = (id: string) => { setAreaId(id); setShopView('areas') }
  const pickCategory = (id: string) => { setCategoryId(id); setShopView('categories') }

  return (
    <section className="jt-guide" aria-labelledby="jt-title">
      <header className="jt-head">
        <div>
          <p className="jt-kicker">EAT · WATCH · SHOP · 오사카 교토 나라</p>
          <h2 id="jt-title">무엇을 먹고, 어디서 봤고, 무엇을 살까</h2>
          <p>음식은 무엇인지·어떻게 주문하는지부터, 방송·유튜브에서 실제 방문한 맛집, 쇼핑은 어느 상권에서 무엇을 보는지까지. 공식 출처로 확인한 내용과 PINLOG의 기존 추천 장소를 함께 모았어요.</p>
        </div>
        <div className="jt-head-actions">
          <Button onClick={onOpenShopping}>사올 것 {trip.shopping.length}</Button>
          <Button onClick={onOpenConvini}>편의점 도감</Button>
        </div>
      </header>

      <div className="jt-tabs" role="group" aria-label="테마 가이드 종류">
        <button type="button" aria-pressed={tab === 'food'} className={tab === 'food' ? 'on' : ''} onClick={() => setTab('food')}>음식 가이드</button>
        <button type="button" aria-pressed={tab === 'broadcast'} className={tab === 'broadcast' ? 'on' : ''} onClick={() => setTab('broadcast')}>방송 맛집</button>
        <button type="button" aria-pressed={tab === 'shopping'} className={tab === 'shopping' ? 'on' : ''} onClick={() => setTab('shopping')}>쇼핑 가이드</button>
      </div>

      {tab === 'food' ? (
        <div className="jt-panel">
          <div className="jt-chips" role="group" aria-label="음식 묶음">
            {FOOD_GROUPS.map(item => <FilterChip key={item.id} active={group === item.id} onClick={() => pickGroup(item.id)}>{item.label}</FilterChip>)}
          </div>
          <p className="jt-hint">{FOOD_GROUPS.find(item => item.id === group)?.note}</p>
          <div className="jt-index" role="group" aria-label="음식 종류">
            {foods.map(theme => (
              <button key={theme.id} type="button" aria-pressed={theme.id === food.id} className={theme.id === food.id ? 'on' : ''} onClick={() => setFoodId(theme.id)}>
                <b>{theme.ko}</b><small lang="ja">{theme.ja}</small>
              </button>
            ))}
          </div>
          <FoodArticle theme={food} spots={spots} saved={saved} onOpen={onOpen} onSave={onSave} onSearch={onSearch} />
        </div>
      ) : tab === 'broadcast' ? (
        <BroadcastFoodGuide city={city} saved={saved} onOpen={onOpen} onSave={onSave} />
      ) : (
        <div className="jt-panel">
          <div className="jt-tabs jt-subtabs" role="group" aria-label="쇼핑 보기">
            <button type="button" aria-pressed={shopView === 'areas'} className={shopView === 'areas' ? 'on' : ''} onClick={() => setShopView('areas')}>지역 상권</button>
            <button type="button" aria-pressed={shopView === 'categories'} className={shopView === 'categories' ? 'on' : ''} onClick={() => setShopView('categories')}>상품군</button>
          </div>
          <div className="jt-chips" role="group" aria-label={shopView === 'areas' ? '쇼핑 상권' : '쇼핑 상품군'}>
            {shopView === 'areas'
              ? SHOPPING_AREAS.map(item => <FilterChip key={item.id} active={area.id === item.id} onClick={() => pickArea(item.id)}>{item.ko}</FilterChip>)
              : SHOPPING_CATEGORIES.map(item => <FilterChip key={item.id} active={category.id === item.id} onClick={() => pickCategory(item.id)}>{item.ko}</FilterChip>)}
          </div>
          {shopView === 'areas'
            ? <AreaArticle area={area} spots={spots} saved={saved} onOpen={onOpen} onSave={onSave} onCategory={pickCategory} onOpenShopping={onOpenShopping} />
            : <CategoryArticle category={category} onArea={pickArea} />}
          <div className="jt-callout">
            <b>가격·재고는 확인하지 않았어요</b>
            <p>매장별 재고, 현재 판매 여부, 면세 가능 여부는 공식 페이지에서도 실시간으로 확인되지 않습니다. 이 가이드는 공식 매장·상권 링크와 확인된 시설 정보만 보여주며, 구매 가능하다고 표시하지 않습니다.</p>
            <div className="jt-head-actions">
              <Button onClick={onOpenShopping}>사올 것 리스트</Button>
              <Button onClick={onOpenConvini}>편의점 상품 33개</Button>
              <Button onClick={() => onSearch(area.ko + ' 쇼핑', area.ko + ' 쇼핑', 'shopping')}>이 상권 주변 찾기</Button>
            </div>
          </div>
        </div>
      )}

      <details className="jt-method">
        <summary>이 가이드의 기준과 출처</summary>
        <p>음식 설명은 오사카 관광국·교토시 공식 여행 가이드·나라시 관광협회의 공개 페이지를, 확인되지 않은 일반 상식은 일본 위키백과를 보조로 썼습니다. 가격은 공식 페이지에 적힌 예시만 표시하고, 나머지는 ‘공개 가격 미확인’으로 남겼습니다.</p>
        <p>방송 맛집은 방송사·채널의 공식 회차 페이지나 원본 영상에서 상호·방문 장면이 확인된 곳만 넣고, 블로그에 이름만 언급된 곳·폐업·이전 매장은 제외했습니다. 방송 로고·영상 캡처·출연자 사진은 사용하지 않습니다.</p>
        <p>장소는 PINLOG의 정적 추천과 이미 수집한 discovery_places·미쉐린·타베로그·SNS 근거를 다시 씁니다. 같은 key나 같은 이름의 가게는 한 번만 보여주며, 인기 순위를 만들지 않습니다. 쇼핑 상품의 재고·가격·구매 가능 여부는 확인하지 않았습니다.</p>
      </details>
    </section>
  )
}
