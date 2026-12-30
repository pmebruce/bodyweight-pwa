import * as T from '../public/movement3d/assets/three.module.js'
import {GLTFLoader} from '../public/movement3d/assets/GLTFLoader.js'
import {createNaturalRig,loadedPhase} from '../public/movement3d/natural-rig.js'
import {MOTIONS} from '../public/movement3d/motion-library.js'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {rig} from '../public/movement3d/coach/motion.js'
const raw=gunzipSync(Buffer.concat(Array.from({length:10},(_,i)=>readFileSync('public/movement3d/assets/human-0'+i+'.bin'))))
const {scene}=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'')
const body=new T.Group();body.scale.setScalar(1.8/1.680323797);body.add(scene)
const classic=createNaturalRig(body)
const coach=await rig(gunzipSync(Buffer.concat(Array.from({length:17},(_,i)=>readFileSync("public/movement3d/coach/part"+String(i).padStart(2,"0")+".bin")))).buffer)
const V=()=>new T.Vector3()
import {armCirclePhase} from '../public/movement3d/lessons.js'
import {effortTime} from '../public/movement3d/muscle-shape.js'
import assert from 'node:assert/strict'
const joints=Object.fromEntries(coach.body.skeleton.bones.map(b=>[b.name,b]))
const world=b=>b.getWorldPosition(V())
const length=(a,b)=>world(a).distanceTo(world(b))
// Lower bound on error if shoulder and hip anchors are copied unchanged.
// A nonzero gap means a two-link IK solver cannot reach the old endpoint.
const limbs=[]
for(const [letter,side] of [['R','Right'],['L','Left']]){
 for(const [label,src,dst] of [['arm',['Arm','ForeArm','Hand'],['Arm','Elbow','Hand']],['leg',['UpLeg','Leg','Foot'],['Thigh','Knee','Ankle']]]){
 const [a,b,c]=dst.map(k=>joints[letter+k])
 const u=length(a,b),v=length(b,c)
 limbs.push({id:letter+label,src:src.map(k=>classic.bones[side+k]),min:Math.abs(u-v),max:u+v})
 }
}
const rows=[]
for(const [id,meta] of Object.entries(MOTIONS)){
 classic.setExercise(id)
 const phases=['lunge','dbrevlunge'].includes(id)?[0,.5].flatMap(start=>[{a:start+.125,b:start+.23,k:'ecc'},{a:start+.23,b:start+.27,k:'hold'},{a:start+.27,b:start+.375,k:'con'}]):meta.phases
 const row={id,name:meta.name,db:!!meta.db,prop:meta.prop||null,limbs:{}}
 for(let j=0;j<=128;j++){
  const t=j/128,phase=meta.db?loadedPhase(id,t,8):id==='armcircle'?armCirclePhase(t):effortTime(t,phases)
  classic.pose(phase);body.updateMatrixWorld(true)
  for(const l of limbs){
   const [a,,c]=l.src,d=length(a,c)
   assert(Number.isFinite(d))
   const gap=Math.max(0,l.min-d,d-l.max)*1000
   const out=row.limbs[l.id]??={maxMM:0,phase:0}
   if(gap>out.maxMM){out.maxMM=gap;out.phase=t}
  }
 }
 rows.push(row)
}
assert(rows.length===Object.keys(MOTIONS).length&&rows.length>=60)
console.log(JSON.stringify(rows,null,2))
