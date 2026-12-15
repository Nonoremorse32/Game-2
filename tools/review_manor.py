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
        page=browser.new_page(viewport={'width':390,'height':760},device_scale_factor=1,is_mobile=True,has_touch=True)
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('console',lambda m: print('browser:',m.type,m.text[:300],flush=True) if m.type=='error' else None)
        page.goto(f'http://127.0.0.1:{server.server_port}/?island=manor',wait_until='domcontentloaded',timeout=120000)
        try:
            page.wait_for_function("""() => typeof islandOne!=='undefined' && islandOne && onIslandOne && s.meshes.some(m=>m.name==='Wayne Manor connected cliff bed 1'&&m.isEnabled())""",timeout=90000)
            report=page.evaluate("""() => ({
                version:document.getElementById('release').textContent,
                spawn:[player.position.x-islandOne.origin,player.position.y,player.position.z],
                beds:s.meshes.filter(m=>m.name.startsWith('Wayne Manor connected cliff bed')).length,
                floor:islandOne.floorHeight(-596,-448.4),
                active:s.meshes.filter(m=>m.name.startsWith('Wayne Manor connected cliff bed')&&m.isEnabled()).length
            })""")
            print('Manor spawn and visible meshes:',json.dumps(report),flush=True)
            assert report['version']=='.297' and report['beds']==report['active']==7,report
            assert abs(report['spawn'][0]+596)<1 and abs(report['spawn'][2]+448.4)<1,report
            page.evaluate("engine.stopRenderLoop(); s.render();")
            page.screenshot(path=out/'01-player-spawn.png')
            for name,u,v,r,alpha,beta in [('02-approach',514,125,135,1.57,1.20),('03-west-side',514,107,140,0,1.25),('04-rear',514,107,140,-1.57,1.25),('05-east-side',514,107,140,3.14,1.25),('06-waterfall',437,108,25,0,1.36)]:
                page.evaluate("""([u,v,r,alpha,beta])=>{cam.target.set(islandOne.origin-86-u, u===437?6:13, v-657.4);cam.alpha=alpha;cam.beta=beta;cam.radius=r;s.render();}""",[u,v,r,alpha,beta])
                page.screenshot(path=out/(name+'.png'))
            (out/'report.json').write_text(json.dumps({'report':report,'errors':errors},indent=2))
            assert not errors,errors
        except Exception:
            page.screenshot(path=out/'failure.png')
            print('Page errors:',errors,flush=True)
            raise
        finally:
            browser.close()
