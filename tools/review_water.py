import functools, http.server, threading, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
subprocess.run(["node","tools/build-release.mjs"],cwd=root,check=True)
out=root/"water-review";out.mkdir(exist_ok=True)
handler=functools.partial(http.server.SimpleHTTPRequestHandler,directory=root/"dist")
with http.server.ThreadingHTTPServer(("127.0.0.1",0),handler) as server:
 threading.Thread(target=server.serve_forever,daemon=True).start()
 with sync_playwright() as p:
  browser=p.chromium.launch(args=["--enable-unsafe-swiftshader"])
  page=browser.new_page(viewport={"width":390,"height":760},has_touch=True,is_mobile=True)
  errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
  page.goto(f"http://127.0.0.1:{server.server_port}/")
  page.wait_for_function("guns.length===2 && visuals.every(v=>v.character)",timeout=45000)
  page.evaluate("player.position.set(0,0,0);player.rotation.y=0;")
  page.evaluate("useProp()")
  page.wait_for_function("fighters[0].pick !== null")
  page.wait_for_function("fighters[0].pick.t>.48",timeout=10000)
  page.screenshot(path=out/"pickup.png",scale="css")
  page.wait_for_function("fighters[0].gun && !fighters[0].pick",timeout=10000)
  page.screenshot(path=out/"grip.png",scale="css")
  page.evaluate("""() => {npc.position.copyFrom(player.position);npc.position.z+=1.6;player.rotation.y=0;fighters[1].angry=false;guns[1].root.position.copyFrom(npc.position);guns[1].root.position.x+=.45;guns[1].root.position.y=.057;}""")
  page.evaluate("useProp()")
  page.wait_for_function("fighters[1].hits>=1",timeout=10000)
  page.screenshot(path=out/"splash.png",scale="css")
  assert page.evaluate("fighters[1].wet>0 && fighters[1].wet<=15")
  page.wait_for_function("fighters[1].gun && !fighters[1].pick",timeout=10000)
  page.screenshot(path=out/"retaliation.png",scale="css")
  page.wait_for_function("fighters[0].hits>0",timeout=10000)
  page.evaluate("fighters[1].hits=5;onWaterHit(fighters[1],npc.position.add(new B.Vector3(0,1,0)))")
  page.wait_for_function("fighters[1].down>9 && npc.position.y<-.4")
  page.screenshot(path=out/"seated-laugh.png",scale="css")
  assert page.evaluate("fighters[1].down>0 && fighters[1].gun===null && fighters[1].hits===0")
  page.wait_for_function("fighters[1].down===0",timeout=40000)
  assert not errors,errors
  (out/"result.txt").write_text("Two guns, player pickup, shot hit, wetness, NPC pickup and return fire, six-hit seated reaction and recovery passed. Screenshots available for visual inspection.\n")
  browser.close()
