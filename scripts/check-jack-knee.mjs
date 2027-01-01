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
const {position,skinWeight}=m.body.geometry.attributes
const original=position.array.slice(),weights=skinWeight.array.slice()
// Sample the posterior silhouette at and either side of each knee.
const bands=[-1,1].map(sign=>[.46,.56,.66].map(y=>{
 const ids=[]
 for(let i=0;i<position.count;i++){
  if(Math.abs(position.getY(i)-y)<.006&&position.getX(i)*sign>0&&position.getZ(i)<-.075)ids.push(i)
 }
 assert(ids.length>0)
 return ids
}))
let worst=0
for(let j=0;j<=80;j++){
 s.frame(24,j/20)
 const p=s.cpu(24).p
 for(const leg of bands){
  const [calf,knee,thigh]=leg.map(ids=>Math.min(...ids.map(i=>p[3*i+2])))
  worst=Math.max(worst,knee-(calf+thigh)/2)
 }
}
console.log('Maximum posterior indentation (mm)',worst*1000)
assert(worst<.026)
// Flexion is measured in the knee frame, not relative to the screen.
// Revisit every exercise from a different pose and check both sides.
const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i])
const bone=n=>bones.find(b=>b.name===n)
const local=new T.Vector3()
for(let id=0;id<32;id++){
 let max=0,min=1
 for(const side of [8,19,21].includes(id)?['Left','Right']:['Left']){
  m.setSupport(side)
  s.frame(id,0)
  const p0=position.array.slice(),w0=skinWeight.array.slice()
  for(let j=0;j<=64;j++){
   s.frame(id,j/16)
   const p=s.cpu(id).p
   for(const [k,leg] of bands.entries()){
    const prefix=k?'L':'R'
    const inverse=bone(prefix+'Patella').matrixWorld.clone().invert()
    const depth=leg.map(ids=>{
     let z=Infinity
     for(const i of ids){
      const value=local.fromArray(p,3*i).applyMatrix4(inverse).z
      z=Math.min(z,value)
      assert.equal(skinWeight.array[i*4]+skinWeight.array[i*4+1],255)
     }
     return z
    })
    const gap=depth[1]-(depth[0]+depth[2])/2
    assert(Number.isFinite(gap))
    max=Math.max(max,gap);min=Math.min(min,gap)
   }
  }
  assert(same(p0,position.array)&&same(w0,skinWeight.array),'loop '+id)
  s.frame(24,0);s.frame(id,0)
  assert(same(p0,position.array)&&same(w0,skinWeight.array),'switch '+id)
 }
 // Deep folds can bring calf and thigh into contact. Use separate
 // limits for these poses and for the more open knee angles.
 const limit=[7,8,23].includes(id)?.067:id===19?.05:id===18?.036:.032
 assert(min>-.01&&max<limit,'posterior contour '+id+' '+min+' '+max)
 console.log(id,Math.round(min*1000),Math.round(max*1000))
}
s.frame(0,0)
assert(same(position.array,original)&&same(skinWeight.array,weights))
