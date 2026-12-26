import assert from 'node:assert/strict'
import {build} from 'esbuild'
const {outputFiles} = await build({stdin:{contents:`
  export * from './src/lib/adapt'
  export * from './src/lib/today'
  export * from './src/lib/stats'
  export * from './src/data/exercises'
`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm'})
const {allowed,todayId,buildToday,planEstimate,EX_MAP}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const now = Date.now()
const prefs={minutes:5,energy:1,dumbbells:false,quiet:true}
const log=(age,exerciseId,sets)=>({startedAt:now-age*86400000,finishedAt:now-age*86400000,exercises:[{exerciseId,sets,reps:sets*10}]})
const plan=(h,on=true)=>buildToday(todayId(prefs,now,0,on),h,5)
const history=[log(9,'squat',8)]
assert.equal(plan(history,false).items[1].exerciseId,'squat')
assert.equal(plan(history).items[1].exerciseId,'bridge')
assert.match(plan(history).description,/腿後肌 0 組 → 臀橋/)
for(const h of [[],[log(30,'squat',8)],[log(5,'squat',1)],[...history,log(1,'bridge',1)]]){
  assert.deepEqual(plan(h).items,plan(h,false).items)
}
let cases=0
const h=[...history,log(8,'crunch',10),log(15,'dbfloorpress',7),log(1,'lunge',3)]
for(const minutes of [5,10,15,20,30])for(const energy of [0,1,2])for(const dumbbells of [true,false])for(const quiet of [true,false])for(const prep of [0,5,30])for(let n=0;n<10;n++){
  const p={minutes,energy,dumbbells,quiet}
  const id=todayId(p,now,n,true)
  const a=buildToday(id,h,prep)
  const ids=a.items.map(it=>it.exerciseId)
  assert.equal(new Set(ids).size,ids.length)
  assert(ids.every(k=>allowed(EX_MAP[k],p)))
  assert.equal(ids[0],buildToday(todayId(p,now,n),h,prep).items[0].exerciseId)
  assert.deepEqual(ids,buildToday(id+':base',h,prep).items.map(it=>it.exerciseId))
  assert(planEstimate(a).seconds+prep<=minutes*60)
  cases++
}
console.log('PASS balance, fallback, recency, allowed exercises and budget',cases)
