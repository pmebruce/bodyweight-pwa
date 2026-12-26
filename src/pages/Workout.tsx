import EffortPicker from '../components/EffortPicker'
import { effortNames, type Effort } from '../lib/adapt'
import { allowed, buildToday, readToday } from '../lib/today'
import Progression from '../components/Progression'
import { targetFor } from '../lib/progression'
import { AnimatePresence, motion, useIsPresent } from 'framer-motion'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import confetti from 'canvas-confetti'
import { uid, useStore } from '../lib/store'
import { readDraft, writeDraft, type Result } from '../lib/draft'
import { toast } from '../components/ui'
import { resolvePlan, itemTarget, paired, switchSeconds } from '../lib/plan'
import { EX_MAP } from '../data/exercises'
import type { Exercise, Plan, WeightEntry, WorkoutLog } from '../types'
import ExerciseFigure from '../components/ExerciseFigure'
import ExerciseDemo from '../components/ExerciseDemo'
import Ring from '../components/Ring'
import CountUp from '../components/CountUp'
import Icon from '../components/Icon'
import { Sheet } from '../components/ui'
import { goBack, navigate } from '../lib/router'
import { beep, chime, speak, stopSpeaking, unlockMedia, vibrate, WakeLockKeeper } from '../lib/cues'
import { mmss } from '../lib/format'
import { planEstimate } from '../lib/stats'
import { fmtKg, suggestKg, normalizeKg } from '../lib/weights'

interface WorkStep {
  kind: 'work'
  ex: Exercise
  set: number
  sets: number
  reps?: number
  seconds?: number
  side?: '左' | '右'
  workNo: number
}
type Step = WorkStep | { kind: 'rest' | 'prep' | 'switch'; seconds: number; next: WorkStep }

function buildSteps(plan: Plan, prep: number, swaps: Record<string,string>): { steps: Step[]; totalWork: number } {
  const works: { w: WorkStep; rest: number }[] = []
  let workNo = 0
  plan.items.forEach((it) => {
    if (!EX_MAP[it.exerciseId]) return
    workNo++
    for (let s = 1; s <= it.sets; s++) {
      const ex = EX_MAP[swaps[workNo + '/' + s]] ?? EX_MAP[it.exerciseId]
      const target = targetFor(it, ex)
      const sides = paired(ex.id) ? ['左','右'] as const : [undefined]
      for (const side of sides) works.push({ w: { kind: 'work', side, ex, set: s, sets: it.sets, reps: target.seconds ? undefined : target.reps ?? 10, seconds: target.seconds, workNo }, rest: side === '左' ? switchSeconds : it.rest })
    }
  })
  const steps: Step[] = []
  if (works.length && prep > 0) steps.push({ kind: 'prep', seconds: prep, next: works[0].w })
  works.forEach((x, i) => {
    steps.push(x.w)
    if (i < works.length - 1 && x.rest > 0) steps.push({ kind: x.w.side === '左' ? 'switch' : 'rest', seconds: x.rest, next: works[i + 1].w })
  })
  return { steps, totalWork: workNo }
}

export default function Workout({ planId }: { planId: string }) {
  const { plans, data, saveWorkout } = useStore()
  const [kgSel, setKgSel] = useState<Record<string, number>>({})
  const kgFor = (id: string) => kgSel[id] ?? suggestKg(data.weights, id).kg
  const settings = data.settings
  const [saved] = useState(readDraft)
  const draft = saved?.plan.id === planId ? saved : null
  const [effort,setEffort] = useState<Effort>()
  const [revision,setRevision] = useState(0)
  const [actual, setActual] = useState<number | null>(null)
  const prep = draft?.prep ?? settings.prepSeconds
  const today = useMemo(() => readToday(planId)?.prefs, [planId])
  const plan = useMemo(() => draft?.plan ?? buildToday(planId, data.history, prep) ?? resolvePlan(planId, plans, settings), [planId, draft]) // eslint-disable-line react-hooks/exhaustive-deps
  const [swaps, setSwaps] = useState<Record<string,string>>(draft?.swaps ?? {})
  const [choosing, setChoosing] = useState(false)
  const { steps, totalWork } = useMemo(() => (plan ? buildSteps(plan, prep, swaps) : { steps: [], totalWork: 0 }), [plan, prep, swaps])

  const [phase, setPhase] = useState<'ready' | 'run' | 'done'>('ready')
  const [position, setPosition] = useState({ index: 0, visit: 0 })
  const idx = position.index
  const [dir, setDir] = useState(1)
  const [paused, setPaused] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [quitOpen, setQuitOpen] = useState(false)
  const [log, setLog] = useState<WorkoutLog | null>(null)
  const [wakeHeld, setWakeHeld] = useState(false)

  const activeStep = useRef<typeof position | null>(null)
  const endAt = useRef(0)
  const pausedLeft = useRef(0)
  const pauseStart = useRef(0)
  const pausedTotal = useRef(0)
  const stepStart = useRef(0)
  const startedAt = useRef(0)
  const lastSec = useRef(-1)
  const results = useRef<Map<number, Result>>(new Map())
  const wake = useRef(new WakeLockKeeper())
  const cfg = useRef(settings)
  cfg.current = today?.quiet ? {...settings, sound:false, voice:false, vibrate:false} : settings

  const say = (t: string) => cfg.current.voice && speak(t)
  const tone = (f: number, ms = 120) => cfg.current.sound && beep(f, ms)
  const buzz = (p: number | number[]) => cfg.current.vibrate && vibrate(p)

  // lock page scroll + cleanup
  useEffect(() => {
    document.body.classList.add('no-scroll')
    const w = wake.current
    return () => {
      document.body.classList.remove('no-scroll')
      stopSpeaking()
      w.stop()
    }
  }, [])

  const enterStep = useCallback(
    (i: number, d = 1, sequence = steps) => {
      const s = sequence[i]
      if (!s) return
      const t = Date.now()
      const next = { index: i, visit: (activeStep.current?.visit ?? 0) + 1 }
      activeStep.current = next
      setEffort(undefined)
      setActual(s.kind === 'work' && s.ex.cat !== 'db' ? s.reps ?? null : null)
      setDir(d)
      setPosition(next)
      setNow(t)
      stepStart.current = t
      lastSec.current = -1
      const sec = s.seconds
      endAt.current = sec ? t + sec * 1000 : 0
      if (s.kind === 'work') {
        tone(988, 220)
        buzz(80)
        const setTxt = (s.side ? s.side+'側，' : '') + (s.sets > 1 ? (s.set === s.sets ? '最後一組，' : `第${s.set}組，`) : '')
        // breathing reminder once per exercise (first set only) so it never repeats every set
        const breath = !s.seconds && s.set === 1 && s.side !== '右' && s.ex.cat !== 'aero' ? '。用力時吐氣，放回時吸氣' : ''
        say(s.seconds ? `${s.ex.name}，${setTxt}${s.seconds}秒，開始` : `${s.ex.name}，${setTxt}${s.reps}下${breath}`)
      } else if (s.kind === 'switch') {
        tone(740)
        say('換邊，準備右側')
      } else if (s.kind === 'rest') {
        tone(523, 160)
        say(`休息${s.seconds}秒。下一個，${s.next.ex.name}`)
      } else {
        say(`準備開始。第一個動作，${s.next.ex.name}`)
      }
    },
    [steps],
  )

  const finish = useCallback(
    (reachedEnd: boolean) => {
      if (activeStep.current !== position || !plan) return
      activeStep.current = null
      const t = Date.now()
      if (paused) pausedTotal.current += t - pauseStart.current
      const res = [...results.current.entries()].sort(([a], [b]) => a - b).map(([, result]) => result)
      const plannedSets = new Map<string, number>()
      for (const step of steps) {
        if (step.kind === 'work') plannedSets.set(step.ex.id, (plannedSets.get(step.ex.id) ?? 0) + 1)
      }
      const totalSets = [...plannedSets.values()].reduce((sum, sets) => sum + sets, 0)
      const completed = reachedEnd && res.length === totalSets
      const agg = new Map<string, WorkoutLog['exercises'][number]>()
      const left = new Set<string>()
      res.forEach((r) => {
        const a = agg.get(r.exerciseId) ?? { exerciseId: r.exerciseId, sets: 0, reps: 0, seconds: 0 }
        const pair = r.workNo + '/' + r.set
        if (r.side === '左') left.add(pair)
        if (!r.side || (r.side === '右' && left.has(pair))) a.sets++
        a.details ??= []
        a.details.push({ set: r.set, side: r.side, target: r.target, actual: r.timed ? r.seconds : r.reps, timed: r.timed, effort:r.effort, adapted:r.adapted })
        a.reps += r.reps
        a.seconds += Math.round(r.seconds)
        agg.set(r.exerciseId, a)
      })
      const activeSeconds = Math.round(res.reduce((a, r) => a + r.seconds, 0))
      const totalSeconds = Math.max(activeSeconds, Math.round((t - startedAt.current - pausedTotal.current) / 1000))
      const kcal = res.reduce((a, r) => a + (r.seconds / 60) * (EX_MAP[r.exerciseId]?.kcalPerMin ?? 6), 0) + ((totalSeconds - activeSeconds) / 60) * 1.5
      const entry: WorkoutLog = {
        id: uid(),
        planId: plan.id,
        planName: plan.name,
        startedAt: startedAt.current,
        finishedAt: t,
        activeSeconds,
        totalSeconds,
        sets: [...agg.values()].reduce((n, a) => n + a.sets, 0),
        reps: res.reduce((a, r) => a + r.reps, 0),
        exercises: [...agg.values()],
        kcal: Math.round(kcal),
        completed,
      }
      const weights: Record<string, Required<WeightEntry>> = {}
      for (const result of res) {
        if (!result.weight) continue
        const { exerciseId, weight: { kg, actual, target } } = result
        const weight = weights[exerciseId] ??= { at: t, kg: [], setReps: [], reps: target, done: true, hold:false }
        weight.kg.push(kg)
        weight.setReps.push(actual)
        weight.reps = Math.min(weight.reps, target)
        weight.done &&= actual >= target
        weight.hold ||= result.effort==='steady' || result.effort==='hard'
      }
      for (const [id, weight] of Object.entries(weights)) {
        weight.done &&= weight.kg.length === plannedSets.get(id)
      }
      if (res.length) saveWorkout(entry, weights)
      writeDraft(null)
      setLog(entry)
      setPaused(false)
      setPhase('done')
      wake.current.stop()
      setWakeHeld(false)
      if (completed) {
        if (cfg.current.sound) chime()
        buzz([100, 60, 100, 60, 240])
        say('訓練完成，做得好！')
      } else {
        say('訓練結束，辛苦了')
      }
    },
    [position, paused, plan, steps, saveWorkout],
  )

  const advance = useCallback(() => {
    if (activeStep.current !== position) return
    if (idx + 1 >= steps.length) finish(true)
    else enterStep(idx + 1, 1)
  }, [idx, position, steps.length, finish, enterStep])

  const completeWork = useCallback((actual?: number) => {
    const s = steps[idx]
    if (activeStep.current !== position || paused || s?.kind !== 'work') return
    const seconds = s.seconds ?? Math.min((Date.now() - stepStart.current) / 1000, 600)
    const reps = s.reps ? (actual ?? s.reps) : 0
    const target = s.seconds ?? s.reps ?? 0
    results.current.set(idx, {
      effort,
      adapted: !!plan?.items[s.workNo-1]?.adjustment && plan.items[s.workNo-1].exerciseId===s.ex.id,
      exerciseId: s.ex.id, side: s.side, set: s.set, workNo: s.workNo, timed: !!s.seconds, target,
      seconds,
      reps,
      weight: s.ex.cat === 'db' ? { kg: kgFor(s.ex.id), actual: s.seconds ?? reps, target } : undefined,
    })
    advance()
  }, [steps, idx, position, paused, advance, kgSel, data.weights, effort, plan]) // eslint-disable-line react-hooks/exhaustive-deps

  // main clock
  useEffect(() => {
    if (phase !== 'run' || paused) return
    let raf = 0
    const loop = () => {
      if (activeStep.current !== position) return
      const t = Date.now()
      setNow(t)
      const s = steps[idx]
      if (s && endAt.current) {
        const left = endAt.current - t
        const sec = Math.ceil(left / 1000)
        if (sec !== lastSec.current) {
          lastSec.current = sec
          if (sec <= 3 && sec >= 1) {
            tone(660, 110)
            if (s.kind !== 'work') buzz(30)
            // spoken 3-2-1 (short digits keep up with the clock; speak() cancels any lagging phrase)
            if (s.kind !== 'work' || (s.seconds ?? 0) >= 10) say(['', '一', '二', '三'][sec])
          }
          // rest ending: heads-up 5 s before the next exercise
          if (s.kind === 'rest' && s.seconds >= 10 && sec === 6) say(`休息快結束，準備${s.next.ex.name}${s.next.sets > 1 && s.next.set === s.next.sets ? '，最後一組' : ''}`)
          if (s.kind === 'work' && s.seconds && s.seconds >= 20 && sec === 10) say('還剩10秒')
        }
        if (left <= 0) {
          if (s.kind === 'work') {
            buzz(200)
            completeWork()
          } else advance()
          return
        }
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [phase, paused, idx, position, steps, completeWork, advance])

  // Freeze time across reloads. Persist changes immediately and checkpoint running clocks.
  const warned = useRef(false)
  useEffect(() => {
    if (!plan || phase !== 'run') return
    const save = () => {
      if (activeStep.current !== position) return
      const t = paused ? pauseStart.current : Date.now()
      const ok = writeDraft({
        plan, prep, swaps, index: idx, started: startedAt.current,
        elapsed: t - startedAt.current - pausedTotal.current,
        stepElapsed: t - stepStart.current, left: Math.max(0, endAt.current - t),
        results: [...results.current], kg: kgSel, actual, effort,
      })
      if (!ok && !warned.current) {
        toast('無法暫存進度，請檢查裝置儲存空間')
        warned.current = true
      }
    }
    save()
    const timer = paused ? undefined : window.setInterval(save, 1000)
    window.addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', save)
    return () => {
      clearInterval(timer)
      window.removeEventListener('pagehide', save)
      document.removeEventListener('visibilitychange', save)
    }
  }, [phase, position, prep, swaps, idx, plan, kgSel, actual, effort, revision, paused])

  const start = async () => {
    if (activeStep.current !== null) return
    unlockMedia()
    if (draft && steps[draft.index]) {
      const t = Date.now()
      startedAt.current = draft.started
      pausedTotal.current = t - draft.started - draft.elapsed
      results.current = new Map(draft.results)
      setKgSel(draft.kg)
      enterStep(draft.index)
      setActual(draft.actual)
      setEffort(draft.effort)
      stepStart.current = t - draft.stepElapsed
      if (endAt.current) endAt.current = t + draft.left
      setPhase('run')
    } else {
      if (saved && !window.confirm('開始新訓練會取代「' + saved.plan.name + '」的暫存進度。確定開始？')) return
      startedAt.current = Date.now()
      pausedTotal.current = 0
      results.current.clear()
      setPhase('run')
      enterStep(0)
    }
    await wake.current.start()
    if (activeStep.current !== null) setWakeHeld(wake.current.held)
  }

  const pause = () => {
    if (paused || activeStep.current !== position) return
    const t = Date.now()
    pauseStart.current = t
    pausedLeft.current = Math.max(0, endAt.current - t)
    setNow(t)
    setPaused(true)
    stopSpeaking()
  }
  const resume = () => {
    if (!paused || activeStep.current !== position) return
    unlockMedia() // resume is a user tap: re-unlock audio/speech (iOS suspends it in the background)
    const t = Date.now()
    const d = t - pauseStart.current
    pausedTotal.current += d
    stepStart.current += d
    if (endAt.current) endAt.current = t + pausedLeft.current
    setNow(t)
    setPaused(false)
  }
  const skip = () => {
    if (activeStep.current !== position) return
    if (paused && idx + 1 < steps.length) resume()
    advance()
  }
  const back = () => {
    if (activeStep.current !== position) return
    let j = idx - 1
    while (j >= 0 && steps[j].kind !== 'work') j--
    if (j < 0) return
    if (paused) resume()
    for (const k of [...results.current.keys()]) if (k >= j) results.current.delete(k)
    enterStep(j, -1)
  }
  const addRest = (sec: number) => {
    if (paused || activeStep.current !== position) return
    endAt.current += sec * 1000
    setPosition(activeStep.current = { ...position })
    lastSec.current = -1
    setNow(Date.now())
  }

  const openQuit = () => {
    if (phase === 'run') pause()
    setQuitOpen(true)
  }

  if (!plan || steps.length === 0)
    return (
      <div className="workout">
        <div className="wk-center">
          <h2>找不到這個計畫</h2>
          <button className="btn primary" onClick={() => navigate('/', { replace: true })}>
            回首頁
          </button>
        </div>
      </div>
    )

  const step = steps[idx]
  const previous = results.current.get(idx-1)
  const currentItem = step.kind === 'work' ? plan.items[step.workNo-1] : undefined
  const replaceRemaining = (next: Exercise) => {
    if (activeStep.current !== position || step.kind !== 'work' || step.side === '右' || !choosing) return
    const changes = {...swaps}
    for (let n=step.set; n<=step.sets; n++) changes[step.workNo + '/' + n] = next.id
    // Earlier sets keep their indices, including completed left/right pairs.
    const sequence = buildSteps(plan, prep, changes).steps
    setChoosing(false)
    resume()
    setSwaps(changes)
    enterStep(idx, 1, sequence)
  }
  const total = step.seconds ?? 0
  const leftMs = phase === 'run' ? (paused ? pausedLeft.current : Math.max(0, endAt.current - now)) : total * 1000
  const fracInStep = total ? Math.max(0, Math.min(1, 1 - leftMs / (total * 1000))) : 0
  const progress = phase === 'done' ? 1 : (idx + (step.kind === 'work' && !step.seconds ? 0 : fracInStep)) / steps.length
  const hue = step.kind === 'work' || phase !== 'run' ? plan.hue : 190
  const doneCount = results.current.size

  return (
    <motion.div className="workout" style={{ ['--wk-hue' as string]: hue }} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 30 }}>
      <motion.div className="wk-bg" animate={{ background: `radial-gradient(120% 80% at 50% 0%, hsl(${hue} 70% 26%) 0%, #0a0a10 70%)` }} transition={{ duration: 0.8 }} />

      {phase !== 'done' && (
        <div className="wk-top">
          <motion.button whileTap={{ scale: 0.85 }} className="wk-icon" onClick={phase === 'ready' ? () => goBack('/') : openQuit} aria-label="離開">
            <Icon name="x" />
          </motion.button>
          <div className="wk-title">
            <b>{plan.name}</b>
            <span>
              {phase === 'ready' ? `${totalWork} 個動作` : step.kind === 'work' ? `動作 ${step.workNo} / ${totalWork}` : step.kind === 'switch' ? '換邊' : step.kind === 'rest' ? '休息中' : '準備'}
              {wakeHeld && ' · 螢幕常亮'}
            </span>
          </div>
          <div className="wk-time">{phase === 'run' ? mmss((now - startedAt.current - pausedTotal.current - (paused ? now - pauseStart.current : 0)) / 1000) : ''}</div>
        </div>
      )}
      {phase !== 'done' && (
        <div className="wk-progress">
          <motion.div className="wk-progress-fill" animate={{ width: `${progress * 100}%` }} transition={{ type: 'tween', ease: 'linear', duration: 0.12 }} />
        </div>
      )}

      <div className="wk-stage">
        <AnimatePresence custom={dir} initial={false}>
          {phase === 'ready' && <ReadyView key="ready" plan={plan} prep={prep} continuing={!!draft} onStart={start} />}
          {phase === 'run' && (
            <WorkoutStep key={position.visit} direction={dir}>
              {step.kind === 'work' ? (
                <WorkView actual={actual} setActual={setActual} step={step} leftMs={leftMs} frac={fracInStep} onComplete={completeWork} paused={paused} kg={step.ex.cat === 'db' ? { value: kgFor(step.ex.id), hint: suggestKg(data.weights, step.ex.id), set: (v) => setKgSel((m) => ({ ...m, [step.ex.id]: v })) } : undefined} />
              ) : (
                <RestView kind={step.kind} next={step.next} leftMs={leftMs} frac={fracInStep} onAdd={() => addRest(10)} onSkip={skip} />
              )}
            </WorkoutStep>
          )}
          {phase === 'done' && log && <DoneView key="done" log={log} plan={plan} />}
        </AnimatePresence>
      </div>

      {phase === 'run' && (step.kind === 'work'
        ? <EffortPicker key={position.visit} label="這組" value={effort} change={setEffort} />
        : previous && <EffortPicker key={position.visit} label={previous.side ? previous.side+'側' : '上組'}
            value={previous.effort} change={v=>{
              if (activeStep.current!==position) return
              previous.effort=v
              setRevision(n=>n+1)
            }}/>)}
      {phase === 'run' && (
        <div className="wk-controls">
          {step.kind === 'work' && step.side !== '右' && (
            <button className="path-switch" onClick={() => { pause(); setChoosing(true) }}>換動作</button>
          )}
          <motion.button whileTap={{ scale: 0.85 }} className="wk-ctrl" onClick={back} aria-label="上一個">
            <Icon name="prev" size={24} />
          </motion.button>
          <motion.button whileTap={{ scale: 0.9 }} className="wk-ctrl main" onClick={paused ? resume : pause} aria-label={paused ? '繼續' : '暫停'}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={paused ? 'play' : 'pause'} initial={{ scale: 0.4, opacity: 0, rotate: -45 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 0.4, opacity: 0, rotate: 45 }} transition={{ duration: 0.15 }}>
                <Icon name={paused ? 'play' : 'pause'} size={30} />
              </motion.span>
            </AnimatePresence>
          </motion.button>
          <motion.button whileTap={{ scale: 0.85 }} className="wk-ctrl" onClick={skip} aria-label="跳過">
            <Icon name="next" size={24} />
          </motion.button>
        </div>
      )}

      <AnimatePresence>
        {paused && !quitOpen && !choosing && (
          <motion.div className="wk-paused" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={resume}>
            <motion.div initial={{ scale: 0.8 }} animate={{ scale: 1 }} exit={{ scale: 0.8 }} className="wk-paused-card">
              <h2>已暫停</h2>
              <p>點一下任意處繼續</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <Sheet open={choosing} title="換動作" onClose={() => { setChoosing(false); resume() }}>
        {step.kind === 'work' && currentItem && <>
          <p style={{marginTop:0}}>已暫停。點選後從本組重新開始，套用到這個動作剩下的 {step.sets-step.set+1} 組。已完成的紀錄與原課表會保留。</p>
          <Progression filter={today ? ex => allowed(ex,today) : undefined} ex={step.ex} item={currentItem} select={replaceRemaining} />
          <button className="btn block swap-cancel" onClick={() => { setChoosing(false); resume() }}>繼續原動作</button>
        </>}
      </Sheet>
      <Sheet open={quitOpen} onClose={() => setQuitOpen(false)} title="要結束訓練嗎？">
        <p className="muted" style={{ marginTop: 0 }}>
          {doneCount > 0 ? `已有 ${doneCount} 筆訓練資料。` : '目前還沒有完成任何一組。'}
        </p>
        <div className="sheet-actions">
          <button
            className="btn primary block"
            onClick={() => {
              setQuitOpen(false)
              resume()
            }}
          >
            繼續訓練
          </button>
          <button className="btn ghost block" onClick={() => navigate('/', { replace: true })}>
            暫存並回首頁
          </button>
          {doneCount > 0 && (
            <button
              className="btn ghost block"
              onClick={() => {
                setQuitOpen(false)
                finish(false)
              }}
            >
              結束並儲存紀錄
            </button>
          )}
          <button
            className="btn danger-ghost block"
            onClick={() => {
              setQuitOpen(false)
              activeStep.current = null
              writeDraft(null)
              goBack('/')
            }}
          >
            放棄訓練
          </button>
        </div>
      </Sheet>
    </motion.div>
  )
}

function WorkoutStep({ direction, children }: { direction: number; children: ReactNode }) {
  const isPresent = useIsPresent()
  const setStepRef = useCallback((node: HTMLDivElement | null) => {
    if (node) node.inert = !isPresent
  }, [isPresent])

  return (
    <motion.div
      ref={setStepRef}
      className="wk-step"
      role="group"
      aria-label="目前訓練步驟"
      aria-hidden={!isPresent}
      custom={direction}
      variants={{
        enter: (d: number) => ({ x: d > 0 ? '60%' : '-60%', opacity: 0, scale: 0.94 }),
        center: { x: 0, opacity: 1, scale: 1 },
        exit: (d: number) => ({ x: d > 0 ? '-60%' : '60%', opacity: 0, scale: 0.94 }),
      }}
      initial="enter"
      animate="center"
      exit="exit"
      transition={{ type: 'spring', stiffness: 300, damping: 32 }}
    >
      {children}
    </motion.div>
  )
}

function ReadyView({ plan, onStart, continuing, prep }: { prep:number; continuing: boolean; plan: Plan; onStart: () => void }) {
  const today = readToday(plan.id)?.prefs
  const est = planEstimate(plan)
  const first = EX_MAP[plan.items[0].exerciseId]
  return (
    <motion.div className="wk-step wk-ready" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.05 }}>
      <div className="wk-fig big">
        <ExerciseDemo key={first.demo} demo={first.demo} compact />
      </div>
      <h1 className="wk-name">準備好了嗎？</h1>
      <p className="wk-sub">
        約 {today ? Math.ceil((est.seconds+prep)/60) : est.minutes} 分鐘 · {plan.items.length} 個動作 · {est.sets} 組
      </p>
      <ul className="wk-ready-list">
        {plan.items.slice(0, today ? plan.items.length : 6).map((it, i) => (
          <li key={i}>
            <span>{EX_MAP[it.exerciseId]?.name}</span>
            <span>
              {it.sets} × {itemTarget(it)}
            </span>
          </li>
        ))}
        {!today && plan.items.length > 6 && <li className="more">還有 {plan.items.length - 6} 個動作…</li>}
      </ul>
      <motion.button className="wk-start" onClick={onStart} whileTap={{ scale: 0.92 }} animate={{ boxShadow: ['0 0 0 0 rgba(255,255,255,.35)', '0 0 0 22px rgba(255,255,255,0)'] }} transition={{ repeat: Infinity, duration: 1.6 }}>
        <Icon name="play" size={26} /> {continuing ? "接續訓練" : "開始"}
      </motion.button>
      <p className="wk-hint">{today?.quiet ? '安靜模式已開啟，請看畫面倒數' : '建議開啟聲音，把手機放在看得到的地方'}</p>
    </motion.div>
  )
}

function useRingSize(base: number) {
  const [h, setH] = useState(() => window.innerHeight)
  useEffect(() => {
    const on = () => setH(window.innerHeight)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return h < 700 ? base - 50 : h < 790 ? base - 25 : base
}

function BigNumber({ value, urgent }: { value: number | string; urgent?: boolean }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={value}
        className={`wk-big ${urgent ? 'urgent' : ''}`}
        initial={{ y: 24, opacity: 0, scale: urgent ? 1.4 : 0.9 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: -24, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
      >
        {value}
      </motion.span>
    </AnimatePresence>
  )
}

interface KgCtl {
  value: number
  hint: ReturnType<typeof suggestKg>
  set: (kg: number) => void
}

/** dumbbell weight stepper (kg per dumbbell) with last-time / suggestion line */
function KgStepper({ kg }: { kg: KgCtl }) {
  const { value, hint, set } = kg
  const step = (d: number) => set(normalizeKg(value+d))
  return (
    <div className="wk-kg">
      <div className="wk-kg-row">
        <motion.button whileTap={{ scale: 0.85 }} className="wk-kg-btn" onClick={() => step(value > 10 ? -2 : -1)} aria-label="減少重量">−</motion.button>
        <span className="wk-kg-val">{fmtKg(value)}</span>
        <motion.button whileTap={{ scale: 0.85 }} className="wk-kg-btn" onClick={() => step(value >= 10 ? 2 : 1)} aria-label="增加重量">＋</motion.button>
      </div>
      <p className="wk-kg-hint">
        {hint.last ? `上次 ${fmtKg(Math.max(...hint.last.kg))}${hint.last.done ? ' ✓ 全部完成' : '（未全部完成）'}・建議 ${fmtKg(hint.kg)}${hint.up ? ' ↑' : ''}` : `起始參考 ${fmtKg(hint.kg)}，請依能力調整（每顆）`}
      </p>
    </div>
  )
}

function WorkView({ actual, setActual, step, leftMs, frac, onComplete, paused, kg }: { actual: number|null; setActual: (n:number|null)=>void; step: WorkStep; leftMs: number; frac: number; onComplete: (actual?: number) => void; paused: boolean; kg?: KgCtl }) {
  const sec = Math.ceil(leftMs / 1000)
  const size = useRingSize(210)
  return (
    <>
      <div className="wk-chip">
        {step.side && step.side + '側 · '}第 {step.set} / {step.sets} 組
      </div>
      <h1 className="wk-name">{step.ex.name}</h1>
      <div className="wk-fig">
        <ExerciseDemo key={step.ex.demo} demo={step.ex.demo} playing={!paused} compact side={step.side} kg={kg?.value} />
      </div>
      {kg && <><KgStepper kg={kg} /><p className="wk-kg-hint">器材外觀為示意；重量以數字為準。0 kg 為徒手。</p></>}
      {!step.seconds && <div className="wk-actual">
        <button aria-label="減一下" onClick={() => setActual(Math.max(0,(actual ?? step.reps ?? 0)-1))}>−</button>
        <label>實做 <input aria-label="這組實際完成次數" type="number" inputMode="numeric" min="0" max="200" value={actual??''} placeholder="填次數" onChange={e=>setActual(e.target.value===''?null:Math.max(0,Math.min(200,Math.floor(Number(e.target.value)||0))))}/> 下</label>
        <button aria-label="加一下" onClick={() => setActual(Math.min(200,(actual ?? step.reps ?? 0)+1))}>＋</button>
      </div>}
      {step.seconds ? (
        <Ring progress={1 - frac} size={size} id="ring-work">
          <BigNumber value={sec} urgent={sec <= 3} />
          <span className="wk-unit">秒</span>
        </Ring>
      ) : (
        <motion.button
          className="wk-rep-btn"
          disabled={paused || actual === null}
          whileTap={{ scale: 0.93 }}
          onClick={() => onComplete(actual ?? undefined)}
          aria-label="完成這組"
        >
          <Ring progress={0.999} size={size} id="ring-rep">
            <div className="wk-rep-inner">
              <span className="wk-big">{step.reps}</span>
              <span className="wk-unit">下</span>
              <motion.span className="wk-tap" animate={{ opacity: [0.55, 1, 0.55] }} transition={{ repeat: Infinity, duration: 1.8 }}>
                {actual === null ? '填入實做次數' : '記錄 ' + actual + ' 下'}
              </motion.span>
            </div>
          </Ring>
        </motion.button>
      )}
    </>
  )
}

function RestView({ kind, next, leftMs, frac, onAdd, onSkip }: { kind: 'rest' | 'prep' | 'switch'; next: WorkStep; leftMs: number; frac: number; onAdd: () => void; onSkip: () => void }) {
  const sec = Math.ceil(leftMs / 1000)
  const size = useRingSize(230)
  return (
    <>
      <div className="wk-chip calm">{kind === 'switch' ? '換邊 · 準備右側' : kind === 'prep' ? '準備開始' : '休息一下'}</div>
      <Ring progress={1 - frac} size={size} id="ring-rest" colors={['#38bdf8', '#818cf8']}>
        <BigNumber value={sec} urgent={sec <= 3} />
        <span className="wk-unit">{kind === 'switch' ? '換邊' : kind === 'prep' ? '準備' : '秒'}</span>
      </Ring>
      {kind === 'rest' && (
        <div className="wk-rest-actions">
          <motion.button whileTap={{ scale: 0.9 }} className="pill-btn" onClick={onAdd}>
            +10 秒
          </motion.button>
          <motion.button whileTap={{ scale: 0.9 }} className="pill-btn" onClick={onSkip}>
            跳過休息
          </motion.button>
        </div>
      )}
      <div className="wk-next">
        <div className="wk-next-fig">
          <ExerciseFigure demo={next.ex.demo} />
        </div>
        <div>
          <span className="wk-next-label">下一個</span>
          <b>{next.ex.name}</b>
          <span className="wk-next-meta">
            {next.side && next.side + '側 · '}第 {next.set}/{next.sets} 組 · {next.seconds ? `${next.seconds} 秒` : `${next.reps} 下`}
          </span>
        </div>
      </div>
    </>
  )
}

function DoneView({ log, plan }: { log: WorkoutLog; plan: Plan }) {
  const {data,rateSet}=useStore()
  const saved=data.history.find(h=>h.id===log.id)
  useEffect(() => {
    if (!log.completed) return
    const opts = { zIndex: 2000, disableForReducedMotion: true }
    const colors = ['#ff6a3d', '#ff2e7e', '#ffd166', '#06d6a0', '#4cc9f0', '#ffffff']
    const t1 = setTimeout(() => confetti({ ...opts, particleCount: 120, spread: 80, startVelocity: 48, origin: { y: 0.65 }, colors }), 250)
    const t2 = setTimeout(() => {
      confetti({ ...opts, particleCount: 60, angle: 60, spread: 60, origin: { x: 0, y: 0.75 }, colors })
      confetti({ ...opts, particleCount: 60, angle: 120, spread: 60, origin: { x: 1, y: 0.75 }, colors })
    }, 650)
    const t3 = setTimeout(() => confetti({ ...opts, particleCount: 80, spread: 120, startVelocity: 30, origin: { y: 0.3 }, colors, scalar: 0.9 }), 1100)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      clearTimeout(t3)
      confetti.reset()
    }
  }, [log])
  const mins = log.totalSeconds / 60
  return (
    <motion.div className="wk-step wk-done" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <motion.div className="done-badge" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.1 }}>
        <svg width="64" height="64" viewBox="0 0 24 24">
          <motion.path d="M4.5 12.5l5 5 10-11" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.45, duration: 0.45 }} />
        </svg>
      </motion.div>
      <motion.h1 className="wk-name" initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 }}>
        {log.completed ? '訓練完成！' : '訓練結束'}
      </motion.h1>
      <motion.p className="wk-sub" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}>
        {log.completed
          ? `你完成了「${plan.name}」💪`
          : log.exercises.length > 0 ? `「${plan.name}」已儲存目前的進度` : '這次沒有完成任何一組，沒有新增訓練紀錄。'}
      </motion.p>
      <div className="done-grid">
        {[
          { label: '總時間', node: <CountUp value={mins} format={(n) => (n < 10 ? n.toFixed(1) : String(Math.round(n)))} />, unit: '分鐘' },
          { label: '完成組數', node: <CountUp value={log.sets} />, unit: '組' },
          { label: '總次數', node: <CountUp value={log.reps} />, unit: '下' },
          { label: '估計消耗', node: <CountUp value={log.kcal} />, unit: '大卡' },
        ].map((x, i) => (
          <motion.div key={x.label} className="done-stat" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 + i * 0.08, type: 'spring', stiffness: 300, damping: 26 }}>
            <span>{x.label}</span>
            <b>
              {x.node}
              <small>{x.unit}</small>
            </b>
          </motion.div>
        ))}
      </div>
      <motion.ul className="done-list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
        {(saved ?? log).exercises.map((e) => (
          <li key={e.exerciseId}>
            <span>{EX_MAP[e.exerciseId]?.name}</span>
            <span>
              {e.sets} 組 · {e.reps || e.details?.[0]?.timed === false ? `${e.reps} 下` : `${e.seconds} 秒`}
              {e.details?.length && <small className="set-details">{e.details.map(d => `${d.set}組${d.side ?? ''} ${d.actual}/${d.target}${d.effort?' '+effortNames[d.effort]:''}`).join(' · ')}</small>}
            </span>
          </li>
        ))}
      </motion.ul>
      {saved && <details className="rate-review">
        <summary>補填或修改每組難度</summary>
        {saved.exercises.map(e=><div key={e.exerciseId}>
          <strong>{EX_MAP[e.exerciseId]?.name}</strong>
          {e.details?.map((d,i)=><EffortPicker key={i} label={d.set+'組'+(d.side??'')} value={d.effort}
            change={v=>rateSet(log.id,e.exerciseId,i,v)}/>)}
        </div>)}
      </details>}
      <motion.div className="done-actions" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1 }}>
        <button className="btn light block" onClick={() => navigate('/history', { replace: true })}>
          查看紀錄
        </button>
        <button className="btn glass block" onClick={() => navigate('/', { replace: true })}>
          回首頁
        </button>
      </motion.div>
    </motion.div>
  )
}
