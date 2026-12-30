import {readFileSync} from 'node:fs'
import {rig} from '../public/movement3d/coach/motion.js'
import {stage} from '../public/movement3d/coach/stage.js'
import {createHash} from 'node:crypto'
import {gunzipSync} from "node:zlib"
import assert from "node:assert/strict"
const buf=gunzipSync(Buffer.concat(Array.from({length:17},(_,i)=>readFileSync("public/movement3d/coach/part"+String(i).padStart(2,"0")+".bin"))))
const model=await rig(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength))
global.gc?.()
const mem=()=>process.memoryUsage().arrayBuffers
const base=mem(),start=performance.now()
const s=stage(model)
s.paint(2,true);s.frame(2,0)
const dt=performance.now()-start
global.gc?.()
if(global.gc)assert(mem()-base<2_000_000,'unexpected software renderer allocation')
console.log('stage bytes',mem()-base,'ms',dt.toFixed(1),'triangles',model.body.geometry.index.count/3)
const hash=createHash('sha256')
for(let i=0;i<3;i++){
 for(const col of [true,false,true]){
 s.paint(i,col);hash.update(model.body.geometry.attributes.color.array)
 for(let j=0;j<=64;j++){s.frame(i,j/16);hash.update(new Uint8Array(model.body.skeleton.boneMatrices.buffer))}
 for(let j of [0,2,3]){s.frame(i,j);let d=s.cpu(i);for(let n of ['p','n','rgb','ix'])hash.update(new Uint8Array(d[n].buffer,d[n].byteOffset,d[n].byteLength))}
 }
}
assert.equal(hash.digest('hex'),'684404ff03f549c211d608e8f0acfa533198841b9260e1997243b3be6c5fa165')
import {cadence} from '../public/movement3d/coach/cadence.js'
for(let i=0;i<3;i++){
 for(const hz of [30,60,90,120]){
  const due=cadence()
  let draws=0,accepted=0
  for(let j=0;j<4*hz;j++){
   const t=j/hz
   if(!due(t*1000,j===0))continue
   accepted++
   if(s.frame(i,t))draws++
   assert.equal(s.frame(i,t),false,'duplicate pose redrawn')
  }
  assert.equal(accepted,4*Math.min(hz,60))
  assert(draws>0&&draws<=accepted)
  assert(due(4000,true)&&due(4001,true),'input must redraw immediately')
  console.log(model.animations[i].name,hz,'Hz',draws,'of',4*hz,'draws')
 }
}
