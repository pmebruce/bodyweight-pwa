const hash='486c7c0105192b67bdcf0f346707e1d50f4ffa5900e1dd9ddce521f9715c5da6'
async function decode(compressed){
 // The release manifest fixes the exact decoded size. Write directly into
 // the GLB buffer instead of collecting and concatenating decoded chunks.
 const bytes=new Uint8Array(18058092)
 let offset=0
 const reader=compressed.pipeThrough(new DecompressionStream('gzip')).getReader()
 try{
  for(;;){
   const {done,value}=await reader.read()
   if(done)break
   if(offset+value.length>bytes.length)throw Error('model length')
   bytes.set(value,offset)
   offset+=value.length
  }
 }catch(error){
  await reader.cancel().catch(()=>{})
  throw error
 }
 if(offset!==bytes.length)throw Error('model length')
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
 if(Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')!==hash)throw Error('model checksum')
 return bytes.buffer
}
export async function loadModel(){
 const cache=await globalThis.caches?.open('bodyweight-coach-v1').catch(()=>null)
 const url=new URL('./'+hash+'.gz',import.meta.url).href
 const cached=await cache?.match(url).catch(()=>null)
 if(cached){
  try{return await decode(cached.body)}catch{await cache.delete(url).catch(()=>{})}
 }
 // Start all downloads together. Feed the single gzip stream in file order
 // as parts arrive, so decompression can overlap the remaining downloads.
 const controller=new AbortController()
 const parts=Array.from({length:17},async(_,i)=>{
  const r=await fetch(new URL('./part'+String(i).padStart(2,'0')+'.bin',import.meta.url),{signal:controller.signal})
  if(!r.ok)throw Error('model part '+i)
  return new Uint8Array(await r.arrayBuffer())
 })
 let next=0
 const stream=new ReadableStream({
  async pull(sink){
   sink.enqueue(await parts[next++])
   if(next===parts.length)sink.close()
  }
 })
 try{
  const [buffer,pieces]=await Promise.all([decode(stream),Promise.all(parts)])
  if(cache)await cache.put(url,new Response(new Blob(pieces))).catch(()=>{})
  return buffer
 }catch(error){
  controller.abort()
  throw error
 }
}
