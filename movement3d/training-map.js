import * as T from './assets/three.module.js'

// Higher activity wins where two anatomical masks overlap. An explicit
// selection takes precedence so the user can inspect a smaller region.
const palette=[null,0xffcf38,0xff741c,0xf42137,0x0089da].map(hex=>hex && new T.Color(hex))
export function paintTrainingMap(meshes,levels,selected) {
  for(const mesh of meshes){
    const {plainColors,regionVertices}=mesh.userData
    const colors=mesh.geometry.attributes.color
    colors.array.set(plainColors)
    const keys=Object.keys(regionVertices)
    const level=key=>key===selected ? 4 : [1,2,3].includes(levels[key]) ? levels[key] : 0
    for(const key of keys.sort((a,b)=>level(a)-level(b))){
      const color=palette[level(key)]
      if(color)for(const index of regionVertices[key])color.toArray(colors.array,3*index)
    }
    colors.needsUpdate=true
  }
}

export function pickMuscle(meshes,camera,x,y,levels) {
  const ray=new T.Raycaster()
  ray.setFromCamera({x,y},camera)
  const hit=ray.intersectObjects(meshes,false)[0]
  if(!hit?.face)return
  const {a,b,c}=hit.face
  const regions=hit.object.userData.regionVertices
  const candidates=Object.keys(regions).filter(k=>regions[k].includes(a)||regions[k].includes(b)||regions[k].includes(c))
  return candidates.sort((a,b)=>(levels[b]||0)-(levels[a]||0)||regions[a].length-regions[b].length)[0]
}
