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
const vertices=[]
for(let i=0;i<skinIndex.count;i++){
 const name=bones[skinIndex.getX(i)].name
 if(/^[LR](Roll|Hand|Fingers|Thumb|Tips|Distal)$/.test(name))vertices.push([i*3,name])
}
assert(vertices.length>0)
for(const id of [10,18,0]){
 s.frame(id,1)
 const before=s.cpu(id).p.slice()
 for(let step=0;step<=32;step++){
  s.frame(11,step/8)
  const p=s.cpu(11).p
  const d={},span={L:0,R:0},hands={L:pos('LHand'),R:pos('RHand')}
  for(const [i,name] of vertices){
   const side=name[0],x=p[i]*(side==='L'?1:-1)
   d[name]=Math.min(d[name]??Infinity,x)
   if(name.endsWith('Tips'))span[side]=Math.max(span[side],hands[side].distanceTo(new T.Vector3().fromArray(p,i)))
  }
  for(const x of Object.values(d))assert(x>=0,'hand crossed the midline')
  for(const side of ['L','R']){
   assert(d[side+'Tips']<.0025,'fingertips separated')
   assert(d[side+'Thumb']>0,'thumb overlap')
   assert(span[side]>.17&&span[side]<.185,'unexpected hand length')
  }
 }
 s.frame(id,1)
 const after=s.cpu(id).p
 let delta=0
 for(let i=0;i<after.length;i++)delta=Math.max(delta,Math.abs(before[i]-after[i]))
 assert(delta<1e-6,`pose leaked into exercise ${id}`)
}
// All authored and procedural poses must preserve the same wrist-to-knuckle
// length. Test the actual skin in clasp and diamond poses as well.
for(let id=0;id<62;id++){
 for(let j=0;j<=8;j++){
  s.frame(id,j/2)
  for(const side of ['L','R']){
   const reach=pos(side+'Hand').distanceTo(pos(side+'Fingers'))
   assert(reach>.076&&reach<.079,'palm length '+id+' '+reach)
  }
  if(id!==44&&id!==18)continue
  const p=s.cpu(id).p
  // The torso translates and rolls during a lateral lunge.
  const origin=id===18?pos('Chest'):new T.Vector3()
  const axis=new T.Vector3(1,0,0)
  if(id===18)axis.applyQuaternion(bones.find(b=>b.name==='Chest').getWorldQuaternion(new T.Quaternion()))
  const vertex=new T.Vector3()
  for(const [i,name] of vertices){
   const x=vertex.fromArray(p,i).sub(origin).dot(axis)*(name[0]==='L'?1:-1)
   assert(x>=0,'hand overlap '+id+' '+name)
  }
 }
}
