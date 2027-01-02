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
const {skinIndex}=m.body.geometry.attributes
const sides=['L','R'].map(side=>{
 const ids=[]
 for(let i=0;i<skinIndex.count;i++){
  const n=bones[skinIndex.getX(i)].name
  if(n===side+'Roll'||n===side+'Hand')ids.push(3*i)
 }
 return {side,ids,hand:bones.find(b=>b.name===side+'Hand')}
})
const v=new T.Vector3()
for(const id of [36,37,38]){
 let min=Infinity,maxTwist=0
 for(let j=0;j<=64;j++){
  s.frame(id,j/16)
  const p=s.cpu(id).p
  for(const {side,ids,hand} of sides){
   const h=pos(side+'Hand'),axis=h.clone().sub(pos(side+'Elbow')).normalize()
   const cross=new T.Vector3(0,0,1).cross(axis).normalize()
   const q=hand.quaternion
   const twist=2*Math.atan2(Math.abs(hand.position.clone().normalize().dot(q)),Math.abs(q.w))
   maxTwist=Math.max(maxTwist,twist*180/Math.PI)
   // Measure a 10 mm slice of the deformed wrist in the forearm frame.
   let lo=Infinity,hi=-Infinity
   for(const i of ids){
    v.fromArray(p,i).sub(h)
    if(Math.abs(v.dot(axis))>.005)continue
    const x=v.dot(cross)
    lo=Math.min(lo,x);hi=Math.max(hi,x)
   }
   min=Math.min(min,hi-lo)
   const palm=pos(side+'Fingers').sub(h)
   assert(Math.hypot(palm.x,palm.z)<.001&&Math.abs(palm.y-.078)<.002,'grip axis '+id)
  }
 }
 console.log(id,{minWidthMM:1000*min,maxTwist})
 assert(min>.05&&maxTwist<30,'wrist collapse or excessive twist '+id)
}
