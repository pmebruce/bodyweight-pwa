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
for(let id=22;id<=26;id++){
 let ground=0,low=1,air=0,jump=0,last,first,anchors,drift=0
 for(let j=0;j<=160;j++){
  s.frame(id,j/40)
  const p=s.cpu(id).p
  if(j===40){
   if(id===22)assert(pos('RKnee').y>pos('Pelvis').y-.1)
   if(id===23)assert(pos('RAnkle').y>.65&&pos('RAnkle').z<-.26)
   if(id===26)assert(pos('RHand').y>1.75&&pos('RHand').x>0)
  }
  if(id===24&&j===80)assert(pos('LHand').y>1.8&&pos('LAnkle').x>.35)
  if(id===25&&j===0)assert(pos('LHand').x>.6)
  const y=feet.map(indices=>Math.min(...indices.map(i=>p[i*3+1])))
  const f=j/160,beat=f*2%1
  if(!j){first=p.slice();anchors=['L','R'].map(x=>pos(x+'Ankle'))}
  for(let k=0;k<2;k++){
   if(id>=25)drift=Math.max(drift,pos((k?'R':'L')+'Ankle').distanceTo(anchors[k]))
   const planted=id<24?(k?-1:1)*Math.sin(2*Math.PI*f)>=.45:id!==24||Math.abs(beat-.5)>=.31
   if(planted)ground=Math.max(ground,Math.abs(y[k]))
  }
  air=Math.max(air,Math.min(...y))
  for(let i=0;i<position.count*3;i+=3){
   low=Math.min(low,p[i+1])
   if(last)jump=Math.max(jump,Math.abs(p[i]-last[i]),Math.abs(p[i+1]-last[i+1]),Math.abs(p[i+2]-last[i+2]))
   if(j===160)for(let k=i;k<i+3;k++)if(Math.abs(first[k]-p[k])>.00001)assert.fail('cycle '+id)
  }
  last=p.slice()
 }
 assert(low>=-.001&&ground<.003&&drift<.0001,'foot placement '+id)
 assert(id<25?air>.05:air<.003,'flight '+id)
 assert(jump<[.035,.045,.06,.12,.21][id-22],'pose step '+id)
 console.log({id,ground,air,jump,low,drift})
}
