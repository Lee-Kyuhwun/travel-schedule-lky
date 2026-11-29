/**
 * @file InstagramEmbed.tsx — 여행 홈의 ‘Instagram 게시물’ 팝업
 *
 * 구조: 사람이 고른 게시물이 DB 근거로 있을 때만 섹션이 보인다(/api/v1/discovery 의 instagram).
 *       버튼 → Modal → 게시물을 고르면 /api/v1/instagram-embed 가 준 공식 임베드 조각을 그린다.
 * 원칙: 검색·해시태그 결과가 아니라 ‘고른 게시물’이다. 내용은 저장하지 않고 표시만 한다.
 *       임베드가 실패하면 Instagram 원본 링크만 보여 준다(링크 밖으로 내보내는 것이 아니라 대체 수단).
 */
import { useEffect, useRef, useState } from 'react'
import type { InstagramPost } from './instagram'
import { Button, Modal } from './ui'

const EMBED_SCRIPT = 'https://www.instagram.com/embed.js'

declare global {
  interface Window { instgrm?: { Embeds: { process: () => void } } }
}

function loadEmbedScript(): Promise<void> {
  if (window.instgrm) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const exists = document.querySelector<HTMLScriptElement>(`script[src="${EMBED_SCRIPT}"]`)
    const script = exists ?? Object.assign(document.createElement('script'), { src: EMBED_SCRIPT, async: true })
    script.addEventListener('load', () => resolve(), { once: true })
    script.addEventListener('error', () => reject(new Error('embed.js')), { once: true })
    if (!exists) document.body.appendChild(script)
  })
}

function PostEmbed({ post }: { post: InstagramPost }) {
  const box = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [html, setHtml] = useState('')

  useEffect(() => {
    const ctrl = new AbortController()
    setState('loading')
    fetch(`/api/v1/instagram-embed?url=${encodeURIComponent(post.url)}`, { signal: ctrl.signal })
      .then(res => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data: { html?: string }) => { if (typeof data.html !== 'string') throw new Error('html'); setHtml(data.html) })
      .catch(() => { if (!ctrl.signal.aborted) setState('error') })
    return () => ctrl.abort()
  }, [post.url])

  useEffect(() => {
    if (!html || !box.current) return
    box.current.innerHTML = html
    let alive = true
    loadEmbedScript()
      .then(() => { if (alive) { window.instgrm?.Embeds.process(); setState('ready') } })
      .catch(() => { if (alive) setState('error') })
    return () => { alive = false }
  }, [html])

  return (
    <div className="ig-post">
      <p className="ig-note"><strong>{post.placeName}</strong> · {post.note}</p>
      {state === 'loading' && <p className="empty" role="status">게시물을 불러오는 중…</p>}
      {state === 'error' && <p className="empty">임베드를 불러오지 못했어요. 아래 링크로 열어 보세요.</p>}
      <div ref={box} className="ig-embed" hidden={state === 'error'} />
      <a href={post.url} target="_blank" rel="noopener noreferrer">Instagram에서 열기</a>
    </div>
  )
}

export function InstagramSection({ cityName, posts }: { cityName: string; posts: InstagramPost[] }) {
  const [open, setOpen] = useState(false)
  if (!posts.length) return null
  return (
    <section className="discover-section">
      <h2>직접 고른 {cityName} Instagram 게시물</h2>
      <p>인기 순위가 아니라 직접 고른 공개 게시물이에요. 내용은 저장하지 않고 Instagram 공식 임베드로만 보여 줘요.</p>
      <Button onClick={() => setOpen(true)}>게시물 {posts.length}개 보기</Button>
      {open && (
        <Modal label={`${cityName} Instagram 게시물`} onClose={() => setOpen(false)}>
          {posts.map(post => <PostEmbed key={post.url} post={post} />)}
          <Button variant="ghost" onClick={() => setOpen(false)}>닫기</Button>
        </Modal>
      )}
    </section>
  )
}
