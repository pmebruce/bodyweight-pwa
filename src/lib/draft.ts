import type { Effort } from './adapt'
import type { Plan } from '../types'
import { EX_MAP } from '../data/exercises'

export interface Result {
  effort?: Effort
  adapted?: boolean
  exerciseId: string
  seconds: number
  reps: number
  side?: '左' | '右'
  set: number
  workNo: number
  target: number
  timed: boolean
  weight?: { kg: number; actual: number; target: number }
}
export interface Draft {
  effort?: Effort
  plan: Plan
  swaps?: Record<string,string>
  prep: number
  index: number
  started: number
  elapsed: number
  stepElapsed: number
  left: number
  results: [number, Result][]
  kg: Record<string, number>
  actual: number | null
}
const key = 'bwfit:draft:v1'
export function readDraft(): Draft | null {
  try {
    const d: Draft = JSON.parse(localStorage.getItem(key) || 'null')
    if (!d?.plan.items.length || !d.plan.items.every(i => EX_MAP[i.exerciseId]) ||
        !Array.isArray(d.results) || !Number.isInteger(d.index) || d.index < 0) return null
    return d
  } catch { return null }
}
export function writeDraft(d: Draft | null) {
  try {
    if (d) localStorage.setItem(key, JSON.stringify(d))
    else localStorage.removeItem(key)
    return true
  } catch { return false }
}
