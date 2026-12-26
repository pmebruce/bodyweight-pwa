import { muscleMap } from './muscleMap'
import { TARGETS, type MuscleId } from '../components/figure/anatomy'
import { adapt } from './adapt'
import { EX_MAP } from '../data/exercises'
import type { DemoKey, Exercise, Plan, PlanItem, WorkoutLog } from '../types'
import { planEstimate } from './stats'

export const durations = [5, 10, 15, 20, 30] as const
export const energyLabels = ['疲累', '普通', '充沛'] as const
export interface Today {
  minutes: typeof durations[number]
  energy: 0 | 1 | 2
  dumbbells: boolean
  quiet: boolean
}
export const initialToday: Today = {minutes:15, energy:1, dumbbells:false, quiet:false}

const equipment = new Set(['inclinepush','declinepush','bulgarian','dips','chinup','pullup','scappull','invertedrow','wallsit'])
const impact = new Set(['jack','highknees','buttkick','skihop','burpee','jumpsquat','climber'])
export function allowed(ex: Exercise, prefs: Today) {
  return !equipment.has(ex.id) && (prefs.dumbbells || ex.cat !== 'db') &&
    (!prefs.quiet || !impact.has(ex.id)) && ex.difficulty <= (prefs.energy === 0 ? 1 : 2)
}

export function todayId(p: Today, time: number, variation: number, balance=false) {
  return ['today',p.minutes,p.energy,+p.dumbbells,+p.quiet,time,variation].join(':') + (balance ? ':balanced' : '')
}
export function readToday(id: string) {
  const m = /^today:(5|10|15|20|30):([012]):([01]):([01]):(\d{13}):(\d{1,6})(:balanced)?(?::base)?$/.exec(id)
  if (!m) return
  const prefs: Today = { minutes:+m[1] as Today['minutes'], energy:+m[2] as Today['energy'], dumbbells:m[3]==='1', quiet:m[4]==='1' }
  return {prefs, time:+m[5], variation:+m[6], balance:!!m[7]}
}

export function buildToday(id: string, history: WorkoutLog[], prep: number): Plan | undefined {
  const config = readToday(id)
  if (!config) return
  const {prefs:p,time,variation} = config
  const recent = new Map<string,number>()
  const groups = new Map<string,number>()
  for (const log of history) {
    const age = time - (log.finishedAt || log.startedAt)
    if (age < 0 || age > 72*3600000 || !Array.isArray(log.exercises)) continue
    for (const entry of log.exercises) {
      const ex = EX_MAP[entry.exerciseId]
      if (!ex || !(entry.reps || entry.seconds)) continue
      const load = Math.max(1,entry.sets || 1) * (age < 24*3600000 ? 2 : 1)
      recent.set(ex.id,(recent.get(ex.id) ?? 0) + load)
      groups.set(ex.group,(groups.get(ex.group) ?? 0) + load)
    }
  }
  const rows=config.balance ? muscleMap(history,30,true,new Date(time)) : []
  const byMuscle=new Map(rows.map(row=>[row.key,row]))
  const count=(key:MuscleId)=>byMuscle.get(key)!.primary
  const targets=(e:Exercise)=>TARGETS[e.demo].p
  const mean=(e:Exercise)=>targets(e).reduce((sum,k)=>sum+count(k),0)/targets(e).length
  const reasons:string[]=[]
  const light = p.energy === 0
  const rest = [35,25,20][p.energy]
  const items: PlanItem[] = []
  const plan: Plan = {id, items, hue:160, name:['輕鬆活動','全身均衡','活力循環'][p.energy] + (p.dumbbells ? ' · 啞鈴' : ' · 徒手'), description:''}
  const fits = () => planEstimate(plan).seconds + prep <= p.minutes*60
  const take = (pool: DemoKey[], warm=false, requireDb=false) => {
    const options = pool.map(k=>EX_MAP[k]).filter(e=>allowed(e,p) && (!requireDb || e.cat==='db') && !items.some(it=>it.exerciseId===e.id))
    const score = (e:Exercise) => (recent.get(e.id) ?? 0)*10 +
      (e.difficulty===2 ? [0,1,-1][p.energy] : 0)
    const shift = variation % Math.max(1,options.length)
    const ranked = [...options.slice(shift),...options.slice(0,shift)].sort((a,b)=>score(a)-score(b))
    const first=ranked[0]
    if (!first) return
    let ex=first
    if (!warm && rows[0]?.primary>=2 && first.cat!=='aero') {
      // Preserve recent-load priority, equipment and intensity. Stable ties retain variation.
      for (const candidate of ranked) {
        if (candidate.cat!==first.cat || candidate.difficulty!==first.difficulty ||
            score(candidate)!==score(first)) continue
        if (mean(candidate)<mean(ex)) ex=candidate
      }
      if (mean(first)-mean(ex)<2) ex=first
    }
    const item:PlanItem = {exerciseId:ex.id, sets:1, rest:warm ? 15 : rest}
    if (ex.type==='time') item.seconds = warm ? (p.minutes===5 ? 30 : 45) : Math.min(ex.defaultSeconds ?? 30,[20,30,40][p.energy])
    else item.reps = Math.min(ex.defaultReps ?? 10,[6,10,12][p.energy])
    items.push(item)
    if (!fits()) items.pop()
    else if (ex!==first) {
      const key=targets(ex).filter(k=>!targets(first).includes(k)).sort((a,b)=>count(a)-count(b))[0]
      if (key) reasons.push(byMuscle.get(key)!.name+' '+count(key)+' 組 → '+ex.name)
      else reasons.push(ex.name+'（主要肌群平均 '+Number(mean(ex).toFixed(1))+' 組）')
    }
  }
  take(['march','stepjack','steptouch','armcircle'],true)
  const slots: {group:string; pool:DemoKey[]}[] = [
    {group:'下肢',pool:['squat','bridge','sumosquat','lunge','dbgoblet','dbbridge','dbcalf']},
    {group:'上肢',pool:['kneepush','pushup','widepush','dbfloorpress','dbrow','dbhammer','punch']},
    {group:'核心',pool:['plank','birddog','crunch','bicycle','superman']},
  ]
  slots.sort((a,b)=>(groups.get(a.group) ?? 0)-(groups.get(b.group) ?? 0))
  for (const slot of slots) take(slot.pool,false,p.dumbbells && slot.group!=='核心')
  if (p.minutes>=10) {
    take(light ? ['steptouch','stepjack','punch','march'] : ['jack','stepjack','highknees','kickclap','sidecrunch'])
    take(['bridge','dbbridge','singlebridge','squat','singlecalf','sideleg'])
  }
  if (p.minutes>=15) {
    take(p.dumbbells ? ['dbrow','dbhammer','dbcurl','dblateral'] : ['uppercut','punch','armcircle'])
    take(['birddog','sideplank','crunch','superman'])
  }
  if (p.minutes>=20) {
    take(['sideleg','sidelunge','sidebend','hula'])
    take(['plank','crunch','birddog','superman','bicycle'])
  }
  // Fill the budget one set per exercise per pass. Keep the warm-up single.
  for (let round=2;round<=4;round++) {
    for (const it of items.slice(1)) {
      if (it.sets!==round-1 || (EX_MAP[it.exerciseId].cat==='aero' && round>2)) continue
      it.sets++
      if (!fits()) it.sets--
    }
  }
  if (!id.endsWith(':base')) adapt(plan,history,time,light,p.minutes*60-prep)
  const heavy = [...groups].sort((a,b)=>b[1]-a[1])[0]?.[0]
  plan.description = heavy
    ? '近 72 小時以' + heavy + '訓練較多，優先挑選較少做的動作。'
    : '近 72 小時沒有訓練紀錄，先從暖身、上下肢與核心開始。'
  if (reasons.length) plan.description+=' 近 30 天主訓練較少，這次優先安排：'+reasons.join('、')+'。'
  return plan
}
