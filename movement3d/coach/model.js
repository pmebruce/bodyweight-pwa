const hash='486c7c0105192b67bdcf0f346707e1d50f4ffa5900e1dd9ddce521f9715c5da6'
export async function loadModel(){
 const cache=await globalThis.caches?.open('bodyweight-coach-v1').catch(()=>null)
 const url=new URL('./'+hash+'.gz',import.meta.url).href
 const cached=await cache?.match(url).catch(()=>null)
 async function decode(response){
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'))
  const buffer=await new Response(stream).arrayBuffer()
  if(buffer.byteLength!==18058092)throw Error('model length')
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))
  if(Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')!==hash)throw Error('model checksum')
  return buffer
 }
 if(cached){
  try{return await decode(cached)}catch{await cache.delete(url).catch(()=>{})}
 }
 const pieces=await Promise.all(Array.from({length:17},async(_,i)=>{
  const r=await fetch(new URL('./part'+String(i).padStart(2,'0')+'.bin',import.meta.url))
  if(!r.ok)throw Error('model part '+i)
  return r.arrayBuffer()
 }))
 const blob=new Blob(pieces)
 const buffer=await decode(new Response(blob))
 await cache?.put(url,new Response(blob)).catch(()=>{})
 return buffer
}
