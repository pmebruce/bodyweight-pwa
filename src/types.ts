import type { Adjustment, Effort } from './lib/adapt'

export type Group = '上肢' | '核心' | '下肢' | '全身'
export type DemoKey =
  | 'widepush' | 'inclinepush' | 'declinepush' | 'pikepush' | 'kneepush' | 'bulgarian' | 'sumosquat' | 'singlebridge' | 'singlecalf' | 'chinup' | 'scappull' | 'invertedrow'
  | 'pushup' | 'squat' | 'lunge' | 'plank' | 'burpee' | 'climber' | 'bridge'
  | 'situp' | 'crunch' | 'jack' | 'superman' | 'sideplank' | 'dips' | 'highknees'
  | 'wallsit' | 'pullup' | 'diamond' | 'jumpsquat' | 'birddog' | 'bicycle'
  // 瘦身操 (aerobics)
  | 'march' | 'buttkick' | 'kickclap' | 'punch' | 'uppercut' | 'armcircle' | 'stepjack'
  | 'steptouch' | 'sideleg' | 'sidecrunch' | 'hula' | 'sidelunge' | 'skihop' | 'sidebend'
  // 啞鈴 (dumbbells)
  | 'dbgoblet' | 'dbrdl' | 'dbrow' | 'dbfloorpress' | 'dbpress' | 'dblateral' | 'dbcurl' | 'dbhammer' | 'dbtricep' | 'dbrevlunge' | 'dbrenegade' | 'dbfarmer' | 'dbcalf' | 'dbbridge'

export interface Exercise {
  id: string
  name: string
  en: string
  group: Group
  muscles: string[]
  difficulty: 1 | 2 | 3
  type: 'reps' | 'time'
  defaultReps?: number
  defaultSeconds?: number
  kcalPerMin: number
  steps: string[]
  tip: string
  demo: DemoKey
  /** 'aero' = 瘦身操 (low-impact cardio / aerobic dance moves) */
  cat?: 'aero' | 'db'
  /** no jumping, apartment-friendly (安靜) */
  quiet?: boolean
}

export interface PlanItem {
  adjustment?: Adjustment
  exerciseId: string
  sets: number
  reps?: number
  seconds?: number
  rest: number
}

export interface Plan {
  id: string
  name: string
  description: string
  builtIn?: boolean
  /** 'aero' = 瘦身操 plan (built-in follow-along routines) */
  kind?: 'aero' | 'db'
  hue: number
  items: PlanItem[]
  updatedAt?: number
}

export interface WorkoutLog {
  id: string
  planId: string
  planName: string
  startedAt: number
  finishedAt: number
  activeSeconds: number
  totalSeconds: number
  sets: number
  reps: number
  exercises: { exerciseId: string; sets: number; reps: number; seconds: number
    details?: { set: number; side?: '左' | '右'; actual: number; target: number; timed: boolean; effort?: Effort; adapted?: boolean }[]
  }[]
  kcal: number
  completed: boolean
}

export interface Settings {
  todayMinutes?: number
  todayDb?: boolean
  todayQuiet?: boolean
  todayBalance?: boolean
  nickname: string
  /** first-launch name prompt done (answered or skipped) */
  onboarded: boolean
  defaultRest: number
  prepSeconds: number
  weeklyGoal: number
  voice: boolean
  sound: boolean
  /** cue volume 0–1 (speech and beeps) */
  volume: number
  vibrate: boolean
  /** 3D/2D demo character */
  skin?: 'light' | 'medium' | 'tan' | 'deep'
  warrior?: boolean
  hair?: '' | 'A' | 'B' | 'C'
  body?: 'male' | 'female'
}

export interface AppData {
  version: 1
  customPlans: Plan[]
  history: WorkoutLog[]
  /** dumbbell weights used, newest first per exercise */
  weights?: Record<string, WeightEntry[]>
  settings: Settings
}

/** one logged dumbbell exercise: kg per set (per hand) and whether every target rep was completed */
export interface WeightEntry {
  /** Actual repetitions (or seconds for timed holds), aligned with kg. Absent on legacy entries. */
  setReps?: number[]
  at: number
  kg: number[]
  reps: number
  hold?: boolean
  done: boolean
}
