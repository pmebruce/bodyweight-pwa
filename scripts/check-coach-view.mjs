// Headless fallback with the deployed model, actual viewer and a mock display.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
const events={},buttons={},frames=new Map(),messages=[]
let serial=0,draws=0,observer
const button=()=>({setAttribute(){},addEventListener(k,f){events[k]=f}})
const canvas={...button(),clientWidth:120,clientHeight:180,getContext:k=>k==='2d'?{putImageData(){draws++}}:null}
Object.assign(globalThis,{
 location:new URL("https://example.org/?exercise="+(process.argv[2]||"pullup")),devicePixelRatio:1,
 requestAnimationFrame:f=>{frames.set(++serial,f);return serial},cancelAnimationFrame:k=>frames.delete(k),
 fetch:async u=>new Response(readFileSync(u)),
 ImageData:class{},ResizeObserver:class{observe(){}},
 IntersectionObserver:class{constructor(f){observer=f}observe(){}},
 parent:{postMessage:m=>messages.push(m)},window:button(),
 document:{...button(),hidden:false,querySelector:k=>k==='canvas'?canvas:(buttons[k]??=button()),querySelectorAll:()=>Array.from({length:4},button)}
})
window.IntersectionObserver=IntersectionObserver
await import('../public/movement3d/coach/view.js')
for(let i=0;i<200&&!messages.length;i++)await delay(25)
assert.equal(messages[0]?.type,'movement3d-ready')
function tick(t){
 assert.equal(frames.size,1)
 const [id,fn]=frames.entries().next().value
 frames.delete(id);fn(t)
}
function control(playing){events.message({origin:location.origin,source:parent,data:{type:'movement3d-control',playing}})}
control(true);tick(10)
assert.equal(draws,1)
observer([{isIntersecting:false}]);assert.equal(frames.size,0)
control(true);assert.equal(frames.size,0)
observer([{isIntersecting:true}]);tick(5000);assert.equal(draws,2)
document.hidden=true;events.visibilitychange();assert.equal(frames.size,0)
document.hidden=false;events.visibilitychange();tick(9000)
buttons['#peak'].onclick();tick(9100)
assert.equal(frames.size,0);assert.equal(messages.at(-1).position,['march','sideleg','sidecrunch','hula','stepjack','lunge','sidelunge','revlunge','highknees','buttkick','armcircle','sidebend','punch','uppercut','steptouch','skihop','climber','birddog','bicycle','kickclap','dbhammer','dbrevlunge','dbrenegade','dbfarmer'].includes(process.argv[2])?.25:.5)
buttons['#color'].onclick();tick(9200);assert.equal(draws,5)
buttons['#crop'].onclick();tick(9300);buttons['#reset'].onclick();tick(9400)
assert.equal(buttons['#crop'].textContent,'局部放大')
console.log('Visibility, playback, seek, highlight, crop and reset passed.')
if(process.argv[2]==='singlebridge'){
 const support=buttons['#support']
 assert.equal(support.textContent,'左腳撐地')
 support.onclick();tick(9500)
 assert.equal(support.textContent,'右腳撐地')
 support.onclick();tick(9600)
 assert.equal(support.textContent,'左腳撐地')
}

if(process.argv[2]==='lunge'){
 const list=buttons['#variants']
 for(const [i,id] of [20,21,17].entries()){
  list.value=String(id);list.onchange();tick(9700+i*100)
  assert.equal(buttons['#support'].hidden,id!==21)
  assert.equal(messages.at(-1).position,0)
 }
}
