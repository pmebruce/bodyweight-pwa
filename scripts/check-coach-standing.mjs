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
const weights=m.body.geometry.attributes.skinWeight.array
const original=weights.slice()
const {position,skinIndex}=m.body.geometry.attributes
for(let id=12;id<=16;id++){
 s.paint(id,true)
 let first,prev,drift=0,jump=0,floor=0,seam=0
 const feet={}
 for(let j=0;j<=128;j++){
  s.frame(id,j/32)
  const p=s.cpu(id).p
  if(!j)first=p.slice()
  let low=Infinity
  for(let k=0;k<p.length;k++){
   if(k%3===1)low=Math.min(low,p[k])
   if(prev)jump=Math.max(jump,Math.abs(prev[k]-p[k]))
   if(j===128)seam=Math.max(seam,Math.abs(first[k]-p[k]))
  }
  floor=Math.max(floor,Math.abs(low))
  prev=p.slice()
  const support=j<64?'L':'R',active=j<64?'R':'L'
  for(const leg of ['L','R']){
   const ankle=pos(leg+'Ankle')
   if(!j)feet[leg]=ankle
   if(leg===support||id===15)drift=Math.max(drift,feet[leg].distanceTo(ankle))
   if(j%16)continue
   const index=bones.findIndex(b=>b.name===leg+'Knee')
   const matrix=new T.Matrix4().fromArray(m.body.skeleton.boneMatrices,index*16)
   let maxError=0,count=0
   // Compare lower calf vertices with their shin transform above the ankle blend.
   const a=new T.Vector3(),b=new T.Vector3()
   for(let i=0;i<position.count;i++){
    const y=position.getY(i)
    if(y<.16||y>.23||skinIndex.getX(i)!==index)continue
    count++
    maxError=Math.max(maxError,a.fromBufferAttribute(position,i).applyMatrix4(matrix).distanceTo(b.fromArray(p,3*i)))
   }
   assert(count>100)
   assert(maxError<.001,leg+' lower calf drift (mm) '+maxError*1000)
  }
  if(j===32||j===96){
   const foot=pos(active+'Ankle'),hand=pos(support+'Hand')
   if(id===12)assert(foot.y>.39&&hand.z>pos(active+'Hand').z)
   if(id===13)assert(Math.abs(foot.x)>.42&&foot.y>.2)
   if(id===14)assert(pos(active+'Elbow').distanceTo(pos(active+'Knee'))<.42)
   if(id===15)assert(Math.abs(pos('Pelvis').x)>.08)
   if(id===16)assert(hand.y>pos('Head').y&&Math.abs(foot.x)>.35)
  }
 }
 console.log(id,{drift,jump,floor,seam})
 assert(drift<.001&&floor<.005&&seam<.0001&&jump<.115)
}
s.frame(0,0)
assert.deepEqual(weights,original)
