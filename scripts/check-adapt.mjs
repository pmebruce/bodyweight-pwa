import assert from 'node:assert/strict'
import {build} from 'esbuild'
const {outputFiles} = await build({stdin:{contents:`
  export * from './src/lib/adapt'
  export * from './src/lib/today'
  export * from './src/lib/stats'
  export * from './src/lib/weights'
`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm'})
const {adapt,todayId,buildToday,planEstimate,suggestKg}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const now = Date.now()
const log = (effort,actual=10,target=10,timed=false,id='squat')=>({
  completed:true,finishedAt:now-4*86400000,
  exercises:[{exerciseId:id,sets:1,reps:actual,details:[{effort,actual,target,timed}]}]
})
const easy=log('easy'), hard=log('hard')
function test(history,{tired=false,budget=600,id='squat',timed=false}={}){
  const work={exerciseId:id,sets:1,rest:20,...(timed?{seconds:30}:{reps:10})}
  const plan={items:[{exerciseId:'march',sets:1,rest:15,seconds:30},work]}
  adapt(plan,history,now,tired,budget)
  return work.reps ?? work.seconds
}
assert.equal(test([]),10)
assert.equal(test([easy]),10)
assert.equal(test([easy,easy]),11)
assert.equal(test([easy,easy],{tired:true}),10)
assert.equal(test([easy,easy],{budget:75}),10)
assert.equal(test([{...easy,completed:false},easy]),10)
assert.equal(test([log(undefined),easy]),10)
assert.equal(test([hard]),9)
assert.equal(test([{...hard,finishedAt:now-29*86400000}]),10)
assert.equal(test([log('steady')]),10)
assert.equal(test([log(undefined,6)]),6)
const paired=log('easy',30,30,true,'sideplank')
paired.exercises[0].details.push({effort:'hard',actual:30,target:30,timed:true})
assert.equal(test([paired],{id:'sideplank',timed:true}),25)
const timed=log('easy',30,30,true,'plank')
assert.equal(test([timed,timed],{id:'plank',timed:true}),35)
const db=log('easy',10,10,false,'dbgoblet')
assert.equal(test([db,db],{id:'dbgoblet'}),10)
assert.equal(suggestKg({dbgoblet:[{kg:[8],done:true,hold:true,setReps:[10],reps:10}]},'dbgoblet').kg,8)
let cases=0
for(const minutes of [5,10,15,20,30]) for(const energy of [0,1,2]) for(const dumbbells of [true,false]) for(const quiet of [true,false]) for(const prep of [0,5,30]) for(let n=0;n<10;n++){
  const id=todayId({minutes,energy,dumbbells,quiet},now,n)
  const base=buildToday(id+':base',[],prep)
  for (const effort of ['easy','hard']) {
    const h={...easy,exercises:base.items.map(it=>log(effort,it.seconds??it.reps,it.seconds??it.reps,!!it.seconds,it.exerciseId).exercises[0])}
    const plan=buildToday(id,[h,h],prep)
    assert(planEstimate(plan).seconds+prep<=minutes*60)
    assert.deepEqual(buildToday(id+':base',[h,h],prep),base)
    assert.deepEqual(plan.items[0],base.items[0])
    assert.deepEqual(plan.items.map(i=>i.sets),base.items.map(i=>i.sets))
    cases++
  }
}
console.log('PASS adaptive rules and time budgets',cases)
