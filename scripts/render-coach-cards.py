"""Bake catalog cards with the actual WebGL coach. Requires Playwright Chromium."""
import json, os, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

public = Path(__file__).resolve().parents[1] / 'public'
folder = public / 'movement3d'
# Inject this only into the local renderer, never the deployed viewer.
capture = """
import {createMotion} from './motion-library.js'
window.bakeCards=(only)=>{
  if (readAvatar(params).warrior && !portraitTexture) throw Error('Missing warrior')
  const cards={},body=bodyModel
  renderer.shadowMap.enabled=false
  renderer.setSize(432,440,false)
  floor.visible=false
  for(const obj of scene.children) if(obj.isMesh)obj.visible=false
  const cam=new T.OrthographicCamera(-1,1,1,-1,.01,30)
  const out=document.createElement('canvas')
  out.width=216;out.height=220
  const ctx=out.getContext('2d')
  ctx.imageSmoothingQuality='high'
  for(const [name,m] of Object.entries(MOTIONS)){
    if(only.length&&!only.includes(name))continue
    const gear=attachDumbbells(rig,body,m.db,name,8),props=createProps(name)
    scene.add(props)
    rig.setExercise(name)
    rig.setHighlight(true)
    for(const mesh of rig.meshes)mesh.geometry.attributes.color.needsUpdate=true
    time=createMotion(name).still
    rig.pose(time)
    updateDumbbells(gear,rig,body)
    updateShape()
    const views=cameraPresets(name)
    const {yaw,pitch}=views.front.label==='側俯視'?views.three:
      {yaw:m.front?.24:name==='pullup'?.4:.72,pitch:.12}
    cam.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(6)
    cam.lookAt(0,0,0);cam.updateMatrixWorld()
    const box=new T.Box3(),v=new T.Vector3()
    for(const group of [body,props]) group.traverseVisible(obj=>{
      if(!obj.isMesh)return
      if(obj.isSkinnedMesh)obj.skeleton.update()
      for(let i=0;i<obj.geometry.attributes.position.count;i++){
        obj.getVertexPosition(i,v).applyMatrix4(obj.matrixWorld).applyMatrix4(cam.matrixWorldInverse)
        box.expandByPoint(v)
      }
    })
    const c=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3())
    const k=Math.max(size.x/196,size.y/200)
    if(!Number.isFinite(k)||k<=0)throw Error(name)
    cam.left=c.x-108*k;cam.right=c.x+108*k;cam.bottom=c.y-110*k;cam.top=c.y+110*k
    cam.updateProjectionMatrix()
    if(!Object.keys(cards).length)renderer.render(scene,cam)
    renderer.render(scene,cam)
    ctx.clearRect(0,0,216,220)
    ctx.drawImage(renderer.domElement,0,0,216,220)
    cards[name]=out.toDataURL('image/webp',.89)
    if(!cards[name].startsWith('data:image/webp;'))throw Error(name)
    for(const obj of [...gear,props]){
      obj.removeFromParent()
      obj.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
    }
  }
  return cards
}
"""
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(public)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/movement3d/index.html?exercise=widepush&hud=0'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    only=os.getenv('CARD_NAMES','').split()
    for key in ['warrior','C','A','B','bald']:
        page=browser.new_page(viewport={'width':250,'height':330})
        page.set_default_timeout(180000)
        page.route('**/app.js*',lambda route:route.fulfill(body=(folder/'app.js').read_text()+capture,content_type='application/javascript'))
        page.on('pageerror',lambda e:print(e,flush=True))
        page.goto(url+('' if key=='warrior' else '&avatar=medium,'+('' if key=='bald' else key)+',male'))
        page.locator('#loading').wait_for(state='hidden')
        cards=page.evaluate('names=>window.bakeCards(names)',only)
        assert len(cards)==len(set(cards.values()))==(len(only) if only else 60)
        path=folder/f'cards-{key}.json'
        if only: cards={**json.loads(path.read_text()),**cards}
        path.write_text(json.dumps(cards,separators=(',',':')))
        print(path,path.stat().st_size,flush=True)
        page.close()
    browser.close()
server.shutdown()
