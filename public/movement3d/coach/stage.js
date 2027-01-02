import {handScale} from './floor.js'
import * as T from '../assets/three.module.js'
export function stage(model){
 const g=new T.CylinderGeometry(.011,.011,1.27,32).rotateZ(Math.PI/2).translate(0,2.092+.066*handScale,.158+.022*handScale)
 const bar=new T.Mesh(g,new T.MeshStandardMaterial({color:0x39575b,metalness:.22,roughness:.46}))
 model.scene.add(bar)
 const panel=new T.BoxGeometry(.92,1.51,.038).translate(0,.755,-.38)
 const wall=new T.Mesh(panel,new T.MeshStandardMaterial({color:0x98b8b8,roughness:.85}))
 wall.visible=false
 model.scene.add(wall)
 const block=new T.BoxGeometry(.66,.33,.36).translate(0,.165,-.61)
 const bench=new T.Mesh(block,new T.MeshStandardMaterial({color:0x486662,roughness:.75}))
 bench.visible=false
 model.scene.add(bench)
 function faceCamera(yaw){
  wall.visible=active===6&&Math.cos(yaw)>=-0.001
 }
 let active=-1
 // Skin directly into the body prefix of a single software draw. The
 // suffix holds either static scenery or moving equipment. Only the
 // suffix topology changes on a prop switch; the body indices never do.
 const storage={}
 let display,bodyOnly
 function allocateFallback(prop,parts){
  const mesh=model.body.geometry,size=mesh.attributes.position.count*3
  const geometries=parts?parts.map(o=>o.geometry):[prop]
  let total=size,count=mesh.index.count
  for(const geo of geometries){
   total+=geo.attributes.position.array.length
   count+=geo.index.count
  }
  if(!storage.ix||storage.ix.length<count){
   storage.ix=new Uint32Array(count)
   storage.ix.set(mesh.index.array)
  }
  const ix=storage.ix.subarray(0,count)
  let index=mesh.index.count,base=size/3
  for(const geo of geometries){
   for(const vertex of geo.index.array)ix[index++]=vertex+base
   base+=geo.attributes.position.count
  }
  const repaint=display?.prop!==prop
  display={ix,prop,parts,dynamic:!!parts}
  if(!bodyOnly)bodyOnly={ix:mesh.index.array}
  for(const name of ['p','n','rgb','v']){
   if(!storage[name]||storage[name].length<total){
    const buffer=new Float32Array(total)
    if(name==='rgb'&&!repaint)buffer.set(bodyOnly.rgb)
    storage[name]=buffer
    bodyOnly[name]=buffer.subarray(0,size)
   }
   display[name]=storage[name].subarray(0,total)
  }
  if(!parts){
   display.p.set(prop.attributes.position.array,size)
   display.n.set(prop.attributes.normal.array,size)
   const color=prop===block?[78,112,109]:prop===panel?[151,185,184]:[57,87,91]
   for(let i=size;i<total;i+=3)display.rgb.set(color,i)
  }
  if(!repaint)return
  if(colorArgs)paint(...colorArgs)
  else for(let i=0;i<colors.count;i++)for(let j=0;j<3;j++)bodyOnly.rgb[3*i+j]=255*(colors.array[4*i+j]/255)**(1/2.2)
 }
 const colors=model.body.geometry.attributes.color
 const origin=colors.array.slice()
 let prev='',colorArgs
 function spot(x,y,cx,cy,rx,ry){
  return Math.min(1,Math.max(0,(1-((x-cx)/rx)**2-((y-cy)/ry)**2)*5))
 }
 function gate(d){return Math.max(0,Math.min(1,d*40+.5))}
 function paint(key,red,refresh=false){
  const output=bodyOnly?.rgb
  if(!refresh&&prev===key+':'+red)return
  colorArgs=[key,red,true]
  prev=key+':'+red
  const position=model.body.geometry.attributes.position,dst=colors.array
  // Evaluate only the muscle fields used by this exercise. Create these
  // functions once per paint, outside the vertex loop.
  let x,y,z,arm,trunk,leg,r,b
  const shoulder=()=>(arm||trunk)?spot(x,y,.195,1.432,.078,.094):0
  const tri=()=>arm?spot(x,y,.235,1.35,.079,.116)*gate(-z-.044):0
  const bi=()=>arm?spot(x,y,.238,1.316,.068,.099)*gate(z-.004):0
  const pec=()=>trunk?Math.max(0,Math.min(1,(r-b-7)/44)):0
  const lat=()=>trunk?spot(x,y,.134+.21*(y-1.26),1.267,.077,.167)*gate(-z-.046):0
  const abs=()=>trunk?spot(x,y,.04,1.16,.114,.168)*gate(z-.045):0
  const oblique=()=>trunk?spot(x,y,.122,1.126,.052,.131)*gate(z+.05):0
  const hip=()=>(leg||trunk)?spot(x,y,.105,.921,.077,.092)*gate(z-.015):0
  const butt=()=>(leg||trunk)?spot(x,y,.082,.912,.116,.121)*gate(-z-.058):0
  const quad=()=>leg?spot(x,y,.123,.747,.095,.185)*gate(z+.012):0
  const ham=()=>leg?spot(x,y,.124,.72,.091,.149)*gate(-z-.055):0
  const back=()=>trunk?spot(x,y,.07,1.116,.13,.15)*gate(-z):0
  const fore=()=>arm?spot(x,y,.33,1.09,.073,.118):0
  for(let i=0;i<colors.count;i++){
   const offset=i*4
   r=origin[offset];b=origin[offset+1]
   const gray=r-b>8?Math.min(231,r*1.14):r
   const base=gray/255
   if(!red){
    const value=Math.round(gray)
    dst[offset]=dst[offset+1]=dst[offset+2]=value
    if(output)output[3*i]=output[3*i+1]=output[3*i+2]=255*base**(1/2.2)
    continue
   }
   x=Math.abs(position.getX(i));y=position.getY(i);z=position.getZ(i)
   leg=i>=172384&&i<217296||i>=248304&&i<293216
   trunk=i>=33792&&i<146176
   arm=i>=146176&&i<172384||i>=222096&&i<248304
   let main=0,assist=0
   if(key>=32){
    switch(key){
     case 32:case 33:case 51:main=pec();assist=Math.max(tri(),shoulder());break
     case 34:case 52:case 53:main=shoulder();assist=key===53?fore():tri();break
     case 35:case 60:main=leg?spot(x,y,.13,.36,.086,.13)*gate(-z-.044):0;assist=quad();break
     case 36:main=Math.max(lat(),bi());assist=fore();break
     case 37:main=trunk?spot(x,y,.09,1.379,.106,.128)*gate(-z-.024):0;assist=lat();break
     case 38:case 50:main=lat();assist=bi();break
     case 39:main=Math.max(quad(),butt(),abs());assist=shoulder();break
     case 40:main=Math.max(hip(),abs());assist=shoulder();break
     case 41:main=Math.max(back(),butt());assist=ham();break
     case 42:main=oblique();assist=shoulder();break
     case 43:case 56:main=tri();assist=shoulder();break
     case 44:main=Math.max(pec(),tri());assist=shoulder();break
     case 45:main=Math.max(abs(),butt());assist=back();break
     case 46:main=Math.max(oblique(),abs());assist=hip();break
     case 47:main=hip();assist=quad();break
     case 48:case 57:main=Math.max(quad(),butt());assist=ham();break
     case 49:main=Math.max(ham(),butt());assist=back();break
     case 54:case 55:main=key===55?Math.max(bi(),fore()):bi();assist=key===55?shoulder():fore();break
     case 58:main=Math.max(lat(),abs());assist=bi();break
     case 59:main=Math.max(fore(),abs());assist=quad();break
     case 61:main=butt();assist=ham();break
    }
   }else if(key===27||key===28){
    const shoulder=(arm||trunk)?spot(x,y,.195,1.432,.078,.094):0
    const waist=trunk?spot(x,y,.122,1.126,.052,.131)*gate(z+.05):0
    if(key===27){
     main=Math.max(shoulder,arm?spot(x,y,.235,1.35,.079,.116)*gate(-z-.044):0)
     assist=waist
    }else{
     main=arm?spot(x,y,.238,1.316,.068,.099)*gate(z-.004):0
     assist=Math.max(shoulder,waist)
    }
   }else if(key===29){
    main=leg?Math.max(spot(x,y,.126,.747,.084,.168)*gate(z+.012),spot(x,y,.064,.796,.052,.118)):0
    assist=(leg||trunk)?spot(x,y,.169,.946,.065,.112)*gate(-z+.04):0
   }else if(key===30){
    main=leg?spot(x,y,.13,.36,.086,.13)*gate(-z-.044):0
    assist=leg?spot(x,y,.133,.721,.075,.143)*gate(z+.018):0
   }else if(key===23){
    main=leg?spot(x,y,.121,.72,.092,.17)*gate(-z-.04):0
    assist=leg?spot(x,y,.13,.36,.086,.13)*gate(-z-.044):0
   }else if(key===24||key===25){
    main=(arm||trunk)?spot(x,y,.195,1.432,.078,.094):0
    if(key===24){
     if(leg)main=spot(x,y,.13,.36,.086,.13)*gate(-z-.044)
     assist=leg?spot(x,y,.133,.721,.075,.143)*gate(z+.018):0
    }else assist=trunk?spot(x,y,.081,1.467,.09,.09)*gate(-z-.04):0
   }else if(key===26){
    main=trunk?spot(x,y,.122,1.126,.052,.131)*gate(z+.05):0
    assist=trunk?spot(x,y,.149,1.28,.068,.14)*gate(-z-.046):0
   }else if(key===21){
    main=Math.max(leg?spot(x,y,.123,.715,.092,.165)*gate(-z-.04):0,(leg||trunk)?spot(x,y,.082,.912,.116,.121)*gate(-z-.058):0)
    assist=trunk?spot(x,y,.07,1.116,.13,.15)*gate(-z):0
   }else if(key===0||key===6||key===11||key===31||(key>=17&&key<=20)){
    main=Math.max(leg?spot(x,y,.123,.747,.095,.185)*gate(z+.012):0,(leg||trunk)?spot(x,y,.082,.912,.116,.121)*gate(-z-.058):0)
    assist=leg?spot(x,y,.124,.72,.091,.149)*gate(-z-.055):0
    if(key===18&&leg)assist=Math.max(assist,spot(x,y,.064,.796,.052,.118))
   }else if(key===1||key===3||key===10){
    main=trunk?Math.max(0,Math.min(1,(r-b-7)/44)):0
    assist=arm?spot(x,y,.235,1.35,.079,.116)*gate(-z-.044):0
   }else if(key===4||key===5||key===9){
    main=trunk?spot(x,y,0,1.16,.088,.168)*gate(z-.045):0
    assist=trunk?spot(x,y,.117,1.144,.05,.115)*gate(z-.018):0
   }else if(key===7||key===8){
    main=(trunk||leg)?spot(x,y,.08,.918,.114,.119)*gate(-z-.05):0
    assist=leg?spot(x,y,.126,.715,.095,.15)*gate(-z-.044):0
   }else if(key===12||key===22){
    main=(leg||trunk)?spot(x,y,.105,.921,.077,.092)*gate(z-.015):0
    assist=leg?spot(x,y,.123,.734,.092,.16)*gate(z+.01):0
   }else if(key===13){
    main=(leg||trunk)?spot(x,y,.169,.946,.065,.112)*gate(-z+.04):0
   }else if(key===14||key===15){
    main=trunk?spot(x,y,.122,1.126,.052,.131)*gate(z+.05):0
    assist=trunk?spot(x,y,.02,1.166,.08,.137)*gate(z-.04):0
   }else if(key===16){
    main=Math.max((arm||trunk)?spot(x,y,.195,1.432,.078,.094):0,leg?spot(x,y,.069,.808,.044,.108):0)
    assist=leg?spot(x,y,.133,.721,.075,.143)*gate(z+.018):0
   }else{
    main=trunk?spot(x,y,.134+.21*(y-1.26),1.267,.077,.167)*gate(-z-.046):0
    assist=arm?spot(x,y,.244,1.314,.067,.091)*gate(z+.012):0
   }
   if(!main&&!assist){
    const value=Math.round(gray)
    dst[offset]=dst[offset+1]=dst[offset+2]=value
    if(output)output[3*i]=output[3*i+1]=output[3*i+2]=255*base**(1/2.2)
    continue
   }
   const strength=Math.max(main,assist),a=Math.min(1,.29+.79*base)
   const cr=base+(a-base)*strength
   const cg=base+((main?.085:.47)*a-base)*strength
   const cb=base+(.049*a-base)*strength
   dst[offset]=Math.round(255*cr)
   dst[offset+1]=Math.round(255*cg)
   dst[offset+2]=Math.round(255*cb)
   if(output){
    output[3*i]=255*cr**(1/2.2)
    output[3*i+1]=255*cg**(1/2.2)
    output[3*i+2]=255*cb**(1/2.2)
   }
  }
 colors.needsUpdate=true
 }
 // The same prop transforms are used by WebGL and the software renderer.
 const bones=Object.fromEntries(model.body.skeleton.bones.map(b=>[b.name,b]))
 const equipment=new T.Group()
 model.scene.add(equipment)
 const steel=new T.MeshStandardMaterial({color:0x859aa8,metalness:.3})
 const rubber=new T.MeshStandardMaterial({color:0x243843})
 const trim=new T.MeshStandardMaterial({color:0xde7341})
 const unit=new T.Vector3(1,0,0)
 const world=name=>bones[name].getWorldPosition(new T.Vector3())
 function part(parent,geo,material,x,y,z){
  const mesh=new T.Mesh(geo,material)
  mesh.position.set(x,y,z)
  parent.add(mesh)
  return mesh
 }
 function cylinder(group,r,l,x,mat){
  part(group,new T.CylinderGeometry(r,r,l,16).rotateZ(Math.PI/2),mat,x,0,0)
 }
 function build(key){
  equipment.traverse(o=>o.geometry?.dispose())
  equipment.clear()
  const box=(x,y,z,w,h,d)=>part(equipment,new T.BoxGeometry(w,h,d),steel,x,y,z)
  if(key===32)box(0,.158,.485,.89,.316,.428)
  if(key===33)box(0,.105,-.875,.74,.21,.456)
  if(key===43){
   box(0,.416,-.566,.78,.056,.502)
   for(const x of [-.312,.312])for(const z of [-.76,-.373])box(x,.194,z,.048,.388,.048)
  }
  if(key>=36&&key<=38){
   const row=key===38,h=(row?.874:2.052)+.069*handScale,z=row?-.305:0
   const rod=new T.Group()
   equipment.add(rod)
   rod.position.set(0,h,z)
   cylinder(rod,.018,1.36,0,steel)
   if(row)for(const x of [-.62,.62]){
    box(x,h/2,z,.046,h,.046);box(x,.025,z,.09,.05,.57)
   }
  }
  if(key<48)return
  for(const side of [48,56,61].includes(key)?['both']:['L','R']){
   const db=new T.Group(),half=key===61?.239:key===56?.104:.075
   db.name=side
   cylinder(db,.017,2*half,0,steel)
   for(const sign of [-1,1]){
    cylinder(db,.067,.074,sign*(half+.037),rubber)
    cylinder(db,.048,.007,sign*(half+.077),trim)
    cylinder(db,.023,.011,sign*(half+.081),steel)
   }
   equipment.add(db)
  }
 }
 function place(key){
  if(key<48)return
  for(const db of equipment.children){
   const s=db.name
   if(s==='both'){
    db.position.copy(world('LHand')).lerp(world('RHand'),.5)
    if(key===61){
     db.position.y-=.024
     db.position.z+=.048
    }else if(key===56){
     db.position.lerp(world('LFingers').lerp(world('RFingers'),.5),.77)
    }
    else{
     db.rotation.z=Math.PI/2
     if(key===48)db.position.z+=.033

    }
   }else{
    const dir=new T.Vector3(0,0,1).applyQuaternion(bones[s+'Hand'].getWorldQuaternion(new T.Quaternion()))
    db.position.copy(world(s+'Hand')).lerp(world(s+'Fingers'),.84)
    if(key===58){
     db.position.y=Math.max(.067,world(s+'Hand').y-.09*handScale)
     db.position.z=world(s+'Hand').z
     dir.set(0,0,1)
    }
    db.quaternion.setFromUnitVectors(unit,dir)
   }
  }
 }
 function placeEquipment(parts){
  equipment.updateMatrixWorld(true)
  let offset=bodyOnly.p.length
  const tmp=new T.Vector3()
  for(const o of parts){
   const attr=o.geometry.attributes,col=o.material.color.clone().convertLinearToSRGB().multiplyScalar(255)
   for(let i=0;i<attr.position.count;i++){
    tmp.fromBufferAttribute(attr.position,i).applyMatrix4(o.matrixWorld).toArray(display.p,offset)
    tmp.fromBufferAttribute(attr.normal,i).transformDirection(o.matrixWorld).toArray(display.n,offset)
    col.toArray(display.rgb,offset)
    offset+=3
   }
  }
 }
 return {paint,bar,wall,faceCamera,frame(key,t){
  if(active!==key){
   if(display?.parts)display.parts=null
   active=key;faceCamera(0);build(key)
  }
  bench.visible=key===19
  bar.visible=key===2
  const changed=model.pose(key,t)
  place(key)
  return changed
 },cpu(key){
  const prop=key===19?block:key===6?panel:g
  const moving=key>=32&&equipment.children.length>0
  if(moving&&!display?.parts){
   const parts=[]
   equipment.traverse(o=>{if(o.isMesh)parts.push(o)})
   allocateFallback(prop,parts)
  }else if(!moving&&(display?.prop!==prop||display.dynamic)){
   allocateFallback(prop,null)
  }
  model.skinInto(bodyOnly)
  if(moving)placeEquipment(display.parts)
  return moving||key===2||wall.visible||bench.visible?display:bodyOnly
 }}
}
