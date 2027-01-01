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
// The bind mesh assigns the heel of each palm to the Roll/Hand pair.
const {skinIndex}=m.body.geometry.attributes
const zones=new Map()
for(const side of ['L','R'])for(const part of ['Roll','Thumb','Tips','Hand','Fingers']){
 const name=side+part,idx=bones.findIndex(b=>b.name===name),ids=[]
 for(let i=0;i<skinIndex.count;i++)if(skinIndex.getX(i)===idx)ids.push(i)
 assert(ids.length>100,name)
 zones.set(name,ids)
}
s.frame(9,1)
const {position,skinWeight,normal}=m.body.geometry.attributes
const normals=normal.array.slice(),neutral=position.array.slice(),weights=skinWeight.array.slice()
const plank=s.cpu(9).p.slice()
s.frame(10,0)
const anchors=['L','R'].map(side=>pos(side+'Hand'))
let heelGap=0,maxGap=0,maxOffset=0
for(let j=0;j<=64;j++){
 s.frame(10,j/16)
 const p=s.cpu(10).p
 for(const [i,side] of ['L','R'].entries()){
  const hand=pos(side+'Hand'),elbow=pos(side+'Elbow')
  assert(hand.distanceTo(anchors[i])<.0001)
  let heel=Infinity
  for(const k of zones.get(side+'Roll')){
   if(Math.abs(p[3*k+2]-hand.z)<.012)heel=Math.min(heel,p[3*k+1])
  }
  heelGap=Math.max(heelGap,heel)
  maxOffset=Math.max(maxOffset,Math.abs(hand.z-elbow.z))
 }
 for(const [name,ids] of zones){
  let low=Infinity
  for(const i of ids)low=Math.min(low,p[3*i+1])
  assert(low>=0&&low<.002,name+' frame '+j+' height '+low)
  maxGap=Math.max(maxGap,low)
 }
}
assert(heelGap<.002,'palm heel lifted '+heelGap)
assert(maxOffset<.065,'elbow too far behind wrist '+maxOffset)
s.frame(9,1)
assert.deepEqual(s.cpu(9).p,plank)
assert.deepEqual(normal.array,normals)
assert.deepEqual(position.array,neutral)
assert.deepEqual(skinWeight.array,weights)
console.log('Wide push-up, both hands, 65 samples',{heelGap,maxGap,maxOffset})
