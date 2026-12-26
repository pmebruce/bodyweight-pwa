import { EX_MAP } from '../data/exercises'
import type { Plan, PlanItem, WorkoutLog } from '../types'
import { planEstimate } from './stats'

export const effortNames = {easy:'太輕鬆', steady:'剛剛好', hard:'太困難'}
export type Effort = keyof typeof effortNames
export type Adjustment = { from:number; to:number; why:string }
type Sample = { target:number; low:number; easy:boolean; hard:boolean; missed:boolean; personalized:boolean }

function samples(item: PlanItem, history: WorkoutLog[], now: number) {
  const list: Sample[] = []
  for (const log of history) {
    const age=now-(log.finishedAt || log.startedAt)
    if (age<0 || age>28*86400000 || !Array.isArray(log.exercises)) continue
    const entry=log.exercises.find(e=>e.exerciseId===item.exerciseId)
    const rows=entry?.details
    if (!Array.isArray(rows) || !rows.length || !rows.every(d=>d && d.timed===!!item.seconds &&
      Number.isInteger(d.target) && d.target>0 && Number.isInteger(d.actual) && d.actual>=0)) continue
    const target=Math.min(...rows.map(d=>d.target))
    list.push({
      target, low:Math.min(...rows.map(d=>d.actual)),
      missed:rows.some(d=>d.actual<d.target),
      hard:rows.some(d=>d.effort==='hard'),
      easy:!!log.completed && rows.every(d=>d.effort==='easy' && d.actual>=d.target && d.target===target),
      personalized:rows.some(d=>d.adapted),
    })
    if (list.length===2) break
  }
  return list
}

function suggest(item: PlanItem, history: WorkoutLog[], now: number, tired:boolean): Adjustment | undefined {
  const [last,prior]=samples(item,history,now)
  if (!last) return
  const from=item.seconds ?? item.reps!
  const step=item.seconds ? 5 : 1
  const ceiling=from+step*3
  let to=from, why=''
  const db=EX_MAP[item.exerciseId].cat==='db'
  if (last.hard || last.missed) {
    const cut=last.missed ? Math.min(last.low,last.target) : last.target-step
    to=Math.min(from,Math.max(Math.min(from,step),cut))
    why=last.missed ? '上次有組別未達標，最低完成 '+last.low+(item.seconds?' 秒':' 下') : '上次有一組覺得太困難'
  } else if (!tired && !db && last.easy && prior?.easy && last.target===prior.target) {
    to=Math.min(ceiling,last.target+step)
    why='連續兩次全組達標且太輕鬆，上次目標 '+last.target+(item.seconds?' 秒':' 下')
  } else if (last.personalized) {
    to=Math.min(tired || db ? from : ceiling,last.target)
    why='沿用上次調整後的目標'
  }
  return to===from ? undefined : {from,to,why}
}

// Keep the scheduled set count. Only use spare time for increases.
export function adapt(plan:Plan,history:WorkoutLog[],time:number,tired:boolean,budget:number) {
  const ordered=history.filter(h=>Array.isArray(h.exercises)).sort((a,b)=>b.finishedAt-a.finishedAt)
  const proposals=plan.items.slice(1).map(item=>({item,change:suggest(item,ordered,time,tired)}))
  for (const increasing of [false,true]) {
    for (const {item,change} of proposals) {
      if (!change || (change.to>change.from)!==increasing) continue
      const field=item.seconds ? 'seconds' : 'reps'
      item[field]=change.to
      if (planEstimate(plan).seconds>budget) item[field]=change.from
      else item.adjustment=change
    }
  }
}
