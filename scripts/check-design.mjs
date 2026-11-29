#!/usr/bin/env node
/**
 * PINLOG design-system guard.
 *
 * 검사 항목
 *  1. design-tokens.css 의 필수 토큰과 Canvas 팔레트 미러 일치
 *  2. 텍스트/컨트롤 명도 대비 (WCAG AA)
 *  3. 토큰 밖 raw hex/rgb/hsl 색상
 *  4. 공통 컴포넌트 중복 정의와 화면의 공통 UI 사용
 *  5. DESIGN.md·AGENTS.md 강제 규칙/출처
 *  6. 반응형 브레이크포인트와 새 레이어의 legacy alias 사용
 *
 * 새 라이브러리를 추가하지 않고 Node 표준 모듈만 쓴다.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const ROOT = process.cwd()
const errors = []
const warnings = []
const checks = []

function fail(message) { errors.push(message) }
function pass(message) { checks.push(message) }
function warn(message) { warnings.push(message) }

function walk(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue
    const full = join(dir, name)
    const stat = statSync(full)
    if (stat.isDirectory()) out.push(...walk(full))
    else if (/\.(css|tsx?|mjs|json)$/.test(name)) out.push(full)
  }
  return out
}

function rel(file) { return relative(ROOT, file).split(sep).join('/') }
function read(relPath) { return readFileSync(join(ROOT, relPath), 'utf8') }
function lineOf(text, index) { return text.slice(0, index).split('\n').length }

// ── 1. tokens ────────────────────────────────────────────────────────────────
const tokenFile = 'src/design-tokens.css'
const tokensText = read(tokenFile)
const tokens = new Map()
for (const match of tokensText.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) tokens.set(match[1], match[2].trim())

const required = [
  'color-brand', 'color-action', 'color-action-ink', 'color-action-soft', 'color-sky', 'color-teal',
  'color-bg', 'color-surface', 'color-heading', 'color-body', 'color-muted', 'color-border', 'color-border-control',
  'color-danger', 'color-success', 'color-warning',
  'type-caption', 'type-meta', 'type-body', 'type-card-title', 'type-heading', 'type-section', 'type-title', 'type-hero',
  'space-1', 'space-4', 'space-8', 'space-16', 'radius-xs', 'radius-sm', 'radius-md', 'radius-lg', 'radius-pill',
  'control-md', 'control-xl', 'layout-max', 'layout-gutter', 'layout-rail', 'shadow-rest', 'shadow-floating',
]
for (const key of required) if (!tokens.has(key)) fail(`token 누락: --${key}`)
if (required.every(key => tokens.has(key))) pass(`필수 토큰 ${required.length}개`)

const paletteText = read('src/designPalette.ts')
const palette = new Map()
for (const match of paletteText.matchAll(/^\s*(\w+):\s*'([^']+)'/gm)) palette.set(match[1], match[2])
const palettePairs = {
  bg: 'color-bg', heading: 'color-heading', body: 'color-body', muted: 'color-muted', border: 'color-border',
  brand: 'color-brand', action: 'color-action', actionInk: 'color-action-ink', actionSoft: 'color-action-soft',
}
for (const [paletteKey, tokenKey] of Object.entries(palettePairs)) {
  const p = palette.get(paletteKey)
  const t = tokens.get(tokenKey)
  if (!p || !t || p.toLowerCase() !== t.toLowerCase()) fail(`Canvas 팔레트 불일치: ${paletteKey}=${p ?? '없음'} ↔ --${tokenKey}=${t ?? '없음'}`)
}
if (Object.entries(palettePairs).every(([p, t]) => palette.get(p)?.toLowerCase() === tokens.get(t)?.toLowerCase())) {
  pass('Canvas 팔레트 ↔ CSS 토큰 일치')
}

// ── 2. contrast ──────────────────────────────────────────────────────────────
function rgb(hex) {
  const h = hex.replace('#', '')
  if (!/^[0-9a-f]{3,8}$/i.test(h)) return null
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h.slice(0, 6)
  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16))
}
function luminance(hex) {
  const c = rgb(hex)
  if (!c) return null
  const [r, g, b] = c.map(v => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function ratio(fg, bg) {
  const a = luminance(fg)
  const b = luminance(bg)
  if (a == null || b == null) return null
  const [hi, lo] = a > b ? [a, b] : [b, a]
  return (hi + 0.05) / (lo + 0.05)
}
const white = tokens.get('color-bg')
const contrastPairs = [
  ['본문', 'color-body', 4.5], ['제목', 'color-heading', 4.5], ['muted', 'color-muted', 4.5],
  ['파란 글자', 'color-action-ink', 4.5],
  ['danger', 'color-danger', 4.5], ['success', 'color-success', 4.5], ['warning', 'color-warning', 4.5],
  ['컨트롤 테두리', 'color-border-control', 3],
]
let contrastOk = 0
for (const [label, token, min] of contrastPairs) {
  const value = tokens.get(token)
  if (!value || !value.startsWith('#')) { warn(`대비 계산 생략: ${label} (${token}=${value})`); continue }
  const valueRatio = ratio(value, white)
  if (valueRatio == null) { warn(`대비 계산 불가: ${label}`); continue }
  if (valueRatio < min) fail(`명도 대비 미달: ${label} ${value} = ${valueRatio.toFixed(2)}:1 (< ${min}:1)`)
  else contrastOk++
}
const brandRatio = ratio(tokens.get('color-brand'), white)
if (brandRatio != null) warn(`brand ${tokens.get('color-brand')} = ${brandRatio.toFixed(2)}:1 — 큰 면적/그래픽 전용, 작은 글자 금지`)
// action 배경 위 흰 글자
const actionRatio = ratio(tokens.get('color-on-primary'), tokens.get('color-action'))
if (actionRatio != null && actionRatio < 4.5) fail(`primary 버튼 대비 미달: ${actionRatio.toFixed(2)}:1`)
else if (actionRatio != null) contrastOk++
pass(`명도 대비 ${contrastOk}쌍 통과 (brand/soft는 면적 전용)`)

// ── 3. raw colors ────────────────────────────────────────────────────────────
const colorAllow = new Set([
  tokenFile, 'src/designPalette.ts', 'src/logic.ts',
  'src/MapView.tsx', 'src/GoogleMap.tsx', 'src/exportImage.ts', 'src/image.ts', 'src/app/layout.tsx',
])
const rawPattern = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g
const dayColors = new Set((paletteText.match(/#[0-9a-fA-F]{6}/g) ?? []).map(c => c.toLowerCase()))
let rawCount = 0
for (const file of walk(join(ROOT, 'src'))) {
  const path = rel(file)
  if (colorAllow.has(path)) continue
  const text = readFileSync(file, 'utf8')
  for (const match of text.matchAll(rawPattern)) {
    rawCount++
    fail(`토큰 밖 색상: ${path}:${lineOf(text, match.index)} ${match[0]}`)
  }
}
// 예외 파일도 허용된 값만 사용한다.
for (const path of ['src/logic.ts', 'src/designPalette.ts']) {
  const text = read(path)
  for (const match of text.matchAll(/#[0-9a-fA-F]{6}\b/g)) {
    if (!dayColors.has(match[0].toLowerCase()) && !new Set([...tokens.values()].map(v => v.toLowerCase())).has(match[0].toLowerCase())) {
      fail(`예외 파일의 미등록 색상: ${path}:${lineOf(text, match.index)} ${match[0]}`)
    }
  }
}
if (!rawCount) pass('토큰 밖 raw 색상 0건')

// ── 4. component reuse ───────────────────────────────────────────────────────
const screens = [
  'src/App.tsx', 'src/TripHome.tsx', 'src/Editor.tsx', 'src/Explore.tsx', 'src/Vault.tsx',
  'src/SnsTrend.tsx', 'src/TripDiscovery.tsx', 'src/Sheet.tsx',
]
for (const path of screens) {
  if (!read(path).includes("from './ui'")) fail(`공통 UI 미사용: ${path} (src/ui)` )
}
pass('주요 화면 공통 UI import 확인')

const tsxFiles = walk(join(ROOT, 'src')).filter(f => f.endsWith('.tsx'))
for (const file of tsxFiles) {
  const path = rel(file)
  const text = readFileSync(file, 'utf8')
  if (path !== 'src/ui/index.tsx' && /className=\{?["'`]bnav/.test(text)) {
    fail(`BottomNavigation 중복 마크업: ${path}`)
  }
  if (path !== 'src/ui/index.tsx' && /function\s+(BottomNavigation|BottomNav|BaseButton|FilterChip|SearchInput)\s*\(/.test(text)) {
    fail(`공통 컴포넌트 중복 정의: ${path}`)
  }
  if (path !== 'src/ui/index.tsx' && /function\s+Modal\s*\(/.test(text)) {
    fail(`Modal 중복 정의: ${path} (src/ui의 Modal 사용)` )
  }
}
if (!errors.some(e => /중복/.test(e))) pass('공통 컴포넌트 중복 정의 0건')

// ── 5. docs / governance ─────────────────────────────────────────────────────
const designDoc = read('DESIGN.md')
const requiredSections = ['## 1. 실제 트리플', '## 2. 확정된 디자인 토큰', '## 3. 공통 컴포넌트', '## 4. 화면별', '## 5. 반응형', '## 6. 허용·금지', '## 7. 접근성', '## 8. 예외']
for (const section of requiredSections) if (!designDoc.includes(section)) fail(`DESIGN.md 섹션 누락: ${section}`)
for (const url of ['medium.com', 'triple.guide', 'oh-my-design.kr', 'yanoljagroup.com']) {
  if (!designDoc.includes(url)) fail(`DESIGN.md 출처 누락: ${url}`)
}
const agents = read('AGENTS.md')
for (const phrase of ['DESIGN.md', '사용자 승인 없이', '완료 처리하지 않는다', '공통 컴포넌트를 우선 사용']) {
  if (!agents.includes(phrase)) fail(`AGENTS.md 강제 규칙 문구 누락: ${phrase}`)
}
pass('DESIGN.md·AGENTS.md 거버넌스 확인')

// ── 6. responsive / layering ─────────────────────────────────────────────────
const uiSystem = read('src/ui-system.css')
for (const bp of ['min-width: 600px', 'min-width: 840px', 'min-width: 1024px', 'min-width: 1440px', 'min-width: 1920px', 'max-width: 359px']) {
  if (!uiSystem.includes(bp)) fail(`반응형 브레이크포인트 누락: ${bp}`)
}
if ((uiSystem.match(/^\.bnav\s*\{/gm) ?? []).length !== 1) fail('ui-system.css의 .bnav 기본 정의는 1개여야 합니다')
for (const path of ['src/ui-system.css', 'src/ui/index.tsx']) {
  const text = read(path)
  for (const match of text.matchAll(/var\(--(accent|s-\d|fs-|r-|line|inset|surface-2|text)\b/g)) {
    fail(`새 UI 레이어의 legacy alias: ${path}:${lineOf(text, match.index)} --${match[1]}`)
  }
}
pass('반응형 브레이크포인트·레이어 확인')

// ── result ───────────────────────────────────────────────────────────────────
console.log('\nPINLOG design check')
for (const message of checks) console.log(`  ✓ ${message}`)
for (const message of warnings) console.log(`  ! ${message}`)
for (const message of errors) console.error(`  ✗ ${message}`)
console.log(`\n${errors.length ? 'FAIL' : 'PASS'} — ${checks.length} passed, ${warnings.length} warnings, ${errors.length} errors`)
if (errors.length) process.exit(1)
