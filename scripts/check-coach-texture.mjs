import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {rig} from '../public/movement3d/coach/motion.js'
import {stage} from '../public/movement3d/coach/stage.js'
import * as T from '../public/movement3d/assets/three.module.js'
const data=gunzipSync(Buffer.concat(Array.from({length:17},(_,i)=>readFileSync('public/movement3d/coach/part'+String(i).padStart(2,'0')+'.bin'))))
const m=await rig(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
const s=stage(m),bones=m.body.skeleton.bones
// Three.js replaces the matrix array when preparing the first WebGL draw.
const skeleton=m.body.skeleton
s.frame(12,0)
const used=bones.length*16
skeleton.computeBoneTexture()
assert(skeleton.boneMatrices.length>used)
assert.equal(s.frame(12,0),false)
assert.equal(s.frame(12,.25),true)
for(let id=0;id<62;id++){
 let changes=0
 for(let i=0;i<=120;i++){
  const t=i/30
  const before=skeleton.boneMatrices.slice(0,used)
  const redraw=s.frame(id,t)
  const after=skeleton.boneTexture.image.data
  const moved=before.some((value,k)=>value!==after[k])
  if(i)assert.equal(redraw,moved)
  if(i&&moved)changes++
  assert.equal(s.frame(id,t),false,'duplicate pose '+id)
 }
 assert(changes>0,'frozen exercise '+id)
 console.log(id,changes,'changed frames')
}
