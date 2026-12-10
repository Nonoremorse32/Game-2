import pathlib, subprocess, json, http.server, threading, functools
from playwright.sync_api import sync_playwright
root=pathlib.Path.cwd()
subprocess.run(['node','tools/build-release.mjs'],check=True)
dist=root/'dist';release=json.loads((dist/'release.json').read_text())
js=(root/'chloe-lab-model.js').read_text()
old='neck.top-.004-(.535+(jc[1]+.37)*.34)'
assert old in js
js=js.replace(old,'neck.top+.048-(.535+(jc[1]+.37)*.34)')
js=js.replace('j.extras={...j.extras,victoria:true,','j.extras={...j.extras,victoria:true,blenderFit:{rim:rim,jaw:sculpt.jawOpening},')
(dist/'offline-chloe.js').write_text(js)
(dist/'offline-chloe.html').write_text('<script src="https://cdn.babylonjs.com/babylon.js"></script><script src="offline-chloe.js"></script>')
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(dist)))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
    page=browser.new_page(accept_downloads=True)
    page.goto(f'http://127.0.0.1:{server.server_port}/offline-chloe.html')
    page.wait_for_function("typeof buildVictoriaRig==='function' && typeof BABYLON!=='undefined'")
    with page.expect_download(timeout=180000) as download:
        page.evaluate("""async ([d,h])=>{const B=globalThis.B=BABYLON;const load=async p=>{const r=await fetch(p);if(!r.ok)throw Error(p);return r.arrayBuffer()};const [donor,head]=await Promise.all([load(d),load(h)]);const model=buildVictoriaRig(donor,head);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([model]));a.download='chloe-base.glb';a.click()}""",[release['harleyV2Path'],release['victoriaHeadPath']])
    download.value.save_as(str(root/'chloe-base.glb'))
    browser.close()
server.shutdown()
