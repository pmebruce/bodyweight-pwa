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
const angle=(a,b,c)=>pos(a).sub(pos(b)).angleTo(pos(c).sub(pos(b)))*180/Math.PI
for(const [id,side] of [[7,'L'],[8,'L'],[8,'R'],[9,'L'],[10,'L'],[11,'L']]){
 m.setSupport(side==='R'?'Right':'Left')
 const names=id===8?[side+'Ankle']:['RAnkle','LAnkle']
 if(id===7||id===8)names.push('RArm','LArm')
 if(id===9)names.push('RElbow','LElbow')
 if(id!==11)names.push('RHand','LHand')
 let start,last,step=0,minY=Infinity,drift=0,anchors,hip0,arm0
 s.paint(id,true)
 for(let j=0;j<=64;j++){
  s.frame(id,j/16)
  const p=s.cpu(id).p
  if(!j){start=p.slice();anchors=names.map(pos);hip0=pos('Pelvis').y;arm0=pos('RArm').y}
  names.forEach((key,i)=>drift=Math.max(drift,pos(key).distanceTo(anchors[i])))
  for(let k=0;k<p.length;k+=3){
   minY=Math.min(minY,p[k+1])
   if(last)step=Math.max(step,Math.hypot(p[k]-last[k],p[k+1]-last[k+1],p[k+2]-last[k+2]))
  }
  if(id===8)assert(pos((side==='R'?'L':'R')+'Ankle').y>.5)
  if(id===9)assert(Math.abs(pos('RElbow').z-pos('RArm').z)<.002)
  if(j===32){
   if(id<9){
    const alignment=angle(side+'Arm',side+'Thigh',side+'Knee')
    const sidePoint=k=>pos(side+k).setX(0)
    const sagittal=sidePoint('Arm').sub(sidePoint('Thigh')).angleTo(sidePoint('Knee').sub(sidePoint('Thigh')))*180/Math.PI
    assert(sagittal>172)
    console.log('bridge alignment',alignment)
    assert(alignment>162&&pos('Pelvis').y-hip0>.20)
   }
   if(id===10)assert(arm0-pos('RArm').y>.19&&Math.abs(pos('RHand').x)>.36)
   if(id===11)for(const k of ['L','R']){
    const diff=pos(k+'Knee').sub(pos(k+'Ankle'))
    assert(hip0-pos('Pelvis').y>.34&&Math.abs(Math.atan2(Math.abs(diff.x),diff.z)-.49)<.1)
   }
  }
  if(j===64)assert.deepEqual(p,start)
  last=p.slice()
 }
 console.log({id,side,minY,step,drift})
 assert(minY>=0&&minY<.005&&step<.1&&drift<.001)
 s.paint(id,false)
 const color=m.body.geometry.attributes.color.array
 for(let i=0;i<color.length;i+=4)assert(color[i]===color[i+1]&&color[i]===color[i+2])
}
