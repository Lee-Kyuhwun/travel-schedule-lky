/**
 * MapLibre GL JS worker 를 public/maplibre 로 복사한다.
 *
 * Next/Turbopack 은 `maplibre-gl/dist/maplibre-gl-worker.mjs` 를 URL 로 해석할 때
 * 같은 폴더의 `maplibre-gl-shared.mjs` 를 함께 제공하지 못할 수 있다. worker 를
 * 정적 파일로 두고 `setWorkerUrl()` 로 지정하면 번들러·배포 환경이 달라도 같다.
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const from = join(root, 'node_modules', 'maplibre-gl', 'dist', 'maplibre-gl-worker.mjs')
const out = join(root, 'public', 'maplibre')

if (!existsSync(from)) {
  console.error('maplibre worker not found. Run npm install first.')
  process.exit(1)
}
mkdirSync(out, { recursive: true })
copyFileSync(from, join(out, 'maplibre-gl-worker.mjs'))
console.log('maplibre worker -> public/maplibre/maplibre-gl-worker.mjs')
