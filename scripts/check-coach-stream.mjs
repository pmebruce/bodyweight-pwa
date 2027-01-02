// Check cold fetch, unordered completion, validation, recovery and failure.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {loadModel} from '../public/movement3d/coach/model.js'
const parts=Array.from({length:17},(_,i)=>readFileSync('public/movement3d/coach/part'+String(i).padStart(2,'0')+'.bin'))
const original=gunzipSync(Buffer.concat(parts))
let saved,requests=0,writes=0,fail=false,source=parts
globalThis.caches={open:async()=>({
 match:async()=>saved&&new Response(saved),
 delete:async()=>{saved=null},
 put:async(_,r)=>{saved=await r.arrayBuffer();writes++}
})}
globalThis.fetch=async url=>{
 const i=Number(/part(\d+)/.exec(url.pathname)[1])
 requests++
 if(fail&&i===9)return new Response(null,{status:503})
 if(!i)await new Promise(resolve=>setImmediate(resolve))
 return new Response(source[i])
}
for(const calls of [17,17,34]){
 if(calls===34)saved=new Uint8Array([0,1,2])
 assert(Buffer.from(await loadModel()).equals(original))
 assert.equal(requests,calls)
}
assert.equal(writes,2)
saved=null;fail=true
await assert.rejects(loadModel(),/model part 9/)
fail=false
original[original.length-1]^=1
const damaged=gzipSync(original,{level:1})
source=parts.map((_,i)=>damaged.subarray(Math.floor(i*damaged.length/17),Math.floor((i+1)*damaged.length/17)))
await assert.rejects(loadModel(),/model checksum/)
assert.equal(writes,2)
console.log('Coach stream validation passed')
