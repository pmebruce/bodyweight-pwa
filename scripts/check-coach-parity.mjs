// Run from the repository root. Pass the baseline coach directory, with
// its ../assets dependencies in place, to compare two complete rigs.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const path='public/movement3d/coach'
const raw=gunzipSync(Buffer.concat(Array.from({length:17},(_,i)=>readFileSync(path+'/part'+String(i).padStart(2,'0')+'.bin'))))
async function setup(dir){
 const load=name=>import(pathToFileURL(resolve(dir,name+'.js')))
 const [{rig},{stage},{render}]=await Promise.all(['motion','stage','raster'].map(load))
 const model=await rig(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
 return {model,scene:stage(model),render}
}
assert(process.argv[2]&&resolve(process.argv[2])!==resolve(path),'supply a separate baseline coach directory')
const a=await setup(process.argv[2]),b=await setup(path)
function bytes(x){return Buffer.from(x.buffer,x.byteOffset,x.byteLength)}
function equal(x,y,k){assert(bytes(x).equals(bytes(y)),k)}
let cases=0,frames=0,images=0
for(let id=0;id<62;id++){
 for(const side of [8,19,21,35,42].includes(id)?['Left','Right']:['Left']){
  cases++
  for(const obj of [a,b])obj.model.setSupport(side)
  const tag=id+' '+side
  for(const tint of [false,true]){
   for(const obj of [a,b])obj.scene.paint(id,tint)
   equal(a.model.body.geometry.attributes.color.array,b.model.body.geometry.attributes.color.array,tag+' colors '+tint)
  }
  for(let j=0;j<=16;j++){
   frames++
   const t=j/4,k=tag+' '+t
   assert.equal(a.scene.frame(id,t),b.scene.frame(id,t),k)
   equal(a.model.body.skeleton.boneMatrices,b.model.body.skeleton.boneMatrices,k+' bones')
   for(const attr of ['position','normal','skinWeight'])equal(a.model.body.geometry.attributes[attr].array,b.model.body.geometry.attributes[attr].array,k+' '+attr)
   if(j!==4&&j!==8)continue
   const x=a.scene.cpu(id),y=b.scene.cpu(id)
   for(const attr of ['p','n','ix','rgb'])equal(x[attr],y[attr],k+' '+attr)
   const args=[320,440,j===4?.61:1.57,.05,141,.84]
   equal(a.render(x,...args),b.render(y,...args),k+' pixels')
   images++
  }
 }
 console.log('matched',id)
}
console.log({cases,frames,images})
