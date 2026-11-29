/**
 * @file designPalette.ts — Canvas/SVG처럼 CSS 변수를 읽을 수 없는 코드용 색상 미러
 *
 * design-tokens.css 가 단일 기준이다. 이 파일은 캔버스(일정 PNG)와 테마 메타데이터처럼
 * CSS 변수를 사용할 수 없는 곳에만 쓰며, 값은 design-tokens.css 와 같아야 한다.
 * scripts/check-design.mjs 가 두 파일의 값을 비교한다.
 */
export const DESIGN_PALETTE = {
  bg: '#ffffff',
  heading: '#1b1d1f',
  body: '#3a3e41',
  muted: '#686e75',
  border: '#e8eaec',
  brand: '#368fff',
  action: '#1f6fe5',
  actionInk: '#0b57c2',
  actionSoft: '#f1f7ff',
  // 일차 구분은 데이터 시각화 예외다. 파랑·틸·슬레이트 안에서만 고른다.
  dayColors: ['#1e40af', '#0369a1', '#0f766e', '#475569', '#1d4ed8', '#0e7490', '#334155'],
} as const
