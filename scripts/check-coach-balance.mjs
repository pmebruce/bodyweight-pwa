import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {rig} from '../public/movement3d/coach/motion.js'
import {stage} from '../public/movement3d/coach/stage.js'
import * as T from '../public/movement3d/assets/three.module.js'
const data=gunzipSync(Buffer.concat(Array.from({length:17},(_,i)=>readFileSync('public/movement3d/coach/part'+String(i).padStart(2,'0')+'.bin'))))
const m=await rig(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
const s=stage(m),bones=m.body.skeleton.bones
const pos=name=>bones.find(b=>b.name===name).getWorldPosition(new T.Vector3())
const {position}=m.body.geometry.attributes
const feet=['L','R'].map((_,j)=>Array.from({length:position.count},(_,i)=>i)
 .filter(i=>position.getY(i)<.1&&Math.sign(position.getX(i))===(j?-1:1)))
const angle=(side)=>pos(side+'Thigh').sub(pos(side+'Knee')).angleTo(pos(side+'Ankle').sub(pos(side+'Knee')))*180/Math.PI
for(const id of [17,18,19,20,21]){
 for(const side of id===19||id===21?['L','R']:['L']){
  m.setSupport(side==='L'?'Left':'Right')
  let first,last,jump=0,low=1,drift=0,gap=1,ground=0,anchors
  s.paint(id,true)
  for(let j=0;j<=128;j++){
   s.frame(id,j/32)
   const p=s.cpu(id).p
   if(!j){first=p.slice();anchors=['L','R'].map(x=>pos(x+'Ankle'))}
   const stance=j<64?'L':'R'
   const lead=id===19||id===21?side:id===18?stance:stance==='L'?'R':'L'
   const rear=lead==='L'?'R':'L'
   for(const [k,name] of ['L','R'].entries()){
    const foot=pos(name+'Ankle')
    if(id===18||id===19||id===21&&name===lead||id===20&&name===lead)
     drift=Math.max(drift,foot.distanceTo(anchors[k]))
    if(id===21&&name!==lead||id===17&&name===lead||id===20&&name===rear)continue
    const y=Math.min(...feet[k].map(i=>p[i*3+1]))
    ground=Math.max(ground,Math.abs(y-(id===19&&name!==lead?.33:0)))
   }
   for(let i=0;i<position.count*3;i+=3){
    low=Math.min(low,p[i+1])
    if(id===19&&p[i+2]<-.43)gap=Math.min(gap,p[i+1]-.33)
    if(last)jump=Math.max(jump,Math.abs(last[i]-p[i]),Math.abs(last[i+1]-p[i+1]),Math.abs(last[i+2]-p[i+2]))
   }
   if(id===19){
    // A planted ankle alone cannot catch the rear knee swinging sideways.
    const hip=pos(rear+'Thigh'),knee=pos(rear+'Knee'),ankle=pos(rear+'Ankle')
    assert(knee.x>=Math.min(hip.x,ankle.x)-.005&&knee.x<=Math.max(hip.x,ankle.x)+.005,
     'rear knee outside stance '+side+' frame '+j)
    if(j===64)assert(knee.y<.22&&knee.z>ankle.z,'rear knee should descend')
   }
   if(j===128)assert.deepEqual(p,first)
   if(id===21&&j===64)assert(pos(rear+'Ankle').z<-.90&&pos('Head').z>.42)
   if(id===19?j===64:(j===32||j===96)&&id!==21){
    if(id===17||id===20){
     assert(Math.abs(angle(lead)-90)<8&&Math.abs(angle(rear)-90)<8)
     assert(Math.abs(pos(lead+'Ankle').y-.105)<.001)
    }
    if(id===18)assert(angle(rear)>160&&angle(lead)<100)
    if(id===19)assert(angle(lead)<95)
    assert(pos('Pelvis').y<.62)
   }
   last=p.slice()
  }
  assert(low>=0&&ground<.004&&drift<.001&&jump<.105,id+' '+side+' contact or step')
  if(id===19)assert(gap>=0&&gap<.003)
  console.log(id,side,{low,drift,jump,ground,gap})
 }
}
// Only test lateral tracking under load. The swinging leg may move
// freely while stepping out or returning to the starting stance.
for(const id of [17,20,57]){
 let samples=0
 for(let j=0;j<=256;j++){
  s.frame(id,j/64)
  const rear=j%256<128?'L':'R'
  const knee=pos(rear+'Knee'),ankle=pos(rear+'Ankle')
  if(knee.y>=.33)continue
  samples++
  const outward=(knee.x-ankle.x)*(rear==='L'?1:-1)
  assert(outward<.005&&outward>-.025,'rear knee tracking '+id+' '+j)
 }
 assert(samples>32)
 console.log(id,'loaded rear knee samples',samples)
}
