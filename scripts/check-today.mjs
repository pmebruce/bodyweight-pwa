import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
try {
  const p=await browser.newPage({viewport:{width:375,height:812}, isMobile:true,hasTouch:true, reducedMotion:'reduce',colorScheme:'dark'})
  const url='http://127.0.0.1:'+server.httpServer.address().port+'/bodyweight-pwa/'
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{
    if(window.top!==window)return
    if(!localStorage.getItem('bwfit:data:v1'))localStorage.setItem('bwfit:data:v1',JSON.stringify({
      version:1,history:[],customPlans:[],settings:{onboarded:true,prepSeconds:0},
    }))
    window.cues=[]
    navigator.vibrate=()=>window.cues.push('vibration')
    if(window.speechSynthesis)window.speechSynthesis.speak=s=>{if(s.text.trim())window.cues.push(s.text)}
  })
  const tap=name=>p.getByRole('button',{name,exact:true}).tap()
  await p.goto(url)
  await p.evaluate(()=>{
    const d=JSON.parse(localStorage.getItem('bwfit:data:v1'))
    const t=Date.now()-4*86400000
    d.history=[{id:'past',planName:'測試',startedAt:t-30000,finishedAt:t,completed:true,totalSeconds:30,kcal:5,
      exercises:[{exerciseId:'squat',sets:1,reps:7,details:[{set:1,actual:7,target:10,timed:false}]}]}]
    localStorage.setItem('bwfit:data:v1',JSON.stringify(d))
  })
  await p.evaluate(()=>{
    const d=JSON.parse(localStorage.getItem('bwfit:data:v1'))
    d.history[0].exercises[0].details=undefined
    d.history[0].exercises[0].sets=8
    localStorage.setItem('bwfit:data:v1',JSON.stringify(d))
  })
  await p.reload()
  await tap('5 分')
  const toggle=p.locator('.today-row button').filter({hasText:'肌群平衡'})
  await p.locator('.today-why').getByText(/腿後肌 0 組 → 臀橋/).waitFor()
  await toggle.tap()
  await p.reload()
  assert.equal(await toggle.getAttribute('aria-pressed'),'false')
  await toggle.tap()
  await tap('開始今日訓練')
  await p.locator('.wk-ready-list li').filter({hasText:'臀橋'}).waitFor()
  await p.goto(url+'#/')
  await p.evaluate(()=>{
    const d=JSON.parse(localStorage.getItem('bwfit:data:v1'))
    Object.assign(d.history[0].exercises[0],{sets:1,details:[{set:1,actual:7,target:10,timed:false}]})
    localStorage.setItem('bwfit:data:v1',JSON.stringify(d))
  })
  await p.reload()
  await p.locator('.adaptive').getByText(/深蹲.*10 → 7/).waitFor()
  await tap('保留原目標')
  await tap('開始今日訓練')
  await p.locator('.wk-ready-list li').filter({hasText:'深蹲'}).getByText(/10 下/).waitFor()
  await p.goto(url+'#/')
  await tap('開始今日訓練')
  await p.locator('.wk-ready-list li').filter({hasText:'深蹲'}).getByText(/7 下/).waitFor()
  await p.goto(url+'#/')
  await tap('5 分')
  await tap('疲累')
  await tap('安靜模式')
  await tap('加入啞鈴')
  await p.locator('.today summary').tap()
  const list=p.locator('.today-item')
  const first=await list.allTextContents()
  assert(first.some(t=>t.includes('啞鈴')))
  await tap('換一套 ↻')
  assert.notDeepEqual(await list.allTextContents(),first)
  const names=await list.locator('span').evaluateAll(nodes=>nodes.map(n=>n.firstChild.textContent))
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  await tap('開始今日訓練')
  await p.locator('.wk-ready-list').waitFor()
  assert.deepEqual(await p.locator('.wk-ready-list li span:first-child').allTextContents(),names)
  await tap('開始')
  await tap('換動作')
  await p.locator('.paths').waitFor()
  assert(!(await p.locator('.paths').innerText()).includes('開合跳'))
  await tap('繼續原動作')
  await tap('離開')
  await tap('暫存並回首頁')
  await p.getByText(/接續訓練 ·/).waitFor()
  assert.deepEqual(await p.evaluate(()=>window.cues),[])
  await p.reload()
  await p.getByText(/接續訓練 ·/).tap()
  await tap('接續訓練')
  await p.getByRole('heading',{name:names[0],exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log('PASS smart plan, quiet cues, preview, reroll and resume',names)
} finally {
  await browser.close()
  server.httpServer.close()
}
