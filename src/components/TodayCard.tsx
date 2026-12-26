import { useState } from 'react'
import { buildToday, durations, energyLabels, initialToday, todayId, type Today } from '../lib/today'
import { itemTarget } from '../lib/plan'
import { planEstimate } from '../lib/stats'
import { navigate } from '../lib/router'
import { useStore } from '../lib/store'
import { EX_MAP } from '../data/exercises'
import ExerciseFigure from './ExerciseFigure'
import Icon from './Icon'

export default function TodayCard() {
  const {data,updateSettings} = useStore()
  const [original,setOriginal] = useState(false)
  const [time] = useState(Date.now)
  const [variation,setVariation] = useState(0)
  const [energy,setEnergy] = useState<Today['energy']>(1)
  const {todayMinutes, todayDb, todayQuiet, prepSeconds} = data.settings
  const prefs:Today = {
    minutes: durations.find(n=>n===todayMinutes) ?? initialToday.minutes,
    energy, dumbbells: todayDb===true, quiet: todayQuiet===true,
  }
  const balance=data.settings.todayBalance!==false
  const id=todayId(prefs,time,variation,balance)
  const suggested=buildToday(id,data.history,prepSeconds)!
  const changes=suggested.items.filter(i=>i.adjustment)
  const plan=original && changes.length ? buildToday(id+':base',data.history,prepSeconds)! : suggested
  const est=planEstimate(plan)
  return <section className="card today" aria-label="今日智慧課表">
    <div className="today-head">
      <h2>今日智慧課表</h2>
      <button onClick={()=>setVariation(v=>(v+1)%1000)}>換一套 ↻</button>
    </div>
    <div className="today-row" role="group" aria-label="可用時間">
      {durations.map(n=><button key={n} aria-pressed={prefs.minutes===n} onClick={()=>updateSettings({todayMinutes:n})}>{n} 分</button>)}
    </div>
    <div className="today-row" role="group" aria-label="今天的體力">
      <span>體力</span>
      {energyLabels.map((s,i)=><button key={s} aria-pressed={energy===i} onClick={()=>setEnergy(i as Today['energy'])}>{s}</button>)}
    </div>
    <div className="today-row">
      <button aria-pressed={prefs.dumbbells} onClick={()=>updateSettings({todayDb:!prefs.dumbbells})}>{prefs.dumbbells?'✓ ':''}加入啞鈴</button>
      <button aria-pressed={prefs.quiet} onClick={()=>updateSettings({todayQuiet:!prefs.quiet})}>{prefs.quiet?'✓ ':''}安靜模式</button>
    </div>
    <div className="today-row">
      <button aria-pressed={balance} onClick={()=>updateSettings({todayBalance:!balance})}>
        {balance?'✓ ':''}肌群平衡 · 近 30 天
      </button>
    </div>
    <div className="today-result" aria-live="polite">
      <div><h3>{plan.name}</h3>
        <p>約 {Math.ceil((est.seconds+prepSeconds)/60)} 分鐘 · {plan.items.length} 動作 · {est.sets} 組</p>
        {prefs.quiet && <p>無跳躍 · 靜音 · 無震動</p>}
      </div>
      <div className="today-fig"><ExerciseFigure demo={EX_MAP[plan.items[1].exerciseId].demo}/></div>
    </div>
    <p className="today-why">{plan.description}</p>
    {changes.length>0 && <aside className="adaptive">
      <div><strong>{original?'已保留原目標':'個人化目標'}</strong>
        <button onClick={()=>setOriginal(v=>!v)}>{original?'採用建議':'保留原目標'}</button>
      </div>
      {changes.map(item=>{
        const a=item.adjustment!
        return <p key={item.exerciseId}><b>{EX_MAP[item.exerciseId].name} · {a.from} → {a.to} {item.seconds?'秒':'下'}</b>
          <small>{original?'未套用 · ':''}{a.why}</small></p>
      })}
    </aside>}
    <details>
      <summary>查看課表與休息時間</summary>
      {plan.items.map((it,i)=><div className="today-item" key={it.exerciseId}>
        <span>{EX_MAP[it.exerciseId].name}<small>{it.sets} 組 × {itemTarget(it)}</small></span>
        <small>{i===plan.items.length-1 && it.sets===1?'結束':(i===plan.items.length-1?'組間':'休息')+' '+it.rest+' 秒'}</small>
      </div>)}
      {balance && <p className="muted">依肌群地圖「只看主要」的完整組數，在相同難度、近期訓練量相同的候選動作中，優先安排較少練到的肌群。每個動作取主要肌群的平均組數，差距至少 2 組才調整。</p>}
      <p className="muted">除暖身外，參考近 28 天同動作的實做與難度。連續兩次完整達標且每組都太輕鬆，才考慮增加。疲累時不增加次數或秒數。</p>
      <p className="muted">含準備 {prepSeconds} 秒、休息和換邊。每下估 3 秒，實際時間依速度及換動作調整。</p>
    </details>
    <button className="btn primary block" onClick={()=>navigate('/workout/'+plan.id)}><Icon name="play" size={18}/>開始今日訓練</button>
  </section>
}
