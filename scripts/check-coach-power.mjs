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
for(let id=27;id<=31;id++){
 let low=1,contact=0,air=0,step=0,last,first,peak
 for(let j=0;j<=160;j++){
  const f=j/160,beat=id===31?f:f*2%1
  s.frame(id,4*f)
  const p=s.cpu(id).p
  if(id<=28){
   const active=f<.5?'L':'R',guard=f<.5?'R':'L'
   assert(pos(guard+'Hand').distanceTo(pos('Head'))<.29)
   if(beat===.5){
    const reach=pos(active+'Hand').distanceTo(pos(active+'Arm'))
    assert(id===27?reach>.48&&reach<.5:reach>.32&&reach<.37)
   }
   if(id===28&&beat===.25)assert(pos(active+'Hand').y<1.1)
  }
  if(id===29){
   const span=pos('LHand').distanceTo(pos('RHand'))
   if(beat===0)assert(span<.11)
   if(beat===.5)assert(span>1.2)
  }
  if(id===30)assert(Math.abs(pos('LAnkle').x-pos('RAnkle').x-.186)<.001)
  if(id===31&&j===0)assert(pos('Pelvis').y<.56)
  if(!j)first=p.slice()
  const y=feet.map(indices=>Math.min(...indices.map(i=>p[i*3+1])))
  air=Math.max(air,Math.min(...y))
  for(const [k,sign] of [1,-1].entries()){
   const side=f<.5?1:-1
   const support=id<29|| (id===29?(side===sign?beat<=.51||beat>=.95:beat<=.05||beat>=.49):Math.abs(beat-.5)>=(id===30?.26:.146))
   if(support)contact=Math.max(contact,Math.abs(y[k]))
  }
  for(let i=0;i<position.count*3;i++){
   if(i%3===1)low=Math.min(low,p[i])
   if(last&&Math.abs(last[i]-p[i])>step){step=Math.abs(last[i]-p[i]);peak=[j,Math.floor(i/3)]}
   if(j===160&&Math.abs(first[i]-p[i])>.00001)assert.fail('cycle '+id)
  }
  last=p.slice()
 }
 assert(low>-.001&&contact<.003,'ground '+id+' '+contact)
 assert(id<=29?air<.003:air>(id===30?.08:.16))
 assert(step<.055,'discontinuous mesh '+id)
 console.log({id,low,contact,air,step,peak})
}
