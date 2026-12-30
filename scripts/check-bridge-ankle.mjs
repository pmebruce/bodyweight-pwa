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
for(const [id,side] of [[7,'L'],[8,'L'],[8,'R']]){
 m.setSupport(side==='R'?'Right':'Left')
 for(const t of [0,1,2,3,4]){
  s.frame(id,t)
  const p=s.cpu(id).p
  for(const leg of id===7?['L','R']:[side]){
   const ankle=pos(leg+'Ankle'),knee=pos(leg+'Knee')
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
   if(t===2)assert(Math.abs(knee.z-ankle.z)<.04)
  }
 }
}
s.frame(0,0)
assert.deepEqual(weights,original)
console.log('Bridge ankle checks passed, original skin weights restored')
