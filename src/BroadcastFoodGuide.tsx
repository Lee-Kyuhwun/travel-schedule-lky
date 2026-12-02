/**
 * @file BroadcastFoodGuide.tsx — 여행 홈 '방송에서 만난 맛집' 탭
 *
 * 역할: 프로그램별로 검증된 방송·유튜브 맛집을 고르고, 기존 DiscoveryCard 로
 *       상세·저장·일정 추가·지도 보기 경로를 그대로 연결한다.
 * 원칙: 카드에는 방송 출연과 원본 링크를 먼저 보여주고, 인기 순위·조회수·광고 여부를 만들지 않는다.
 *       방송 로고·영상 캡처·출연자 사진은 사용하지 않는다.
 * 데이터: `broadcastGuide.ts`의 정적 검증 데이터. 외부 API 호출은 없다.
 */

import { useEffect, useState } from 'react'
import type { City } from './cities'
import type { Spot } from './curation'
import { BROADCAST_CHECKED_AT, BROADCAST_COUNTS, BROADCAST_PROGRAMS, broadcastSpotsOf } from './broadcastGuide'
import { DiscoveryCard, DiscoveryShelf } from './TripDiscovery'
import { FilterChip } from './ui'

type Props = {
  city: City
  saved: (spot: Spot) => boolean
  onOpen: (spot: Spot) => void
  onSave: (spot: Spot) => void
}

const programOf = (spot: Spot & { broadcast: { programId: string } }) =>
  BROADCAST_PROGRAMS.find(program => program.id === spot.broadcast.programId)

export function BroadcastFoodGuide({ city, saved, onOpen, onSave }: Props) {
  const [programId, setProgramId] = useState<'all' | string>('all')
  const citySpots = broadcastSpotsOf(city.id)
  const available = BROADCAST_PROGRAMS.filter(program => citySpots.some(spot => spot.broadcast.programId === program.id))
  const availableIds = available.map(program => program.id).join('|')
  const active = available.find(program => program.id === programId)
  const list = [...(active ? citySpots.filter(spot => spot.broadcast.programId === active.id) : citySpots)]
    .sort((a, b) => b.broadcast.airedAt.localeCompare(a.broadcast.airedAt))

  // 도시를 바꾸면 그 도시에 없는 프로그램 필터를 남기지 않는다.
  useEffect(() => {
    if (programId !== 'all' && !availableIds.split('|').includes(programId)) setProgramId('all')
  }, [city.id, programId, availableIds])

  if (!citySpots.length) return null

  const cityMeals = citySpots.filter(spot => spot.broadcast.visit === 'meal').length
  const meals = list.filter(spot => spot.broadcast.visit === 'meal').length
  const sourceCount = citySpots.filter(spot => spot.source.url !== spot.broadcast.sourceUrl).length
  return (
    <div className="jt-panel bf-panel">
      <header className="jt-head bf-head">
        <div>
          <p className="jt-kicker">WATCH · EAT · 실제 방문</p>
          <h3>방송에서 만난 맛집</h3>
          <p>
            TV와 유튜브에서 실제로 가게에 들어가 먹은 장면이 확인된 {city.name} 음식점만 모았어요.
            프로그램을 고르면 회차·방송일·원본 링크를 함께 볼 수 있습니다.
          </p>
        </div>
        <div className="bf-summary" aria-label="검증 현황">
          <b>{citySpots.length}곳</b>
          <span>방송 원문 확인</span>
          <span>직접 시식 {cityMeals}곳</span>
          {sourceCount > 0 && <span>가게·주소 교차 확인 {sourceCount}곳</span>}
        </div>
      </header>

      <div className="jt-chips" role="group" aria-label="방송 프로그램별 맛집">
        <FilterChip active={programId === 'all'} onClick={() => setProgramId('all')}>전체 {citySpots.length}</FilterChip>
        {available.map(program => (
          <FilterChip key={program.id} active={programId === program.id} onClick={() => setProgramId(program.id)}>
            {program.label} {broadcastCountOfProgram(city.id, program.id)}
          </FilterChip>
        ))}
      </div>

      <p className="jt-hint">
        {active ? active.note : '방송사·채널 원문에서 상호와 방문 장면을 확인한 순서예요.'} 방송 출연은 인기·품질 순위가 아니며,
        광고·협찬 표기가 확인되지 않은 항목은 ‘미확인’으로 남겼습니다.
      </p>

      <DiscoveryShelf
        key={city.id + '-' + (active?.id ?? 'all')}
        id="broadcast-list"
        title={active ? active.full : '방송·유튜브에서 확인된 맛집'}
        criteria={`방송 원문 확인 ${list.length}곳 · 직접 시식 ${meals}곳 · 가격은 방송 페이지 기준`}
        basis="근거 확인"
        layout="grid"
        preview={6}
        wide
      >
        {list.map(spot => (
          <DiscoveryCard
            key={spot.key}
            spot={spot}
            reason={spot.evidence?.reason ?? `${programOf(spot)?.label ?? '방송'} · ${spot.broadcast.airedAt}`}
            variant="grid"
            saved={saved}
            onOpen={() => onOpen(spot)}
            onSave={() => onSave(spot)}
          />
        ))}
      </DiscoveryShelf>

      <details className="jt-method">
        <summary>이 콘텐츠의 검증 기준과 한계</summary>
        <p>
          방송사·채널의 공식 회차 페이지 또는 원본 영상에서 상호와 실제 방문(또는 식사) 장면이 확인된 곳만 넣었습니다.
          블로그·커뮤니티에 이름만 언급된 곳은 제외했고, 폐업·이전이 확인된 곳도 넣지 않았습니다.
          좌표는 일본 국토지리원(GSI) 주소 검색의 지번·블록 좌표이며, 카드에 정확도를 표시합니다.
        </p>
        <p>
          가격은 방송 페이지에 적힌 방송 당시 금액이고 현재 가격은 확인하지 않았습니다. 광고·협찬 여부는 공식 페이지에
          표기가 없어 전부 ‘미확인’입니다. 조회수·평점·인기 순위로 방송 출연을 환산하지 않습니다.
          로고·영상 캡처·출연자 사진은 이용 권한을 확인하지 않아 사용하지 않습니다.
        </p>
        <p>
          《배틀트립》·《짠내투어》·《원나잇 푸드트립》은 방송사 공개 페이지가 가게 이름을 확정해 주지 않아
          이번 데이터에 넣지 않았습니다. 《스트리트 푸드 파이터》는 도쿄·후쿠오카 편만 있고 오사카·교토·나라 편은 없습니다.
        </p>
        <p>
          확인일 {BROADCAST_CHECKED_AT} · 화면 전체 {BROADCAST_COUNTS.total}곳 · 프로그램별{' '}
          {BROADCAST_PROGRAMS.map(program => `${program.label} ${BROADCAST_COUNTS.byProgram[program.id] ?? 0}`).join(' · ')}
        </p>
      </details>
    </div>
  )
}

function broadcastCountOfProgram(city: string, programId: string) {
  return broadcastSpotsOf(city).filter(spot => spot.broadcast.programId === programId).length
}
