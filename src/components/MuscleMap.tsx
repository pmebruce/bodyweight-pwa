import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MUSCLE_LABEL, TARGETS, type MuscleId } from './figure/anatomy'
import { EXERCISES, EX_MAP } from '../data/exercises'
import { muscleIds, muscleMap } from '../lib/muscleMap'
import { navigate } from '../lib/router'
import type { WorkoutLog } from '../types'

const rear = new Set(['rearDelt','traps','triceps','lats','lowerBack','glutes','hamstrings','calves'])
const lateral = new Set(['delts','obliques','abductors'])
const legend=['0','1–3','4–7','8+']
export default function MuscleMap({history}:{history:WorkoutLog[]}) {
  const [days,setDays]=useState<7|30>(7)
  const [primary,setPrimary]=useState(false)
  const [all,setAll]=useState(false)
  const [selected,setSelected]=useState<MuscleId|null>(null)
  const [failed,setFailed]=useState(false)
  const frame=useRef<HTMLIFrameElement>(null)
  const card=useRef<HTMLElement>(null)
  const rows=useMemo(()=>muscleMap(history,days,primary),[history,days,primary])
  const current=rows.find(r=>r.key===selected)
  const covered=rows.filter(r=>r.total).length
  const low=rows.filter(r=>r.total===rows[rows.length-1].total)
  const send=useCallback((key:MuscleId|null,orient=false)=>{
    const angle=orient && key ? rear.has(key)?'three':lateral.has(key)?'side':'front' : undefined
    const levels=Object.fromEntries(rows.map(r=>[r.key,r.level]))
    frame.current?.contentWindow?.postMessage({type:'training-map',levels,selected:key,angle},location.origin)
  },[rows])
  useEffect(()=>{send(selected)},[selected,send,failed])
  useEffect(()=>{
    const receive=(e:MessageEvent)=>{
      if(e.origin!==location.origin || e.source!==frame.current?.contentWindow)return
      const {type,key}=e.data??{}
      if(type==='movement3d-ready')send(selected,true)
      if(type==='movement3d-error')setFailed(true)
      if(type==='muscle-picked' && muscleIds.includes(key))setSelected(old=>old===key?null:key)
    }
    window.addEventListener('message',receive)
    return ()=>window.removeEventListener('message',receive)
  },[send,selected])
  const choose=(key:MuscleId)=>{
    const next=selected===key?null:key
    setSelected(next)
    send(next,true)
    if(next)card.current?.scrollIntoView({block:'start'})
  }
  const suggestions=current && EXERCISES.filter(ex=>TARGETS[ex.demo].p.includes(current.key))
    .sort((a,b)=>a.difficulty-b.difficulty).slice(0,3)
  return <section className="card chart-card muscle-map" ref={card} aria-label="肌群訓練地圖">
    <div className="chart-head"><h3>肌群訓練地圖</h3>
      <div className="map-range">{([7,30] as const).map(n=>
        <button key={n} aria-pressed={days===n} onClick={()=>setDays(n)}>近 {n} 天</button>)}</div>
    </div>
    <div className="map-options">
      <span>有紀錄 <b>{covered} / {rows.length}</b> 個肌群</span>
      <label><input type="checkbox" checked={primary} onChange={()=>setPrimary(v=>!v)}/>只看主要</label>
    </div>
    {failed ? <button className="btn block" onClick={()=>setFailed(false)}>暫時無法顯示 3D，點此重試</button> :
      <iframe ref={frame} title="可旋轉的肌群地圖" className="map-frame"
        src={import.meta.env.BASE_URL+'movement3d/index.html?exercise=jack&preview=map&hud=0'}
        onLoad={()=>send(selected,true)} onError={()=>setFailed(true)}/>}
    <div className="map-legend">{legend.map((l,i)=><span key={l}><i data-level={i}/>{l} 組</span>)}</div>
    {current ? <div className="map-detail" aria-live="polite">
      <div><strong>{current.name} · {current.total} 組</strong><button onClick={()=>setSelected(null)}>顯示全部</button></div>
      <p>主要 {current.primary} 組{!primary && ' · 輔助 '+current.assist+' 組'}{current.singles>0 && ' · 另有 '+current.singles+' 筆單側'}</p>
      {current.moves.map(m=><button className="map-source" key={m.id} onClick={()=>navigate('/exercise/'+m.id)}>
        <span>{EX_MAP[m.id].name}</span><span>{m.primary?'主要':'輔助'} · {m.sets} 組{m.singles>0 && ' ＋ 單側 '+m.singles} ›</span></button>)}
      {suggestions?.length ? <div className="map-ideas"><b>可練動作</b>{suggestions.map(ex=>
        <button key={ex.id} onClick={()=>navigate('/exercise/'+ex.id)}>{ex.name} ›</button>)}</div>:null}
    </div> : <p className="map-caption">{covered?'點選身體或下方肌群，查看訓練來源。':'這段期間沒有完整組數。點選身體查看可練動作。'}</p>}
    {covered>0 && low.length<rows.length && <div className="map-low">
      <span>{low[0].total?'較少訓練':'尚無完整組數'}</span>
      {low.slice(0,3).map(r=><button key={r.key} onClick={()=>choose(r.key)}>{MUSCLE_LABEL[r.key]}</button>)}
      {low.length>3 && <button onClick={()=>setAll(true)}>等 {low.length} 個</button>}
    </div>}
    <div className="map-ranking">
      {rows.slice(0,all?rows.length:4).map(r=><button key={r.key} aria-pressed={selected===r.key} onClick={()=>choose(r.key)}>
        <span>{r.name}</span>
        <span className="map-track"><i data-level={r.level} style={{width:100*r.total/Math.max(1,rows[0].total)+'%'}}/></span>
        <span>{r.total} 組{r.singles>0 && ' ＋單側 '+r.singles}</span>
      </button>)}
    </div>
    <button className="map-expand" aria-expanded={all} onClick={()=>setAll(v=>!v)}>{all?'收起肌群列表':'查看全部 '+rows.length+' 個肌群'}</button>
    <p className="muted">含今天，依完成日期計算。每組會列入各參與肌群，左右做完才算一組。顏色代表組數，無法判斷疲勞或恢復程度。</p>
  </section>
}
