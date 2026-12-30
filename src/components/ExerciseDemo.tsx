import { useEffect, useRef, useState } from 'react'
import type { DemoKey } from '../types'
import { TARGETS, targetLabels } from './figure/anatomy'
export default function ExerciseDemo({ demo, coach = false, playing = true, compact = false, kg, side }: { demo: DemoKey; coach?: boolean; playing?: boolean; compact?: boolean; kg?: number; side?: '左' | '右' }) {
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!coach || ready) return
    const timer = window.setTimeout(() => setFailed(true), 45000)
    return () => window.clearTimeout(timer)
  }, [coach, ready, attempt])
  const [localPlay, setLocalPlay] = useState(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const frame = useRef<HTMLIFrameElement>(null)
  const [speed, setSpeed] = useState(1)
  const [expanded, setExpanded] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const timeline = useRef<HTMLInputElement>(null)
  const fullButton = useRef<HTMLButtonElement>(null)

  // Move the existing panel into the top layer without remounting the WebGL iframe.
  useEffect(() => {
    const node = panel.current
    if (!expanded || !node) return
    const oldOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setExpanded(false) }
    window.addEventListener('keydown', escape)
    if (typeof node.showPopover === 'function') {
      node.setAttribute('popover', 'manual')
      node.showPopover()
    }
    fullButton.current?.focus({ preventScroll: true })
    return () => {
      if (node.hasAttribute('popover')) {
        node.hidePopover()
        node.removeAttribute('popover')
      }
      document.body.style.overflow = oldOverflow
      window.removeEventListener('keydown', escape)
    }
  }, [expanded])

  const seek = (position: number) => {
    setLocalPlay(false)
    frame.current?.contentWindow?.postMessage({ type: 'movement3d-seek', position }, window.location.origin)
  }
  const active = playing && localPlay
  const sync = () => frame.current?.contentWindow?.postMessage({ type: 'movement3d-control', playing: active, speed, kg, reportProgress: !compact }, window.location.origin)
  useEffect(() => { sync() }, [active, speed, demo, attempt, kg, compact])
  useEffect(() => {
    const receive = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return
      if (e.data?.type === 'movement3d-ready') { setReady(true); setFailed(false); sync() }
      if (e.data?.type === 'movement3d-progress' && active && timeline.current) {
        timeline.current.valueAsNumber = Math.round(e.data.position * 1000)
      }
      if (e.data?.type === 'movement3d-freeze' && !compact && Number.isFinite(e.data.position)) {
        setLocalPlay(false)
        if (timeline.current) timeline.current.valueAsNumber = Math.round(e.data.position * 1000)
      }
      if (e.data?.type === 'movement3d-exit') setExpanded(false)
      if (e.data?.type === 'movement3d-error') setFailed(true)
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [active, speed, demo, attempt, kg, compact])
  const muscles = targetLabels(TARGETS[demo])
  return <div ref={panel} style={expanded ? {
    position: 'fixed', inset: 0, margin: 0, width: '100%', height: '100dvh', maxHeight: 'none', maxWidth: 'none',
    display: 'flex', flexDirection: 'column', boxSizing: 'border-box', border: 0, background: '#eff4f4', zIndex: 99999,
    padding: 'max(6px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left))'
  } : undefined} className={`exercise-demo ${compact ? 'compact' : ''}`}>
    <div className="demo-mode"><span>動作示範</span><div>
      {!compact && <button onClick={() => setLocalPlay(!localPlay)} aria-pressed={localPlay}>{localPlay ? '暫停示範' : '播放示範'}</button>}
      {!compact && <button ref={fullButton} onClick={() => setExpanded(!expanded)} aria-pressed={expanded}>{expanded ? '退出全螢幕' : '全螢幕'}</button>}
    </div></div>
    {compact && <p className="demo-targets"><span>紅色主要：{muscles.p.join('、')}</span><span>橘色輔助：{muscles.s.join('、')}</span></p>}
    {failed ? <div className="demo-unavailable" role="status"><p>示範暫時無法載入。</p><p>請重新載入後再試一次。</p><button onClick={() => { setReady(false); setFailed(false); setAttempt(attempt + 1) }}>重新載入示範</button></div> :
      <iframe key={`${demo}-${attempt}`} ref={frame} src={`${import.meta.env.BASE_URL}movement3d/${coach ? 'coach/' : ''}index.html?exercise=${demo}&playing=false${side ? "&support=" + (side === "左" ? "Left" : "Right") : ""}`} onLoad={sync} title="標準與自由視角動作示範" style={expanded ? { flex: 1, minHeight: 0, height: 0 } : undefined} className="movement-frame" />}
    {!compact && !failed && <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '6px 4px 0', color: '#244e41' }}>
      <input ref={timeline} type="range" aria-label="動作進度，拖曳後暫停" min={0} max={1000}
        defaultValue={50} onInput={e => seek(e.currentTarget.valueAsNumber / 1000)}
        style={{ flex: 1, minWidth: 0, margin: 0, height: 42, accentColor: '#276653', touchAction: 'none' }} />
      <select aria-label="示範速度" value={speed} onChange={e => setSpeed(Number(e.target.value))}
        style={{ fontSize: 16, minHeight: 40, padding: '0 8px', background: '#fff', color: 'inherit', border: '1px solid #b9c7ba', borderRadius: 12 }}>
        {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map(rate => <option key={rate} value={rate}>{rate}×</option>)}
      </select>
    </div>}
  </div>
}
