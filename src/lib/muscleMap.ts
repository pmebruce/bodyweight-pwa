import { MUSCLE_LABEL, TARGETS, type MuscleId } from '../components/figure/anatomy'
import { EX_MAP } from '../data/exercises'
import type { WorkoutLog } from '../types'
import { startOfDay } from './format'

export const muscleIds = Object.keys(MUSCLE_LABEL) as MuscleId[]
type Entry = WorkoutLog['exercises'][number]
type Source = {id:string; primary:boolean; sets:number; singles:number}

// Legacy logs contain only whole sets. New logs retain actual work on each side.
function completed(entry:Entry) {
  if (!Array.isArray(entry.details) || !entry.details.length) {
    return {sets:entry.reps>0 || entry.seconds>0 ? Math.max(0,Math.floor(entry.sets || 0)) : 0,singles:0}
  }
  let sets=0, singles=0
  const balance = new Map<number,number>()
  for (const d of entry.details) {
    if (!d || !(d.actual>0)) continue
    if (!d.side) sets++
    else {
      const delta=d.side==='左'?1:-1
      const pending=balance.get(d.set) ?? 0
      balance.set(d.set,pending+delta)
      if (pending*delta<0) {
        singles--
        sets++
      } else singles++
    }
  }
  return {sets,singles}
}

export function muscleMap(history:WorkoutLog[],days:7|30,primaryOnly:boolean,now=new Date()) {
  const since=startOfDay(now)
  since.setDate(since.getDate()-days+1)
  const sources=new Map<string,Source>()
  for(const log of history) {
    const stamp=log.finishedAt || log.startedAt
    if(stamp<since.getTime() || stamp>now.getTime() || !Array.isArray(log.exercises)) continue
    for(const entry of log.exercises){
      const id=entry?.exerciseId
      if(!EX_MAP[id]?.demo)continue
      const {sets,singles}=completed(entry)
      if(!sets && !singles)continue
      const row=sources.get(id) ?? {id,sets:0,singles:0,primary:false}
      row.sets+=sets
      row.singles+=singles
      sources.set(id,row)
    }
  }
  return muscleIds.map(key=>{
    let primary=0,assist=0,singles=0
    const moves:Source[]=[]
    for(const row of sources.values()){
      const target=TARGETS[EX_MAP[row.id].demo]
      const main=target.p.includes(key)
      if(!main && !target.s.includes(key))continue
      if(main)primary+=row.sets
      else assist+=row.sets
      if(main || !primaryOnly){
        singles+=row.singles
        moves.push({...row,primary:main})
      }
    }
    const total=primary+(primaryOnly?0:assist)
    return {key,name:MUSCLE_LABEL[key],primary,assist,total,singles,moves,level:total>=8?3:total>=4?2:total?1:0}
  }).sort((a,b)=>b.total-a.total || b.primary-a.primary)
}
