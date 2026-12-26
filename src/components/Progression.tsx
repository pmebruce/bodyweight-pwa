import type { Exercise, PlanItem } from '../types'
import { DIFF_LABEL, EX_MAP } from '../data/exercises'
import { branches, targetFor } from '../lib/progression'
import { itemTarget } from '../lib/plan'
import { useStore } from '../lib/store'
import ExerciseFigure from './ExerciseFigure'

export default function Progression({ex, item, select, filter}: {
  ex: Exercise; item?: PlanItem; filter?: (ex: Exercise) => boolean; select: (e: Exercise) => void
}) {
  const {data} = useStore()
  const last = data.history.find(log => log.exercises.some(e => e.exerciseId === ex.id))
    ?.exercises.find(e => e.exerciseId === ex.id)
  const groups = branches(ex.id).map(g => ({
    ...g, choices: g.choices.filter(c => !filter || filter(c.ex)),
  })).filter(g => g.choices.length)
  if (item && ex.id !== item.exerciseId && !groups.some(g => g.choices.some(c => c.ex.id === item.exerciseId))) {
    groups.unshift({label:'原課表',choices:[{ex:EX_MAP[item.exerciseId],why:'恢復原訂目標'}]})
  }
  return <section className="paths" aria-label="動作進化樹">
    <div className="path-current">
      <span>目前</span><strong>{ex.name}</strong>
      <small>{DIFF_LABEL[ex.difficulty]}</small>
    </div>
    {!item && last && <p className="path-last">上次紀錄 · {last.details?.length
      ? last.details.map(d => (d.side ?? '') + d.actual + (d.timed ? ' 秒' : ' 下')).join(' ／ ')
      : last.sets + ' 組'}</p>}
    {!groups.length && <p>這個動作沒有符合本次條件的替代選項。</p>}
    {groups.map(({label,choices}) => <div key={label} className="path-branch">
      <h3>{label}</h3>
      {choices.map(({ex:next,why}) => <button key={next.id} onClick={() => select(next)}>
        <span className="path-pic"><ExerciseFigure demo={next.demo} /></span>
        <span><b>{next.name}</b><small>{why}</small>
          {item && <strong>{itemTarget(targetFor(item,next))}</strong>}
        </span>
        <span className="path-end">{item && item.exerciseId===next.id ? '原訂' : DIFF_LABEL[next.difficulty]} ›</span>
      </button>)}
    </div>)}
  </section>
}
