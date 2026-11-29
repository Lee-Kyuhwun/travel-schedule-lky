/**
 * @file image.ts — 사진 파일을 목록용 썸네일(data URL)로 줄이기
 *
 * 역할: 긴 변 640px JPEG(품질 0.72)로 압축해 `shopping_items.image` 에 저장할 문자열을 만든다.
 * 의존성: 브라우저 API(createImageBitmap, canvas). 서버에서는 실행되지 않는다(파일 선택 UI 에서만 호출).
 * 데이터 흐름: <input type=file> → toThumbnail(file) → data URL → Trip.shopping[].image → DB text 컬럼.
 * Java 대응: ImageIO + BufferedImage 리사이즈에 해당. 다만 여기서는 업로드 서버 없이 브라우저에서 끝낸다.
 * 학습 문법: async/await, try/finally, 구조 분해, 유니온 반환 타입, `'close' in src` 타입 좁히기.
 */

// 사진 파일 → 목록에 저장할 썸네일(data URL).
// 원본을 그대로 넣으면 저장·전송이 커지므로 긴 변 640px JPEG(품질 0.72)로 줄인다.

/** 이미지 긴 변의 최대 픽셀. 목록 썸네일과 크게 보기 모두 이 크기면 충분하다. */
import { DESIGN_PALETTE } from './designPalette'

const MAX_EDGE = 640

/** 파일을 디코딩한다. createImageBitmap 은 EXIF 회전을 반영해 세로 사진이 눕지 않는다. */
async function decode(file: File): Promise<ImageBitmap | HTMLImageElement> {
  // 최신 브라우저: 파일을 바로 비트맵으로 (imageOrientation 으로 회전 보정)
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch { /* 아래 폴백 */ }
  }
  // 폴백: object URL 로 <img> 로딩 (브라우저가 EXIF 를 반영해 그린다)
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally { URL.revokeObjectURL(url) }
}

/** 이미지 파일 → data:image/jpeg;base64,... (읽지 못하면 예외). */
export async function toThumbnail(file: File): Promise<string> {
  // 이미지가 아닌 파일은 canvas 로 그릴 수 없다
  if (!file.type.startsWith('image/')) throw new Error('이미지 파일만 올릴 수 있어요')
  const src = await decode(file)
  const w = src.width, h = src.height
  if (!w || !h) throw new Error('이미지를 읽지 못했어요')
  // 긴 변을 MAX_EDGE 에 맞추고, 작은 이미지는 확대하지 않는다
  const scale = Math.min(1, MAX_EDGE / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('이 브라우저에서는 사진을 줄일 수 없어요')
  // 투명 PNG 를 JPEG 로 바꿀 때 검게 변하지 않도록 흰 배경을 깐다
  ctx.fillStyle = DESIGN_PALETTE.bg
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height)
  // ImageBitmap 은 GPU 자원이라 명시적으로 해제한다
  if ('close' in src) src.close()
  return canvas.toDataURL('image/jpeg', 0.72)
}
