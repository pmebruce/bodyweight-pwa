// node scripts/bench-coach.mjs public/movement3d/prev public/movement3d/coach
// Use separate Node processes for cold starts, alternating the run order.
// Local file fetches, no Cache API, no network or browser compositing.
import {spawnSync} from 'node:child_process'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {performance} from 'node:perf_hooks'
import assert from 'node:assert/strict'
const [first,second]=process.argv.slice(2)
if(first!=='--trial'){
 assert(first&&second,'supply baseline and candidate coach directories')
 const runs=[[],[]]
 for(let i=0;i<6;i++){
  for(const k of i%2?[1,0]:[0,1]){
   const r=spawnSync(process.execPath,[process.argv[1],'--trial',k?second:first],{encoding:'utf8'})
   if(r.status!==0)throw Error(r.stderr.slice(-800))
   runs[k].push(JSON.parse(r.stdout))
  }
 }
 const summary={}
 for(const key of Object.keys(runs[0][0])){
  summary[key]=runs.map(rows=>{
   const samples=rows.flatMap(row=>row[key]).sort((a,b)=>a-b),n=samples.length
   return {n,median:(samples[(n-1)>>1]+samples[n>>1])/2,p90:samples[Math.ceil(.9*n)-1]}
  })
 }
 console.log(JSON.stringify(summary,null,2))
}else{
 globalThis.fetch=async url=>new Response(await readFile(url))
 const load=name=>import(pathToFileURL(resolve(second,name+'.js')))
 const stats={},now=()=>performance.now()
 const start=now()
 const [{rig},{stage},{render},{loadModel}]=await Promise.all(['motion','stage','raster','model'].map(load))
 const t=now(),buf=await loadModel(),u=now()
 const m=await rig(buf),s=stage(m)
 stats.load=u-t
 stats.build=now()-u
 s.paint(17,true)
 s.frame(17,1)
 stats.toFirstPose=now()-start
 function time(key,fn){
  const begin=now(),a=fn()
  ;(stats[key]??=[]).push(now()-begin)
  return a
 }
 for(const id of [10,19,20,17,52,48,24,9,1,10,19,20,17,52,48,24,9,1]){
  time('paint',()=>s.paint(id,true))
  time('gray',()=>s.paint(id,false))
  time(id===10?'widePress':'switch',()=>s.frame(id,0))
  for(let j=1;j<=60;j++){
   const begin=now()
   s.frame(id,j/15)
   ;(stats.pose??=[]).push(now()-begin)
  }
 }
 for(const id of [17,57,17,57]){
  s.paint(id,true)
  for(let j=0;j<8;j++){
   const begin=now()
   s.frame(id,j/8)
   const g=time('skin'+id,()=>s.cpu(id))
   time('raster',()=>render(g,350,490,1,.03,184,.89))
   ;(stats.software??=[]).push(now()-begin)
  }
 }
 console.log(JSON.stringify(stats))
}
