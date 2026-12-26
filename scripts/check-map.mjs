import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { build } from 'esbuild'
const {outputFiles}=await build({stdin:{contents:"export * from './src/lib/muscleMap'",resolveDir:process.cwd()},bundle:true,write:false,format:'esm'})
const {muscleMap}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const today=new Date()
const log=(age,exerciseId,sets,details)=>{
  const d=new Date(today)
  d.setDate(d.getDate()-age)
  return {id:age+exerciseId,planName:'測試訓練',startedAt:+d-45000,finishedAt:+d,totalSeconds:45,kcal:6,sets,completed:true,exercises:[{exerciseId,sets,details,reps:10*sets,seconds:45}]}
}
const history=[log(0,'pushup',8),log(1,'squat',5),log(6,'pullup',2),log(7,'pushup',4),log(29,'bridge',2),log(30,'bridge',9),
  log(2,'singlecalf',1,[{set:1,side:'左',actual:8},{set:1,side:'右',actual:6},{set:2,side:'左',actual:4}]),
  log(3,'crunch',1,[{actual:0}])]
const row=(key,days=7,primary=false)=>muscleMap(history,days,primary,today).find(r=>r.key===key)
assert.equal(row('chest').total,8)
assert.equal(row('chest',30).total,12)
assert.equal(row('glutes',30,true).total,7)
assert.equal(row('abs',7,true).total,0)
assert.equal(row('abs').assist,8)
assert.equal(row('calves').total,1)
assert.equal(row('calves').singles,1)
assert.equal(muscleMap([log(1,'singlecalf',1,[{set:1,side:'右',actual:6},{set:1,side:'左',actual:8}])],7,false,today).find(r=>r.key==='calves').total,1)
assert.equal(muscleMap([],7,false).length,19)
console.log('PASS time windows, roles, paired and zero reps')
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:390,height:844},colorScheme:'dark',isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,350))})
 await page.addInitScript(h=>{
   if(window.top===window)localStorage.setItem('bwfit:data:v1',JSON.stringify({version:1,history:h,settings:{onboarded:true}}))
 },history)
 await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/bodyweight-pwa/#/history')
 const map=page.locator('.muscle-map'),frame=page.frameLocator('.map-frame')
 await map.evaluate(m=>m.scrollIntoView())
 await frame.locator('#loading[hidden]').waitFor({state:'attached',timeout:45000})
 await frame.getByText('背面',{exact:true}).waitFor()
 await page.waitForTimeout(600)
 if(process.env.SHOTS)await page.screenshot({path:'/tmp/front.png'})
 await frame.locator('canvas').first().tap({position:{x:146,y:97}})
 await map.getByText('胸肌 · 8 組').waitFor()
 await map.getByText('近 30 天').tap()
 await map.getByText('胸肌 · 12 組').waitFor()
 await map.getByText('顯示全部').tap()
 await frame.getByText('背面',{exact:true}).tap()
 await page.waitForTimeout(600)
 if(process.env.SHOTS)await page.screenshot({path:'/tmp/back.png'})
 await frame.getByText('自由',{exact:true}).tap()
 assert.equal(await frame.getByText('自由',{exact:true}).getAttribute('aria-pressed'),'true')
 await frame.getByText('正面',{exact:true}).tap()
 await map.getByText('只看主要').tap()
 await map.getByText('查看全部 19 個肌群').tap()
 assert.equal(await map.locator('.map-ranking button').count(),19)
 assert.deepEqual(errors,[])
 console.log('PASS 3D map, camera, time window, toggle and list')
}finally{await browser.close();server.httpServer.close()}
