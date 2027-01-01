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
const {position,normal,skinIndex,skinWeight}=m.body.geometry.attributes
const bind=position.array.slice()
const normals=normal.array.slice(),weights=skinWeight.array.slice()
// Check both sides independently. Only the shared correction is bounded
// here. Knees and loaded palms have their own contact and profile tests.
const watched=new Map()
for(const side of ['L','R']){
 for(const [first,second] of [['Hinge','Arm'],['HipFold','Hem'],['Collar','Arm'],['Roll','Hand'],['Knee','Ankle']]){
  const a=bones.findIndex(b=>b.name===side+first),b=bones.findIndex(b=>b.name===side+second)
  const ids=[]
  for(let i=0;i<position.count;i++)if(skinIndex.getX(i)===a&&skinIndex.getY(i)===b)ids.push(i)
  assert(ids.length>0)
  watched.set(side+first,{ids,peak:0})
 }
}
for(let id=0;id<62;id++){
 for(const t of [0,1,2,3]){
  s.frame(id,t)
  for(const [name,zone] of watched){
   if(id===10&&name.endsWith('Roll'))continue
   for(const i of zone.ids){
    const k=i*3,p=position.array
    const d=Math.hypot(p[k]-bind[k],p[k+1]-bind[k+1],p[k+2]-bind[k+2])
    zone.peak=Math.max(zone.peak,d)
   }
  }
 }
}
for(const [name,{peak}] of watched){
 assert(peak>.0001&&peak<.00601,name+' displacement '+peak)
 console.log(name,(1000*peak).toFixed(2),'mm')
}
// Stale palm or elbow offsets must not leak across a switch or seek.
for(const id of [10,52,0,38,9,59,7]){
 s.frame(id,2)
 const expected=position.array.slice()
 s.frame(52,3);s.frame(10,1);s.frame(0,2);s.frame(id,2)
 assert(position.array.every((v,k)=>v===expected[k]),'switch '+id)
}
s.frame(0,0)
assert(position.array.every((v,k)=>v===bind[k]))
assert(normal.array.every((v,k)=>v===normals[k]))
assert(skinWeight.array.every((v,k)=>v===weights[k]))
