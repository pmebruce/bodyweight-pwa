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
const feet=[1,-1].map(d=>Array.from({length:position.count},(_,i)=>i).filter(i=>position.getY(i)<.11&&position.getX(i)*d>0))
const kit=m.scene.children.find(o=>o.isGroup&&o.children.length===0)
assert(kit)
const source=readFileSync('src/pages/ExerciseDetail.tsx','utf8')
const view=readFileSync('public/movement3d/coach/view.js','utf8')
const ids=Array.from(view.matchAll(/\{id:'(\w+)',target:/g),match=>match[1])
assert.equal(new Set(ids).size,30)
for(const name of ids)assert(source.includes("'"+name+"'"))
function near(a,b,tol,what){assert(Math.abs(a-b)<tol,what+' '+a+' expected '+b)}
for(let id=32;id<62;id++){
 for(const support of [35,42].includes(id)?['Left','Right']:['Left']){
  m.setSupport(support)
  let low=5,ground=0,speed=0,previous,first
  for(let j=0;j<=32;j++){
   const t=j/8
   s.frame(id,t)
   const {p}=s.cpu(id)
   if(!j)first=p.slice()
   for(let k=0;k<p.length;k+=3){
    low=Math.min(low,p[k+1])
    if(previous&&k%39===0)speed=Math.max(speed,Math.hypot(p[k]-previous[k],p[k+1]-previous[k+1],p[k+2]-previous[k+2]))
   }
   if(j===32)assert(p.every((x,k)=>Math.abs(x-first[k])<.00001),'loop '+id)
   if([32,33,34,35,38,40,42,43,47,48,49,50,52,53,54,55,56,57,58,59,60,61].includes(id)){
    const y=Math.min(...feet.flatMap(indices=>indices.map(k=>p[3*k+1])))
    ground=Math.max(ground,Math.abs(y-(id===33?.21:0)))
   }
   for(const side of ['L','R']){
    const wrist=pos(side+'Hand')
    if([32,33,34,40,43,44].includes(id))near(wrist.y,(id===32?.316:id===43?.444:0)+.02365,.003,'hand '+id)
    if([36,37,38].includes(id)){
     const center=wrist.lerp(pos(side+'Fingers'),.72)
     near(center.y,kit.children[0].position.y,.003,'bar y')
     near(center.z,kit.children[0].position.z,.003,'bar z')
    }
   }
   if(id>=48){
    assert.equal(kit.children.length,[48,56,61].includes(id)?1:2)
    for(const db of kit.children){
     const palm=db.name==='both'?pos('LHand').lerp(pos('RHand'),.5):pos(db.name+'Hand')
     assert(db.position.distanceTo(palm)<.11,'grip '+id)
    }
   }
   previous=p.slice()
  }
  console.log(id,support,'minY',low.toFixed(4),'contact',ground.toFixed(4),'step',speed.toFixed(3))
  assert(Number.isFinite(speed)&&low>-.003&&ground<.006,"floor or support "+id)
 }
}
s.frame(0,0)
assert.equal(kit.children.length,0)
// Sample the plate cylinders against torso, head and legs, omitting the
// gripping arms. Use the dimensions of the actual rendered dumbbells.
for(let id=48;id<=61;id++){
 let gap=Infinity
 for(let j=0;j<40;j++){
  s.frame(id,j/10)
  const p=s.cpu(id).p
  for(const db of kit.children){
   const inv=db.quaternion.clone().invert()
   const v=new T.Vector3(),plate=db.children[1]
   const {radiusTop:radius,height}=plate.geometry.parameters
   const center=Math.abs(plate.position.x)
   for(let i=0;i<293216;i+=11){
    if((i>=146176&&i<172384)||(i>=217296&&i<248304))continue
    v.fromArray(p,3*i).sub(db.position).applyQuaternion(inv)
    gap=Math.min(gap,Math.max(Math.abs(Math.abs(v.x)-center)-height/2,Math.hypot(v.y,v.z)-radius))
   }
  }
 }
 console.log(id,'sampled plate gap (mm)',Math.round(gap*1000))
 assert(gap>=0,'plate collision '+id)
}
