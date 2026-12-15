import functools, http.server, json, subprocess, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
out=root/'manor-review'
out.mkdir(exist_ok=True)
subprocess.run(['node','tools/build-release.mjs'],cwd=root,check=True)
handler=functools.partial(http.server.SimpleHTTPRequestHandler,directory=root/'dist')
with http.server.ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        browser=p.chromium.launch(args=['--enable-unsafe-swiftshader'])
        page=browser.new_page(viewport={'width':780,'height':760},device_scale_factor=1,is_mobile=True,has_touch=True)
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('console',lambda m: print('browser:',m.type,m.text[:300],flush=True) if m.type=='error' else None)
        page.goto(f'http://127.0.0.1:{server.server_port}/?island=manor',wait_until='domcontentloaded',timeout=120000)
        try:
            page.wait_for_function("""() => typeof islandOne!=='undefined' && islandOne && onIslandOne && s.meshes.some(m=>m.name.startsWith('Wayne Manor solid cliff terrain')&&m.isEnabled()&&m.isReady(true))""",timeout=90000)
            report=page.evaluate("""() => {
                const meshes=s.meshes.filter(m=>m.name.startsWith('Wayne Manor solid cliff terrain'));
                const world=(u,y,v)=>new B.Vector3(islandOne.origin-86-u,y,v-657.4);
                for(const m of meshes){m.computeWorldMatrix(true);m.isPickable=true;}
                const hits=[[514,107],[514,160],[590,107],[514,26],[460,140],[558,181]].map(([u,v])=>{
                  const ray=new B.Ray(world(u,70,v),new B.Vector3(0,-1,0),80);
                  const pick=s.pickWithRay(ray,m=>meshes.includes(m));
                  return {u,v,hit:pick.hit,y:pick.pickedPoint?.y??null};
                });
                for(const m of meshes)m.isPickable=false;
                const bounds=meshes.map(m=>({name:m.name,min:m.getBoundingInfo().boundingBox.minimumWorld.asArray(),max:m.getBoundingInfo().boundingBox.maximumWorld.asArray(),ready:m.isReady(true),enabled:m.isEnabled(),visible:m.isVisible,alpha:m.material.alpha}));
                return {version:document.getElementById('release').textContent,spawn:[player.position.x-islandOne.origin,player.position.y,player.position.z],hits,bounds};
            }""")
            print('Manor mesh and ray report:',json.dumps(report),flush=True)
            (out/'report.json').write_text(json.dumps({'report':report,'errors':errors},indent=2))
            page.evaluate("engine.stopRenderLoop();s.render();")
            page.screenshot(path=out/'01-player-spawn.png')
            for name,eye,target in [('02-approach',[514,29,245],[514,14,110]),('03-west-side',[350,35,107],[514,14,107]),('04-rear',[514,35,-38],[514,14,107]),('05-east-side',[678,35,107],[514,14,107]),('06-waterfall',[415,9,108],[445,9,108]),('07-daylight-overview',[655,72,240],[514,12,107])]:
                page.evaluate("""([eye,target,name])=>{
                  const v=q=>new B.Vector3(islandOne.origin-86-q[0],q[1],q[2]-657.4);
                  if(name==='07-daylight-overview'){light.intensity=1.0;sun.intensity=1.2;}
                  const camera=new B.FreeCamera('terrain-review-'+name,v(eye),s);camera.setTarget(v(target));camera.minZ=.1;camera.maxZ=1000;camera.fov=.85;s.activeCamera=camera;s.fogStart=160;s.fogEnd=600;s.render();
                }""",[eye,target,name])
                page.screenshot(path=out/(name+'.png'))
            # Render Arkham using the same free camera and lighting for a real comparison.
            for name,eye,target in [('08-arkham-approach',[903,22,534],[1065,8,534]),('09-arkham-overview',[1210,63,685],[1080,6,534])]:
                page.evaluate("""([eye,target,name])=>{
                  const v=q=>new B.Vector3(islandOne.origin-86-q[0],q[1],q[2]-657.4);
                  const camera=new B.FreeCamera('terrain-review-'+name,v(eye),s);camera.setTarget(v(target));camera.minZ=.1;camera.maxZ=1000;camera.fov=.85;s.activeCamera=camera;
                  s.fogStart=160;s.fogEnd=600;s.render();
                }""",[eye,target,name])
                page.screenshot(path=out/(name+'.png'))
            assert report['version']=='.300',report
            assert abs(report['spawn'][0]+596)<1 and abs(report['spawn'][2]+448.4)<1,report
            assert len(report['bounds'])>=4 and all(b['ready'] and b['enabled'] and b['visible'] and b['alpha']==1 for b in report['bounds']),report
            assert all(h['hit'] for h in report['hits']),report
            assert all(h['y']>1 for h in report['hits'][:-1]) and report['hits'][-1]['y']>=0,report
            assert not errors,errors
        except Exception:
            page.screenshot(path=out/'failure.png')
            print('Page errors:',errors,flush=True)
            raise
        finally:
            browser.close()
