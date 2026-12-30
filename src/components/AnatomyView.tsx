import { atlasDetails } from './atlasDetails'
import { useState, type ReactNode } from 'react'
import './anatomy-view.css'

const data=[
['深蹲','squat','SQUAT',[['股四頭肌',47,56,'大腿前側','下蹲時控制膝蓋彎曲的速度，起身時幫助膝蓋伸直。'],['臀大肌',86,61,'臀部後側','從蹲低的位置起身時，臀大肌幫助髖關節伸展，讓軀幹和大腿重新靠近直線。']],['下蹲','髖和膝一起彎曲，觀察腳跟是否穩定貼地。','起身','看髖部和肩膀是否一起上升。','側面看髖膝如何配合，再轉到正面看膝蓋與腳尖的方向。','腹部與背部肌群協助穩住軀幹。','腳跟離地時，先減少下蹲深度，觀察腳掌能否保持貼地。']],
['伏地挺身','pushup','PUSH-UP',[['胸大肌',28,54,'前胸','雙手固定在地面，推起時胸大肌帶動上臂向身體中線靠攏。'],['肱三頭肌',46,36,'上臂後側','下降時協助控制手肘彎曲，推起時伸直手肘。']],['下降','屈肘讓胸口靠近地面，頭、軀幹和腿一起移動。','推起','手掌推地，觀察胸口和骨盆能否一起上升。','從側面看肩、髖和腳踝，再用斜側面看手肘路徑。','前三角肌協助推起，腹部和臀部幫助維持軀幹位置。','若胸先抬起、腰還留在下方，可改用較高的穩固支撐面練習。']],
['引體向上','pullup','PULL-UP',[['背闊肌',58,29,'背部兩側','向上拉時，背闊肌幫助上臂向軀幹靠近。從背面看兩側腋下到腰部的走向。'],['前臂肌群',21,19,'前臂','握住單槓時，前臂的屈指肌群協助維持握力。圖中編號標出前臂區域。']],['拉起','觀察上臂向身體兩側靠近，手肘逐漸彎曲。','回落','控制手肘逐漸伸直，留意身體是否前後擺動。','自由旋轉到背面看上臂路徑，轉回正面看屈肘。','肱二頭肌參與屈肘，位於上臂前側，背面圖看不清楚。腹部協助減少擺動。','若需甩腿才能拉起，可先用輔助方式減輕負荷。']]] as const

export default function AnatomyView({ id, children, coach }: { id: string; coach?: ReactNode; children: ReactNode }) {
  const [mode, setMode] = useState(coach && new URLSearchParams(window.location.search).get('coach') === '1' ? 'coach' : 'classic')
  const open = mode === 'atlas'
  const [selected, select] = useState(0)
  const [zoom, setZoom] = useState(false)
  const extra = atlasDetails(id)
  const entry = extra?.entry ?? data.find(row => row[1] === id)
  if (!entry) return children
  const [title, , , muscles, tips] = entry
  const [name, x, y, location, description] = muscles[selected]
  const close = extra && Math.hypot(muscles[0][1]-muscles[1][1], muscles[0][2]-muscles[1][2]) < 17
  const pick = (index: number) => { select(index); setZoom(false) }
  return <>
    <div className="atlas-switch" role="group" aria-label="示範模式">
      <button aria-pressed={mode === 'classic'} onClick={() => setMode('classic')}>3D 示範</button>
      {coach && <button aria-pressed={mode === 'coach'} onClick={() => setMode('coach')}>新教練</button>}
      <button aria-pressed={open} onClick={() => setMode('atlas')}>肌肉圖解</button>
    </div>
    {mode === 'coach' ? coach : !open ? children : <section className="atlas-sheet">
      <div className="atlas-stage">
        <div className="atlas-plate" style={{ aspectRatio: id === 'pullup' ? '3 / 4' : id === 'pushup' ? '3 / 2' : '1',
          maxWidth: id === 'pullup' ? 'min(33svh,340px)' : id === 'pushup' ? '560px' : 'min(44svh,440px)',
          transform: zoom ? `translate(${(50-x)*2}%,${(50-y)*2}%) scale(2)` : undefined }}>
          <div style={{position:'absolute',inset:0,overflow:'hidden',clipPath:id==='dbtricep'?'inset(0 0 4% 0)':id==='sumosquat'?'inset(0 0 1% 0)':id==='inclinepush'?'inset(0 0 0 1%)':undefined}}>
            <img src={import.meta.env.BASE_URL + 'atlas/' + (extra ? 'plate'+extra.sheet : id) + '.webp'}
              style={extra ? {width:'300%', height:'200%', maxWidth:'none', position:'absolute',
                left: -100*(extra.cell%3)+'%', top: extra.cell>=3 ? '-100%' : 0} : undefined}
              alt={title+'肌群位置示意圖'} />
          </div>
          {!zoom && muscles.map(([m,left,top],k) => {
            const offset = close ? (left < muscles[1-k][1] || (left===muscles[1-k][1] && k===0) ? -12 : 12) : 0
            return <button key={m} className="atlas-pin" style={{ left:(left+offset)+'%', top:top+'%' }}
              aria-label={m} aria-pressed={selected===k} onClick={()=>pick(k)}><span>{k+1}</span></button>
          })}
          {!zoom && close && <svg viewBox="0 0 100 100" aria-hidden="true" style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}>
            {muscles.map(([m,left,top],k) => {
              const sign = left < muscles[1-k][1] || (left===muscles[1-k][1] && k===0) ? -1 : 1
              const color = selected === k ? '#bc321e' : '#1d3631'
              return <g key={m}>
                <path d={`M${left} ${top}h${7*sign}`} stroke="white" strokeWidth="1.3" />
                <path d={`M${left} ${top}h${7*sign}`} stroke={color} strokeWidth=".65" />
                <circle cx={left} cy={top} r="1.25" fill={color} stroke="white" strokeWidth=".45" />
              </g>
            })}
          </svg>}
        </div>
      </div>
      <div className="atlas-keys">
        {muscles.map(([m],k)=><button key={m} aria-pressed={selected===k} onClick={()=>pick(k)}>{k+1} {m}</button>)}
      </div>
      <div className="atlas-copy" aria-live="polite">
        <div><strong>{name}</strong><button onClick={()=>setZoom(!zoom)}>{zoom?'還原全圖':'局部放大'}</button></div>
        <p>{location} · {description}</p>
        <details><summary>動作觀察與常見代償</summary>
          {[0,2].map(k=><p key={k}><b>{tips[k]}</b>　{tips[k+1]}</p>)}
          <p><b>配合肌群</b>　{tips[5]}</p><p><b>常見代償</b>　{tips[6]}</p>
        </details>
        <p>{tips[4]}</p>
        <small>編號標示觀察區域，紅色只顯示部分肌群。AI 插圖僅示意位置，未經解剖專家審校，色彩不代表實測出力。</small>
      </div>
    </section>}
  </>
}
