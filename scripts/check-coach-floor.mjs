import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {rig} from '../public/movement3d/coach/motion.js'
import {stage} from '../public/movement3d/coach/stage.js'
import * as T from '../public/movement3d/assets/three.module.js'
const data=gunzipSync(Buffer.concat(Array.from({length:17},(_,i)=>readFileSync('public/movement3d/coach/part'+String(i).padStart(2,'0')+'.bin'))))
const m=await rig(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
const s=stage(m),bones=m.body.skeleton.bones
const xyz=name=>bones.find(b=>b.name===name).getWorldPosition(new T.Vector3())
for(const id of [3,4,5,6]){
 const n=m.body.geometry.attributes.position.count*3
 let start,last,step=0,minY=Infinity,drift=0,maxY=-Infinity,wallGap=0
 const points=()=> (id===3?['RHand','LHand','RKnee','LKnee']:['RAnkle','LAnkle','RThigh','LThigh']).map(xyz)
 s.paint(id,true)
 const anchors=[],h=[]
 for(let j=0;j<=64;j++){
  s.frame(id,j/16)
  const p=s.cpu(id).p.subarray(0,n)
  h.push(xyz('Chest').y)
  if(!j){start=p.slice();anchors.push(...points())}
  points().forEach((v,i)=>drift=Math.max(drift,v.distanceTo(anchors[i])))
  let rear=Infinity
  for(let k=0;k<n;k+=3){
   minY=Math.min(minY,p[k+1])
   maxY=Math.max(maxY,p[k+1])
   rear=Math.min(rear,p[k+2])
   if(last)step=Math.max(step,Math.hypot(p[k]-last[k],p[k+1]-last[k+1],p[k+2]-last[k+2]))
  }
  if(id===6)wallGap=Math.max(wallGap,Math.abs(rear+.361))
  if(j===64)assert.deepEqual(p,start)
  last=p.slice()
 }
 const lift=h[32]-h[0]
 console.log({id,lift,step,minY,drift,wallGap})
 assert(minY>=0&&minY<.005&&Number.isFinite(maxY))
 assert(drift<.001&&step<.10)
 if(id===3)assert(lift<-.14)
 if(id===4)assert(lift>.31)
 if(id===5)assert(lift>.045&&lift<.18)
 if(id===6){
  assert(wallGap<.005)
  for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI,0]){
   s.faceCamera(yaw)
   assert.equal(s.wall.visible,Math.abs(yaw)<=Math.PI/2)
  }
  for(const side of ['R','L']){
   const knee=xyz(side+'Knee')
   const angle=xyz(side+'Thigh').sub(knee).angleTo(xyz(side+'Ankle').sub(knee))
   assert(Math.abs(angle-Math.PI/2)<.11)
  }
 }
 s.paint(id,false)
 const colors=m.body.geometry.attributes.color.array
 for(let k=0;k<colors.length;k+=4)assert(colors[k]===colors[k+1]&&colors[k]===colors[k+2])
}
