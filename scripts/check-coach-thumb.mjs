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
// Check the skinned surface, including both thumbs and both bridge supports.
const {skinIndex}=m.body.geometry.attributes
const thumbs=['L','R'].map(side=>{
 const bone=bones.findIndex(b=>b.name===side+'Thumb')
 const ids=[]
 for(let i=0;i<skinIndex.count;i++)if(skinIndex.getX(i)===bone)ids.push(i)
 assert(ids.length>100)
 return {side,ids}
})
for(const id of [9,3,7,8,10,1]){
 for(const support of id===8?['Left','Right']:['Left']){
  m.setSupport(support)
  for(let j=0;j<=16;j++){
   s.frame(id,j/4)
   const p=s.cpu(id).p
   for(const {side,ids} of thumbs){
    const wrist=pos(side+'Hand'),base=pos(side+'Thumb')
    const forward=pos(side+'Tips').sub(wrist).normalize()
    const delta=new T.Vector3(),tip=new T.Vector3()
    let low=Infinity
    for(const i of ids){
     delta.fromArray(p,i*3)
     low=Math.min(low,delta.y)
     delta.sub(base)
     if(delta.lengthSq()>tip.lengthSq())tip.copy(delta)
    }
    const tag=id+' '+side+' frame '+j
    assert(tip.dot(forward)>.06,tag+' thumb points behind the palm')
    assert((side==='L'?-1:1)*tip.x>.02,tag+' thumb on wrong side')
    assert(low>=-.0001&&low<.002,tag+' thumb height '+low)
   }
  }
  console.log(id,support,'both thumbs passed')
 }
}
