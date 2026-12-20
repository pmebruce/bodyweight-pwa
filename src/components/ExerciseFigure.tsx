import { useEffect, useState } from 'react'
import { useStore } from '../lib/store'
import type { DemoKey } from '../types'
interface Props { demo: DemoKey; size?: number | string; playing?: boolean; speed?: number; className?: string; phase?: number; highlight?: boolean }
type Cards = Record<string, string>
const cache = new Map<string, Cards>()
const pending = new Map<string, Promise<Cards>>()

function loadCards(key: string) {
  const current = pending.get(key)
  if (current) return current
  const request = fetch(`${import.meta.env.BASE_URL}movement3d/cards-${key}.json`)
    .then(async response => {
      if (!response.ok) throw new Error('Thumbnail load failed')
      const cards: Cards = await response.json()
      cache.set(key, cards)
      return cards
    })
    .finally(() => pending.delete(key))
  pending.set(key, request)
  return request
}

/** Stills rendered from the same full 3D human, keeping card lists lightweight. */
export default function ExerciseFigure({ demo, size = '100%', className = '', highlight = true }: Props) {
  const { settings } = useStore().data
  const key = settings.warrior === false ? ((settings.hair ?? 'C') || 'bald') : 'warrior'
  const [loaded, setLoaded] = useState(() => ({ key, cards: cache.get(key) }))
  useEffect(() => {
    if (cache.has(key)) return
    let active = true
    loadCards(key).then(cards => { if (active) setLoaded({ key, cards }) }).catch(() => {})
    return () => { active = false }
  }, [key])
  const src = (loaded.key === key && loaded.cards ? loaded.cards : cache.get(key))?.[demo]
  const cls = `fig figure-thumbnail ${className} ${highlight ? '' : 'muted-muscles'}`
  return src ? <img className={cls} src={src} width={216} height={220} style={{ width: size }} alt="" aria-hidden="true" loading="lazy" draggable={false} /> : <div className={cls} style={{ width: size, aspectRatio: '216 / 220' }} aria-hidden="true" />
}
