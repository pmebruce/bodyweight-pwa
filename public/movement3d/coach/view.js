import {cadence} from './cadence.js'
import {loadModel} from './model.js'
import * as T from '../assets/three.module.js'
import {render} from './raster.js'
import {rig} from './motion.js'
import {stage} from './stage.js'
const due=cadence()
let demo
const $=s=>document.querySelector(s),canvas=$('canvas'),nav=[...document.querySelectorAll('nav button')],angles=[0,.78,Math.PI/2,Math.PI]

function rate(id){
 if(id>=22)return [4,4,3,.5,.4,3,2.4,2,10/3,2][id-22]
 return id===12?2:id===17||id===20?.75:1
}
const targets=['股四頭肌、臀肌','胸大肌','背闊肌','胸大肌','腹直肌','腹直肌','股四頭肌、臀肌','臀大肌','臀大肌','腹部核心','胸大肌','股四頭肌、臀肌','髖屈肌','臀部外側','腹斜肌','腹斜肌','三角肌、內收肌','股四頭肌、臀肌','股四頭肌、臀肌','股四頭肌、臀肌','股四頭肌、臀肌','臀肌、腿後肌','髖屈肌','腿後肌','三角肌、小腿','三角肌','腹斜肌','三角肌、三頭肌','二頭肌','股四頭肌、內收肌','小腿','股四頭肌、臀肌']
let key=['squat','pushup','pullup','kneepush','situp','crunch','wallsit','bridge','singlebridge','plank','widepush','sumosquat','march','sideleg','sidecrunch','hula','stepjack','lunge','sidelunge','bulgarian','revlunge','singlehinge','highknees','buttkick','jack','armcircle','sidebend','punch','uppercut','steptouch','skihop','jumpsquat'].indexOf(new URLSearchParams(location.search).get('exercise')),time=0,speed=1,playing=false
let model,renderer,scene,camera,ctx,orbit,red=true,frame=0,last=0,zoom=1,center=.9,yaw=0,pitch=0,crop=false
const send=(type,position)=>parent.postMessage({type:'movement3d-'+type,position},location.origin)
let report=0
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==parent)return
 const data=e.data
 if(data?.type==='movement3d-control'){
  playing=!!data.playing
  speed=Number.isFinite(data.speed)?data.speed:1
 }else if(data?.type==='movement3d-seek'&&Number.isFinite(data.position)){
  playing=false
  time=4*Math.min(1,Math.max(0,data.position))
 }else return
 last=0
 queue()
})
window.addEventListener('keydown',e=>{if(e.key==='Escape')send('exit')})
let visible=true,dirty=true
function queue(force=true){
 if(force)dirty=true
 if(!frame&&visible&&!document.hidden)frame=requestAnimationFrame(draw)
}
function resumeOrSuspend(){
 last=0
 if(frame)cancelAnimationFrame(frame)
 frame=0
 queue()
}
document.addEventListener('visibilitychange',resumeOrSuspend)
canvas.addEventListener('webglcontextrestored',resumeOrSuspend)
if('IntersectionObserver' in window){
 new IntersectionObserver(entries=>{
  const next=entries[entries.length-1].isIntersecting
  if(next!==visible){visible=next;resumeOrSuspend()}
 }).observe(canvas)
}
function draw(now){
 frame=0;if(!model||!visible||document.hidden)return
 if(playing&&!due(now,dirty)){queue(false);return}
 if(playing&&last)time=(time+Math.min(.2,(now-last)/1000)*speed*rate(key))%4
 last=playing?now:0
 if(playing&&now-report>80){send('progress',time/4);report=now}
 const changed=demo.frame(key,time)
 demo.faceCamera(yaw)
 if(playing)queue(false)
 if(!changed&&!dirty)return
 dirty=false
 const w=canvas.width,h=canvas.height,k=zoom*Math.min(w/[1.27,2.04,1.45,2.02,1.93,1.93,1.29,1.9,2.05,2.22,2.12,1.54,1.5,1.95,1.66,2.12,2.1,1.68,1.67,1.86,1.68,2.35,1.42,1.64,2.05,2.08,1.89,1.47,1.43,1.86,1.54,1.66][key],h/[2.01,1.26,2.57,1.11,1.21,1.02,1.67,1.03,1.39,1.02,1.13,2.02,2.05,2.05,2.05,2.05,2.4,2.04,1.96,2.04,2.04,2.04,2.05,2.05,2.4,2.07,2.35,2.03,2.03,2.02,2.18,2.31][key])
 if(renderer){
  camera.left=-w/2/k;camera.right=-camera.left;camera.top=h/2/k;camera.bottom=-camera.top;camera.updateProjectionMatrix()
  // Keep world-space hand and foot targets fixed while orbiting the camera.
  orbit.rotation.set(-pitch,yaw,0,'YXZ')
  camera.position.y=center*Math.cos(pitch);camera.position.z=4
  renderer.render(scene,camera)
 }else ctx.putImageData(new ImageData(render(demo.cpu(key),w,h,yaw,pitch,k,center,true),w,h),0,0)
}
function ui(){
 nav.forEach((b,i)=>b.setAttribute('aria-pressed',yaw===angles[i]))
 $('#target').textContent=red?'● '+targets[key]+(key===13?'':'　🟠 輔助肌群'):'灰階模式'
 demo?.paint(key,red)
 $('#crop').textContent=crop?'看全身':'局部放大'
 $('#color').textContent=red?'隱藏標色':'顯示標色'
 queue()
}
function size(){
 const scale=Math.min(devicePixelRatio,renderer?1.75:1.05)
 const w=Math.max(1,Math.round(canvas.clientWidth*scale)),h=Math.max(1,Math.round(canvas.clientHeight*scale))
 if(renderer)renderer.setSize(w,h,false);else{canvas.width=w;canvas.height=h}
 queue()
}
function tint(){ui()}
async function start(){
 const buffer=await loadModel()
 const athlete=await rig(buffer)
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true})
 if(gl){
  renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
  scene=new T.Scene();camera=new T.OrthographicCamera(-1,1,1,-1,.01,15)
  orbit=new T.Group();scene.add(athlete.scene,orbit)
  const keyLight=new T.DirectionalLight(0xffffff,1.58);keyLight.position.set(-3,5,5)
  orbit.add(camera,keyLight,new T.AmbientLight(0xffffff,1.94))
 }else ctx=canvas.getContext('2d')
 model=athlete;demo=stage(model)
 const guided=new URLSearchParams(location.search).get('support')
 const button=$('#support')
 let side=guided==='Right'?'Right':'Left'
 function select(){
  button.hidden=![8,19,21].includes(key)
  if(button.hidden)return
  model.setSupport(side)
  button.disabled=!!guided
  button.textContent=(side==='Right'?'右腳':'左腳')+(key===19?'在前':'撐地')
  queue()
 }
 button.onclick=()=>{side=side==='Left'?'Right':'Left';select()}
 select()
 if(key===17){
  const variants=$('#variants')
  variants.hidden=false
  variants.onchange=()=>{
   key=Number(variants.value)
   time=last=0
   send(playing?'progress':'freeze',0)
   select()
   reset()
  }
 }
 $('#load').hidden=true;size();tint();send('ready')
}
function reset(){
 crop=false
 center=[.92,.39,1.24,.35,.48,.31,.73,.32,.54,.25,.32,.9,.9,.9,.9,.9,1.07,.9,.86,.9,.9,.9,.92,.92,1.1,.94,1.06,.9,.9,.9,.97,1.04][key];zoom=1;pitch=key===1?.15:0;yaw=angles[[0,2,2,2,2,2,2,2,2,2,1,0,1,0,0,0,0,1,0,1,1,2,1,2,0,1,0,1,1,0,0,1][key]];ui()
}
nav.forEach((b,i)=>b.onclick=()=>{yaw=angles[i];pitch=0;ui()})
$('#crop').onclick=()=>{crop=!crop;center=crop?[.62,.31,1.88,.28,.42,.33,.58,.32,.42,.25,.34,.66,.82,.8,1.16,1.18,1.15,.64,.71,.64,.64,.81,.82,.65,1.12,1.44,1.38,1.31,1.27,.95,.69,.77][key]:[.92,.39,1.24,.35,.48,.31,.73,.32,.54,.25,.32,.9,.9,.9,.9,.9,1.07,.9,.86,.9,.9,.9,.92,.92,1.1,.94,1.06,.9,.9,.9,.97,1.04][key];zoom=crop?[1.55,1.52,1.48,1.31,1.26,1.26,1.42,1.45,1.34,1.32,1.33,1.42,1.42,1.38,1.42,1.42,1.32,1.32,1.27,1.22,1.32,1.19,1.4,1.4,1.27,1.32,1.35,1.4,1.4,1.18,1.3,1.3][key]:1;pitch=0;ui()}
$('#reset').onclick=reset
$('#color').onclick=()=>{red=!red;tint()}
$('#peak').onclick=()=>{playing=false;time=key>=12&&key!==19&&key!==21&&key!==24&&key!==31?1:2;send('freeze',time/4);ui()}
const pointers=new Map(),clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);ui()}
canvas.onpointermove=e=>{
 let p=pointers.get(e.pointerId);if(!p)return
 if(pointers.size===1){yaw-=(e.clientX-p.clientX)*.012;pitch=clamp(pitch-(e.clientY-p.clientY)*.008,-.86,.86)}
 else {let q=[...pointers.values()].find(o=>o!==p);let dist=a=>Math.max(10,Math.hypot(q.clientX-a.clientX,q.clientY-a.clientY));zoom=clamp(zoom*dist(e)/dist(p),.65,4);center=clamp(center+(e.clientY-p.clientY)/canvas.clientHeight/zoom,.10,2.15)}
 pointers.set(e.pointerId,e);ui()
}
canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>pointers.delete(e.pointerId)
canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.65,4);queue()}
new ResizeObserver(size).observe(canvas);reset()
start().catch(e=>{send('error');console.error(e);$('#load').hidden=false;$('#load').textContent='無法載入，請重新整理。'})
