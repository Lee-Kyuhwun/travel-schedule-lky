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
// brand 는 로고·커버 일러스트·1px 테두리 전용(텍스트 금지)이라 WCAG 비텍스트 3:1 기준으로 검사한다.
const brandRatio = ratio(tokens.get('color-brand'), white)
if (brandRatio != null && brandRatio < 3) fail(`brand 그래픽 대비 미달: ${brandRatio.toFixed(2)}:1 (< 3:1)`)
else if (brandRatio != null) pass(`brand ${tokens.get('color-brand')} = ${brandRatio.toFixed(2)}:1 — 비텍스트 그래픽 3:1 통과 (텍스트 사용 금지)`)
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
  'src/SnsTrend.tsx', 'src/TripDiscovery.tsx', 'src/Sheet.tsx', 'src/ConviniScreen.tsx',
  'src/Usage.tsx', 'src/HotPepperTab.tsx', 'src/InstagramEmbed.tsx', 'src/app/login/page.tsx',
]
for (const path of screens) {
  if (!/from ['"](?:\.\.\/)*\.?\/?ui['"]/.test(read(path))) fail(`공통 UI 미사용: ${path} (src/ui)`)
}
pass(`주요 화면 ${screens.length}개 공통 UI import 확인`)

const tsxFiles = walk(join(ROOT, 'src')).filter(f => f.endsWith('.tsx'))
const sharedNames = ['Button', 'IconButton', 'Header', 'BottomNavigation', 'BottomNav', 'SectionTitle', 'PlaceCard', 'PlaceList', 'FilterChip', 'SearchInput', 'Modal', 'BottomSheet', 'EmptyState', 'ErrorState', 'Badge', 'Toast']
for (const file of tsxFiles) {
  const path = rel(file)
  const text = readFileSync(file, 'utf8')
  if (path !== 'src/ui/index.tsx' && /className=\{?["'`](?:bnav|ui-toast|ui-search|ui-place-list|ui-section-head|th-modal-body)/.test(text)) {
    fail(`공통 UI 마크업 중복: ${path}`)
  }
  for (const name of sharedNames) {
    if (path !== 'src/ui/index.tsx' && new RegExp(`function\\s+${name}\\s*\\(`).test(text)) {
      fail(`공통 컴포넌트 중복 정의: ${path} → ${name} (src/ui 사용)`)
    }
  }
}
if (!errors.some(e => /중복/.test(e))) pass('공통 컴포넌트 중복 정의·마크업 0건')

// JSX inline style로 토큰을 우회하는 경로. 동적 좌표/폭/높이만 허용한다.
// Editor의 DAY_COLORS는 데이터 시각화 예외지만, 해당 두 표현식 외의 스타일은 허용하지 않는다.
const inlineStyleForbidden = /\b(color|background|backgroundColor|boxShadow|borderRadius|fontSize|fontFamily|padding|margin|gap)\s*:/
for (const file of tsxFiles) {
  const path = rel(file)
  const text = readFileSync(file, 'utf8')
  for (const match of text.matchAll(/style=\{\{([\s\S]*?)\}\}/g)) {
    let body = match[1]
    if (path === 'src/Editor.tsx') {
      body = body
        .replace(/background\s*:\s*color\([^)]*\)/g, '')
        .replace(/['"]--c['"]\s*:\s*color\([^)]*\)/g, '')
    }
    if (inlineStyleForbidden.test(body)) {
      fail(`inline style 토큰 우회: ${path}:${lineOf(text, match.index)}`)
    }
  }
  // style={obj} 형태는 정적 검사로 토큰 사용을 보장할 수 없으므로 금지한다.
  if (/style=\{(?!\{)/.test(text)) fail(`동적 inline style 객체: ${path} (CSS 클래스·토큰 사용)`)
}
if (!errors.some(e => /inline style/.test(e))) pass('JSX inline style 디자인 우회 0건')

// SVG/CSS의 이름 있는 색상과 그라데이션·그림자 우회. 지도/사진 예외는 DESIGN.md에 기록한다.
for (const file of tsxFiles) {
  const path = rel(file)
  const text = readFileSync(file, 'utf8')
  for (const match of text.matchAll(/(?:fill|stroke|stopColor|color)=["']([a-zA-Z]+)["']/g)) {
    if (!['none', 'currentColor', 'transparent'].includes(match[1])) fail(`SVG 이름 색상: ${path}:${lineOf(text, match.index)} ${match[0]}`)
  }
}
for (const path of ['src/ui-system.css', 'src/ui/index.tsx']) {
  const text = read(path)
  for (const match of text.matchAll(/box-shadow\s*:\s*([^;]+);/g)) {
    const value = match[1].trim()
    const ok = value === 'none' || value.startsWith('var(--shadow-') || /^0 0 0 [23]px var\(--color-action-wash\)$/.test(value) || value === '0 0 0 6px var(--color-map-me-halo)'
    if (!ok) fail(`토큰 밖 그림자: ${path}:${lineOf(text, match.index)} ${value}`)
  }
  for (const match of text.matchAll(/(?:linear|radial|conic)-gradient\(/g)) {
    const line = text.split('\n')[lineOf(text, match.index) - 1] ?? ''
    if (!line.includes('photo-shade') && !line.includes('photo-caption')) {
      fail(`허용되지 않은 그라데이션: ${path}:${lineOf(text, match.index)}`)
    }
  }
}
pass('inline style·SVG 색상·그림자·그라데이션 우회 검사')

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
for (const bp of ['min-width: 600px', 'min-width: 840px', 'min-width: 1024px', 'min-width: 1440px', 'min-width: 1920px', 'max-width: 359px', 'horizontal-viewport-segments: 2']) {
  if (!uiSystem.includes(bp)) fail(`반응형 브레이크포인트 누락: ${bp}`)
}
const allowedWidthQueries = new Set(['359', '599', '600', '839', '840', '1023', '1024', '1439', '1440', '1919', '1920'])
for (const match of uiSystem.matchAll(/@media[^{]*\((?:min|max)-width:\s*(\d+)px\)/g)) {
  if (!allowedWidthQueries.has(match[1])) fail(`승인되지 않은 반응형 브레이크포인트: ${match[1]}px`)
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
