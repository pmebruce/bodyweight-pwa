// Exercise the actual WebGL viewer with Three.js scene traversal and no GPU.
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
import * as T from '../public/movement3d/assets/three.module.js'
const events={},buttons={},nav=Array.from({length:4},()=>({setAttribute(){}})),frames=new Map()
let mesh,cam,serial=0,ready=false
class Display {
 setSize(){}
 render(scene,camera){
  scene.updateMatrixWorld(true)
  if(!camera.parent)camera.updateMatrixWorld(true)
  scene.traverse(o=>{if(o.isSkinnedMesh)mesh=o})
  if(!mesh.skeleton.boneTexture)mesh.skeleton.computeBoneTexture()
  mesh.skeleton.update()
  cam=camera
 }
}
const canvas={width:390,height:420,clientWidth:390,clientHeight:420,getContext:()=>({}),setPointerCapture(){},addEventListener(){}}
Object.assign(globalThis,{
 Display,devicePixelRatio:1,location:new URL('https://example.org/?exercise='+(process.argv[2]||'bridge')),
 requestAnimationFrame:f=>{frames.set(++serial,f);return serial},
 cancelAnimationFrame:i=>frames.delete(i),
 window:{addEventListener:(k,f)=>events[k]=f},parent:{postMessage:m=>{if(m.type==='movement3d-ready')ready=true}},
 document:{hidden:false,addEventListener(){},querySelectorAll:()=>nav,querySelector:k=>k==='canvas'?canvas:(buttons[k]??={})},
 ResizeObserver:class{observe(){}},fetch:async u=>new Response(readFileSync(u))
})
registerHooks({load(url,context,next){
 if(!url.endsWith('/coach/view.js'))return next(url,context)
 return {format:'module',shortCircuit:true,source:readFileSync(new URL(url),'utf8').replace('new T.WebGLRenderer(','new globalThis.Display(')}
}})
await import('../public/movement3d/coach/view.js')
for(let i=0;i<200&&!ready;i++)await delay(25)
assert(ready)
function seek(position){
 events.message({origin:location.origin,source:parent,data:{type:'movement3d-seek',position}})
 const [id,fn]=frames.entries().next().value
 frames.delete(id)
 fn(1000)
 return mesh.skeleton.boneMatrices.slice()
}
for(const phase of [0,.2,.5,.83]){
 nav[0].onclick()
 seek(phase)
 const reference=seek(phase)
 for(const [i,yaw] of [0,.78,Math.PI/2,Math.PI].entries()){
  nav[i].onclick()
  seek(phase)
  const actual=seek(phase)
  const error=Math.max(...actual.map((v,j)=>Math.abs(v-reference[j])))
  assert(error<1e-6,'camera rotated skeleton at phase '+phase+' view '+i+' error '+error)
  const forward=new T.Vector3(0,0,1).applyMatrix4(cam.matrixWorldInverse)
  assert(Math.abs(forward.x+Math.sin(yaw))<1e-6)
 }
 canvas.onpointerdown({pointerId:1,clientX:0,clientY:0})
 canvas.onpointermove({pointerId:1,clientX:80,clientY:43})
 canvas.onpointerup({pointerId:1})
 seek(phase)
 assert.deepEqual(seek(phase),reference)
}
console.log(process.argv[2]||'bridge','pose unchanged across presets and free rotation')
