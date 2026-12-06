#!/usr/bin/env node
/**
 * PINLOG map-architecture guard.
 *
 * [MAP ARCHITECTURE LOCK] 위반을 자동으로 찾는다.
 *  1. Google Maps 가 Editor/Vault 의 유일한 대화형 지도 Provider 인지
 *  2. 금지 Provider(MapLibre/OpenFreeMap/Leaflet/OSM 래스터)의 import·설정·의존성
 *  3. 주변 POI 자동 조회·벡터 POI 클릭 회귀
 *  4. Google 기본 POI 클릭(clickableIcons)과 지도 ID 설정
 *  5. 보호 파일(GoogleMap/MapView)의 승인 없는 변경 (SHA-256 지문)
 *  6. AGENTS.md·DESIGN.md 의 정책 원문 존재
 *
 * 보호 파일을 의도적으로 바꾸려면 사용자 승인 후 `npm run map:lock` 으로
 * 지문을 갱신한다. 이 명령은 개발자가 실행할 수 있으므로 완전한 보안 경계는
 * 아니며, 코드 리뷰와 사용자 승인이 최종 방어선이다.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const ROOT = process.cwd()
const MANIFEST = 'scripts/map-lock.json'
const PROTECTED = ['src/GoogleMap.tsx', 'src/MapView.tsx']
const errors = []
const checks = []

const read = relPath => readFileSync(join(ROOT, relPath), 'utf8')
const exists = relPath => existsSync(join(ROOT, relPath))
const fail = message => errors.push(message)
const pass = message => checks.push(message)
const hash = relPath => createHash('sha256').update(readFileSync(join(ROOT, relPath))).digest('hex')

function walk(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue
    const full = join(dir, name)
    const stat = statSync(full)
    if (stat.isDirectory()) out.push(...walk(full))
    else if (/\.(css|tsx?|mjs|js|json)$/.test(name)) out.push(full)
  }
  return out
}
const FALLBACK0 = 'src/FallbackMap.tsx'
const scanned0 = () => (existsSync(join(process.cwd(), 'src')) ? walk(join(process.cwd(), 'src')) : [])
const rel = file => relative(ROOT, file).split(sep).join('/')

// ── 1. Provider 고정 ────────────────────────────────────────────────────────
const editor = read('src/Editor.tsx')
const vault = read('src/Vault.tsx')
const google = read('src/GoogleMap.tsx')
const places = read('src/places.ts')
const mapView = read('src/MapView.tsx')

if (/import\s*\{\s*GoogleMap\s*\}\s*from\s*['"]\.\/GoogleMap['"]/.test(editor) &&
    /const\s+MapImpl\s*=\s*GoogleMap\b/.test(editor)) pass('Editor: GoogleMap 고정')
else fail('Editor 가 GoogleMap 을 유일한 MapImpl 로 사용하지 않는다')

if (/import\s*\{\s*GoogleMap\s*\}\s*from\s*['"]\.\/GoogleMap['"]/.test(vault) &&
    /<GoogleMap\b/.test(vault)) pass('Vault: GoogleMap 사용')
else fail('Vault 가 GoogleMap 을 사용하지 않는다')

if (/new\s+google\.maps\.Map\s*\(/.test(google)) pass('GoogleMap: Maps JavaScript API 초기화')
else fail('GoogleMap 에서 google.maps.Map 초기화를 찾지 못했다')

if (/dynamic\(\s*\(\)\s*=>\s*import\(['"]\.\/FallbackMap['"]\)/.test(google) && /status === 'error' && hasPoints/.test(google) &&
    !scanned0().some(f => rel(f) !== 'src/GoogleMap.tsx' && /FallbackMap/.test(readFileSync(f, 'utf8')) && rel(f) !== FALLBACK0 && rel(f) !== 'src/FallbackMap.css')) pass('대체 지도: GoogleMap 오류 분기에서만 동적 로드')
else fail('FallbackMap 은 GoogleMap 오류 분기에서 dynamic import 로만 써야 한다')

if (/clickableIcons\s*:\s*true/.test(google) && !/clickableIcons\s*:\s*false/.test(google)) pass('Google 기본 POI 클릭 허용')
else fail('Google 기본 POI 클릭(clickableIcons: true)이 꺼져 있다')

if (/maps\.googleapis\.com\/maps\/api\/js/.test(places) && /GOOGLE_MAP_ID/.test(places)) pass('Google SDK·지도 ID 설정')
else fail('Google Maps SDK 로더 또는 GOOGLE_MAP_ID 설정이 사라졌다')

if (/export\s+type\s+MapProps/.test(mapView) &&
    !/onVectorPoi|selectedPoiKey|PoiPin/.test(mapView)) pass('MapProps: 벡터/자동 POI 계약 없음')
else fail('MapView 에 벡터/자동 POI props 가 남아 있다')

// ── 2. 금지 Provider · 자동 POI 주입 ────────────────────────────────────────
const forbidden = [
  { re: /maplibre/i, label: 'MapLibre' },
  { re: /openfreemap/i, label: 'OpenFreeMap' },
  { re: /leaflet/i, label: 'Leaflet' },
  { re: /mapbox-gl/i, label: 'Mapbox GL' },
  { re: /tile\.openstreetmap\.org|tiles\.openstreetmap\.org/i, label: 'OSM 래스터 타일' },
  { re: /loadNearbyPois|loadPois\s*\(/, label: '주변 POI 자동 조회' },
  { re: /onVectorPoi|selectVectorPoi|lookupVectorPoi/, label: '벡터 POI 클릭 조회' },
  { re: /poiPins|selectedPoiKey/, label: '자동 POI 레이어' },
]
// 실제 실행 코드만 검사한다. E2E 의 장애 테스트는 금지 Provider 요청이 0건인지
// 문자열로 감시하므로 테스트 파일은 예외다.
// 예외(사용자 승인 2026-12-06): Google 실패 시 대체 지도 1개 파일만 Leaflet·OSM 타일을 쓸 수 있다.
const FALLBACK = 'src/FallbackMap.tsx'
const fallbackOnly = new Set(['Leaflet', 'OSM 래스터 타일'])
const scanned = (exists('src') ? walk(join(ROOT, 'src')) : [])
  .filter(file => rel(file) !== 'scripts/check-map.mjs')
for (const file of scanned) {
  const text = readFileSync(file, 'utf8')
  for (const rule of forbidden) {
    if ((rel(file) === FALLBACK || rel(file) === 'src/FallbackMap.css') && fallbackOnly.has(rule.label)) continue
    if (rule.re.test(text)) fail(`${rel(file)}: 금지된 ${rule.label} 흔적`)
  }
}

const pkg = JSON.parse(read('package.json'))
const deps = { ...pkg.dependencies, ...pkg.devDependencies }
for (const name of Object.keys(deps)) {
  if (/^(@types\/)?leaflet$/.test(name)) continue // FallbackMap 전용(위 예외)
  if (/maplibre|leaflet|mapbox-gl|openlayers/i.test(name)) fail(`금지된 지도 의존성: ${name}`)
}

const envExample = exists('.env.example') ? read('.env.example') : ''
if (/MAPLIBRE|OPENFREEMAP|LEAFLET|MAP_STYLE_URL|VECTOR_TILE/i.test(envExample)) {
  fail('.env.example 에 금지 Provider 환경변수가 남아 있다')
}

if (!errors.some(message => /금지된|자동 POI|벡터|의존성|환경변수/.test(message))) {
  pass(`금지 Provider·자동 POI 흔적 0 (${scanned.length}개 파일)`)
}

// ── 3. 보호 파일 지문 ───────────────────────────────────────────────────────
function readManifest() {
  if (!exists(MANIFEST)) return null
  try { return JSON.parse(read(MANIFEST)) } catch { return null }
}

if (process.argv.includes('--update')) {
  const manifest = {
    note: '지도 아키텍처 보호 파일 지문. 변경하려면 사용자 승인 후 npm run map:lock.',
    files: Object.fromEntries(PROTECTED.map(file => [file, hash(file)])),
  }
  writeFileSync(join(ROOT, MANIFEST), JSON.stringify(manifest, null, 2) + '\n')
  console.log(`map:lock updated (${PROTECTED.length} files)`)
  process.exit(0)
}

const manifest = readManifest()
if (!manifest) fail(`${MANIFEST} 가 없어 보호 파일 지문을 확인할 수 없다`)
else {
  for (const file of PROTECTED) {
    if (!exists(file)) { fail(`보호 파일 누락: ${file}`); continue }
    const expected = manifest.files?.[file]
    if (!expected) fail(`${MANIFEST} 에 ${file} 지문이 없다`)
    else if (expected !== hash(file)) {
      fail(`${file} 가 사용자 승인 없이 변경되었다. 변경 이유를 보고하고 승인 후 npm run map:lock`)
    }
  }
  if (!errors.some(message => message.includes('보호 파일') || message.includes('지문'))) {
    pass(`보호 파일 ${PROTECTED.length}개 지문 일치`)
  }
}

// ── 4. 문서 정책 ────────────────────────────────────────────────────────────
for (const doc of ['AGENTS.md', 'DESIGN.md']) {
  if (!exists(doc)) { fail(`${doc} 가 없다`); continue }
  const text = read(doc)
  if (!text.includes('[MAP ARCHITECTURE LOCK]')) fail(`${doc} 에 [MAP ARCHITECTURE LOCK] 이 없다`)
  else if (!/Google Maps JavaScript API/.test(text)) fail(`${doc} 의 MAP LOCK 에 Google Maps 고정 규칙이 없다`)
  else pass(`${doc}: MAP LOCK 원문`)
}

// ── 결과 ────────────────────────────────────────────────────────────────────
for (const message of checks) console.log(`  ✓ ${message}`)
for (const message of errors) console.error(`  ✗ ${message}`)
if (errors.length) {
  console.error(`\nmap:check 실패 — ${errors.length}개 위반`)
  process.exit(1)
}
console.log(`\nmap:check 통과 — ${checks.length}개 확인`)
