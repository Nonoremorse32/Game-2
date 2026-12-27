from urllib.parse import urljoin
import argparse
import functools
import hashlib
import http.server
import json
import subprocess
import os
from pathlib import Path
import threading
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def review(url, output, release):
    model_path = "/" + release["modelPath"]
    expected_digest = release["modelSha256"]
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=["--enable-unsafe-swiftshader"])
        page = browser.new_page(
            viewport={"width": 390, "height": 760},
            device_scale_factor=3,
            is_mobile=True,
            has_touch=True,
        )
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        with page.expect_response(
            lambda response: urlsplit(response.url).path.endswith(model_path),
            timeout=45_000,
        ) as requested_model:
            page.goto(urljoin(url, '?island=test'), wait_until="domcontentloaded")
        loaded_model = requested_model.value
        if not loaded_model.ok:
            raise RuntimeError(f"Game requested {loaded_model.url}, which returned HTTP {loaded_model.status}")
        actual_digest = hashlib.sha256(loaded_model.body()).hexdigest()
        if actual_digest != expected_digest:
            raise RuntimeError(f"{loaded_model.url} served {actual_digest}; this commit expects {expected_digest}")
        proof = f"Game loaded {loaded_model.url}\nSHA-256 {actual_digest}\n"
        print(proof)
        (output / "loaded-model.txt").write_text(proof)

        expected_status = "Jade (player) + Ivy ready" if release.get("ivyPath") else "Jade ready"
        if release.get("harleyV2Path"):
            expected_status = "Jade (player) + Ivy + Harley ready"
        if release.get("barbaraHeadPath"):
            expected_status = "Jade (player) + Ivy + Harley + Barbara ready"
        if release.get("victoriaHeadPath"):
            expected_status = "Chloe ready"
        if release.get("cleanWardrobePath"):
            page.wait_for_function("""() => {
                const c=visuals[0]?.character;const body=s.meshes.find(m=>m.name.startsWith('player-')&&m.material?.name==='Fitted body skin'&&m.isEnabled());
                return actors[0]?.metadata?.cleanWardrobe===true && c?.coverageCount>=20 && !!c.joint("HairTip.L") && c.closetOutfit?.top==="base" && body?.getTotalIndices()===65164*3;
            }""", timeout=120_000)
            page.wait_for_function("actors.length>=4 && !!visuals[3]?.character", timeout=120_000)
            page.evaluate("""() => {const p=window.game2ClosetBounds; player.position.x=p.x; player.position.z=p.z+1.2; window.gameHudAction('interact');}""")
            expect(page.locator("#harley-closet")).to_be_visible()
            for slot,items in (("top",("midnight","riot","sugar","neon","velvet","bandit","base")),("bottom",("midnight","riot","sugar","neon","velvet","bandit","base")),("shoes",("midnight","riot","sugar","neon","velvet","bandit","none")),("head",("star","spark","none"))):
                page.locator(f'#harley-closet [data-slot="{slot}"]').click()
                for item in items:
                    button=page.locator(f'#harley-closet [data-item-slot="{slot}"][data-item="{item}"]')
                    if item not in ("none","base"): expect(button.locator('[role="img"]')).to_have_count(1)
                    button.click()
                    assert page.evaluate("""([slot,id]) => visuals[0].character.closetOutfit[slot]===id && (id==='none'||s.meshes.some(m=>m.material?.name?.startsWith('ClosetItem|'+slot+'|'+id+'|')&&m.isEnabled())) && !s.meshes.some(m=>m.material?.name?.startsWith('ClosetItem|'+slot+'|')&&!m.material.name.startsWith('ClosetItem|'+slot+'|'+id+'|')&&m.isEnabled())""",[slot,item])
            page.locator('#harley-closet [data-slot="top"]').click()
            page.locator('#harley-closet [data-item="riot"]').click()
            page.locator('#harley-closet [data-slot="bottom"]').click()
            page.locator('#harley-closet [data-item="sugar"]').click()
            page.locator('#harley-closet [data-slot="shoes"]').click()
            page.locator('#harley-closet [data-item="bandit"]').click()
            assert page.evaluate("""() => {const a=visuals[0].character.closetOutfit;return a.top==='riot'&&a.bottom==='sugar'&&a.shoes==='bandit'}""")
            page.locator("#harley-closet").get_by_text("Close", exact=True).click()
            print("Clean source body and 20 independent clothing choices; mix and match verified", flush=True)
            gait=page.evaluate("""() => {
                const c=visuals[0].character;
                c.pose('walk',.35,1);
                const group=s.animationGroups.find(g=>g.name==='player-walk');
                if(!group) return {missing:true};
                const feet=['L','R'].map(side=>c.joint('Foot.'+side));
                const samples=[];
                for(let i=0;i<16;i++){
                    group.goToFrame(group.from+(group.to-group.from)*i/16);
                    samples.push(feet.map(j=>{j.computeWorldMatrix(true);const p=j.getAbsolutePosition();return [p.x,p.y,p.z]}));
                }
                c.pose('idle',.4,1);
                return {samples,walkSpeed:c.walkSpeed,frames:group.to-group.from};
            }""")
            assert not gait.get("missing") and gait["frames"]>0 and gait["walkSpeed"]>0, gait
            (output / "clean-gait-report.json").write_text(json.dumps(gait, indent=2))
            print("Clean player gait clip sampled at 16 phases", flush=True)
        elif release.get("victoriaHeadPath"):
            page.wait_for_function("""() => {
              try {
                const c=visuals[0]?.character;
                return !!c?.joint("Head") && s.meshes.some(m=>m.name.startsWith("player-")&&m.material?.name==="Victoria original full-detail clay sculpt"&&m.isEnabled());
              } catch (e) { return false; }
            }""", timeout=120_000)
        else:
            expect(page.locator("#status")).to_contain_text(expected_status, timeout=60_000)
        if release.get("victoriaHeadPath"):
            import base64
            for mode in ("static", "baseline", "no-contact"):
                check = browser.new_page(viewport={"width": 760, "height": 760}, device_scale_factor=1)
                check.add_init_script(f"globalThis.__chloeHairReviewMode = {json.dumps(mode)}")
                check.goto(urljoin(url, '?island=test'), wait_until="domcontentloaded")
                check.wait_for_function("""() => {
              try {
                const c=visuals[0]?.character;
                return !!c?.joint("Head") && s.meshes.some(m=>m.name.startsWith("player-")&&m.material?.name==="Victoria original full-detail clay sculpt"&&m.isEnabled());
              } catch (e) { return false; }
            }""", timeout=120_000)
                frames = check.evaluate("""() => {
                  const original=s.activeCamera, actor=actors[0], character=visuals[0].character;
                  const enabled=actors.map(a=>a.isEnabled());
                  actors.forEach(a=>a.setEnabled(a===actor));
                  const camera=new B.ArcRotateCamera('chloe-review',0,Math.PI/2,1.65,B.Vector3.Zero(),s);
                  camera.minZ=.025;camera.fov=.55;s.activeCamera=camera;
                  const canvas=document.getElementById('view'),thumb=document.createElement('canvas');
                  thumb.width=480;thumb.height=480;const ctx=thumb.getContext('2d');
                  const result={};
                  function shot(name,angle,radius,drop){
                    const head=character.joint('Head');head.computeWorldMatrix(true);
                    camera.target.copyFrom(head.getAbsolutePosition());camera.target.y-=drop;
                    camera.alpha=angle-actor.rotation.y;camera.radius=radius;
                    camera.beta=Math.PI/2;s.render();
                    const size=Math.min(canvas.width,canvas.height);
                    ctx.drawImage(canvas,(canvas.width-size)/2,(canvas.height-size)/2,size,size,0,0,480,480);
                    result[name]=thumb.toDataURL('image/png').split(',')[1];
                  }
                  for(const [name,angle] of [['front',Math.PI/2],['left',0],['back',-Math.PI/2],['right',Math.PI]]){
                    shot(name,angle,1.8,.19);
                    shot(name+'-neck',angle,.88,.10);
                  }
                  s.activeCamera=original;camera.dispose();actors.forEach((a,i)=>a.setEnabled(enabled[i]));
                  return result;
                }""")
                for name, encoded in frames.items():
                    (output / f"chloe-{mode}-{name}.png").write_bytes(base64.b64decode(encoded))
                check.close()
        if release.get("victoriaHeadPath") and not release.get("cleanWardrobePath"):
            victoria = page.evaluate("""() => {
              const c=visuals[0]?.character;
              const neck=s.meshes.find(m=>m.name.startsWith("player-")&&m.material?.name==="Victoria original full-detail clay sculpt");
              const sculpt=s.meshes.find(m=>m.name.startsWith("player-")&&m.material?.name==="Victoria original full-detail clay sculpt");
              const bone=neck?.skeleton?.bones.find(b=>b.name.endsWith("Neck")),idx=bone?.getIndex?.(),ji=neck?.getVerticesData(B.VertexBuffer.MatricesIndicesKind),jw=neck?.getVerticesData(B.VertexBuffer.MatricesWeightsKind);let neckVertices=0;if(ji&&jw&&idx>=0)for(let i=0;i<ji.length;i++)if(ji[i]===idx&&jw[i]>.05)neckVertices++;
              return {neck:neckVertices>20,neckVertices,vertices:sculpt?.getTotalVertices()||0,head:!!c?.joint("Head"),tails:["R","L"].every(side=>["Hair.","HairMid.","HairTip."].every(n=>!!c?.joint(n+side)))};
            }""")
            assert victoria["neck"] and victoria["vertices"]>=12000 and victoria["head"] and victoria["tails"], victoria
            print("Victoria neck and hair rig:", victoria, flush=True)
        if release.get("harleyV2Path"):
            outfit = page.evaluate("""() => {
              const layers=s.meshes.filter(m=>m.name.startsWith('third-garment-')&&m.material?.name.startsWith('third-harlequin-costume-'));
              return {count:layers.length,enabled:layers.every(m=>m.isEnabled()&&m.isVisible&&m.visibility>0),
                triangles:layers.reduce((n,m)=>n+(m.getIndices()?.length||0)/3,0),
                skinned:layers.every(m=>!!m.skeleton), tailored:layers.every(m=>m.metadata?.tailoredPanels===true), bottomConstruction:layers.find(m=>m.name==='third-garment-bikini-bottom')?.metadata?.construction, cuffs:s.meshes.filter(m=>m.name.startsWith("third-upper-arm-band-")&&m.isEnabled()).length, items:layers.map(m=>m.metadata?.wardrobeItem), reported:visuals[2]?.character?.coverageCount};
            }""")
            assert sorted(i["id"] for i in outfit["items"])==["harley-bikini-bottom","harley-bikini-top","harley-knee-socks"] and sorted(i["slot"] for i in outfit["items"])==["base-bottom","base-top","feet"] and all(i["fabricThickness"]==.0030 and i["transferable"] and i["collectible"] for i in outfit["items"]), outfit
            assert outfit["bottomConstruction"]=="single-fitted-shell" and outfit["count"]==3 and outfit["tailored"] and outfit["cuffs"]==2 and outfit["enabled"] and outfit["triangles"]>100 and outfit["skinned"] and outfit["reported"]==outfit["count"], outfit
            print("Harley outfit render geometry:", outfit, flush=True)
            anatomy = page.evaluate("globalThis.game2HarleyFormReport")
            assert anatomy and anatomy["vertices"] > 100 and 0.001 < anatomy["maxDisplacement"] <= 0.028001 and anatomy["unsafeTriangles"] == 0, anatomy
            assert all(n > 0 for n in anatomy["regionCounts"].values()), anatomy
            assert all(n > 0 for n in anatomy["pelvicCounts"].values()), anatomy
            assert all(n > 0 for n in anatomy["broadCounts"].values()), anatomy
            print("Harley anatomy geometry:", anatomy, flush=True)
            clothing = page.evaluate("""() => {
              const protect=document.getElementById('clothing-protection'),test=document.getElementById('model-test-mode');
              const initial=protect.getAttribute('aria-pressed')==='true'&&test.getAttribute('aria-pressed')==='false';
              const layers=s.meshes.filter(m=>m.name.startsWith('third-garment-'));
              const base=layers.filter(m=>m.metadata?.wardrobeItem?.slot?.startsWith('base-'));
              const outer=s.meshes.filter(m=>m.name==='third-garment-knee-socks'||m.name.startsWith('third-upper-arm-band-'));
              protect.click();const unprotected=protect.getAttribute('aria-pressed')==='false'&&base.every(m=>m.isEnabled());
              test.click();const inspection=base.length===2&&base.every(m=>m.isEnabled())&&outer.length===3&&outer.every(m=>!m.isEnabled());
              test.click();protect.click();
              return {initial,unprotected,inspection,restored:layers.every(m=>m.isEnabled())&&outer.every(m=>m.isEnabled())};
            }""")
            assert all(clothing.values()), clothing
            print("Clothing settings:", clothing, flush=True)
        if release.get("barbaraHeadPath"):
            assert page.evaluate("actors.length === 4 && actors[3] === barbaraRoot && barbaraRoot.isEnabled() && !!visuals[3]?.character"), "Barbara was not spawned"
            report = page.evaluate("""() => {
              const character = visuals[3].character;
              const hair = s.meshes.find(m => m.name.startsWith('barbara-') && m.material?.name === 'Barbara loose hair');
              const face = s.meshes.find(m => m.name.startsWith('barbara-') && m.material?.name === 'Barbara painted sculpt');
              if(!hair?.skeleton || !face || face.skeleton) throw Error('Expected separately rigged hair and a rigid face');
              const positions=hair.getVerticesData(B.VertexBuffer.PositionKind);
              const weights=hair.getVerticesData(B.VertexBuffer.MatricesWeightsKind);
              const joints=hair.getVerticesData(B.VertexBuffer.MatricesIndicesKind);
              const headBone=hair.skeleton.bones.find(bone=>bone.name.replace('barbara-','')==='Head');
              const headJoint=headBone?.getIndex();
              if(!(headJoint>=0)) throw Error('Head skin joint index missing');
              let crownVertices=0, freeVertices=0;
              const highest=positions.reduce((max,y,i)=>i%3===1?Math.max(max,y):max,-Infinity);
              for(let i=0;i<positions.length/3;i++){
                let headWeight=0;
                for(let slot=0;slot<4;slot++) if(joints[i*4+slot]===headJoint) headWeight+=weights[i*4+slot];
                if(positions[i*3+1]>highest-.015){
                  crownVertices++;
                  if(headWeight<.999) throw Error('Crown should be fixed to Barbara’s head: '+JSON.stringify({headJoint,headWeight,highest,y:positions[i*3+1],joints:Array.from(joints.slice(i*4,i*4+4))}));
                }else if(headWeight<.05) freeVertices++;
              }
              if(!crownVertices || !freeVertices) throw Error('Expected fixed roots and free lengths');
              const tip=character.joint('HairTip.L');
              const middle=character.joint('HairMid.L');
              if(!tip || !middle) throw Error('Ivy-style hair chain is missing');
              function rotationDelta(node,rest){
                return 2*Math.acos(Math.min(1,Math.abs(B.Quaternion.Dot(node.rotationQuaternion,rest))));
              }
              const neck=s.meshes.find(m=>m.name.startsWith('barbara-')&&m.material?.name==='Barbara neck junction');
              const eyes=s.meshes.filter(m=>m.name.startsWith('barbara-')&&m.material?.name==='Barbara eyes');
              if(neck?.skeleton!==hair.skeleton||eyes.length!==2) throw Error('Expected a skinned neck and two animated eyes');
              const oldPosition=barbaraRoot.position.clone(), oldRotation=barbaraRoot.rotation.y;
              const original=s.activeCamera;
              const camera=new B.ArcRotateCamera('barbara-review',0,1.48,1.57,B.Vector3.Zero(),s);
              camera.minZ=.06;
              s.activeCamera=camera;
              const visible=actors.map(actor=>actor.isEnabled());
              actors.forEach(actor=>actor.setEnabled(actor===barbaraRoot));
              const canvas=document.querySelector('#view');
              const thumbnail=document.createElement('canvas');
              thumbnail.width=204;thumbnail.height=222;
              const context=thumbnail.getContext('2d');
              const images={};
              function frame(name,angle) {
                barbaraRoot.computeWorldMatrix(true);
                const head=character.joint('Head');
                head.computeWorldMatrix(true);
                camera.target.copyFrom(head.getAbsolutePosition());
                camera.target.y-=.035;
                camera.alpha=angle-barbaraRoot.rotation.y;
                s.render();
                const W=canvas.width,H=canvas.height;
                const width=Math.min(W,H*.48),height=width*222/204;
                context.drawImage(canvas,(W-width)/2,(H-height)/2,width,height,0,0,204,222);
                images[name]=thumbnail.toDataURL('image/jpeg',.70).split(',')[1];
              }
              for(let i=0;i<100;i++) character.pose('idle',1/60);
              let narrowestEye=1;
              for(let i=0;i<275;i++){
                character.pose('idle',1/60);
                const scale=eyes[0].scaling.y;
                if(scale<narrowestEye){
                  narrowestEye=scale;
                  frame('blink',Math.PI/2);
                }
              }
              if(narrowestEye>.22||eyes.some(eye=>eye.scaling.y<.98)) throw Error('Blink did not close and reopen');
              frame('front-rest',Math.PI/2);
              const rest=tip.rotationQuaternion.clone(), midRest=middle.rotationQuaternion.clone();
              frame('profile-rest',.18);
              frame('back-rest',-Math.PI/2);
              const visual=visuals[3];
              const turnHeading=barbaraRoot.rotation.y+Math.PI*.68;
              let right=0;
              for(let i=0;i<24;i++){
                walk(barbaraRoot,visual,Math.sin(turnHeading),Math.cos(turnHeading),1.17,1/60);
                s.onAfterAnimationsObservable.notifyObservers(s);
                right=Math.max(right,rotationDelta(tip,rest));
              }
              frame('back-turn',-Math.PI/2);
              let trail=0, bend=0;
              for(let i=0;i<42;i++){
                walk(barbaraRoot,visual,Math.sin(turnHeading),Math.cos(turnHeading),2.45,1/60);
                s.onAfterAnimationsObservable.notifyObservers(s);
                trail=Math.max(trail,rotationDelta(tip,rest));
                bend=Math.max(bend,rotationDelta(middle,midRest));
              }
              frame('profile-running',.18);
              for(let i=0;i<13;i++) walk(barbaraRoot,visual,0,0,0,1/60);
              frame('profile-after-stop',.18);
              for(let i=0;i<72;i++) walk(barbaraRoot,visual,0,0,0,1/60);
              frame('profile-settled',.18);
              const settled=rotationDelta(tip,rest);
              barbaraRoot.position.copyFrom(oldPosition);
              barbaraRoot.rotation.y=oldRotation;
              character.pose('idle');
              s.activeCamera=original;
              camera.dispose();
              actors.forEach((actor,i)=>actor.setEnabled(visible[i]));
              return {right,trail,bend,settled,images};
            }""")
            assert report["right"] > .03 and report["trail"] > .04 and report["bend"] > .02 and report["settled"] < .06, {k:v for k,v in report.items() if k!="images"}
            import base64
            for name, image in report["images"].items():
                (output / f"barbara-{name}.jpg").write_bytes(base64.b64decode(image))
                if os.environ.get("BARBARA_REVIEW_ONLY"):
                    print(f"BARBARA_FRAME {name} {image}", flush=True)
            print("Barbara's hair swept through a turn and settled after a run", flush=True)
            optics=page.evaluate("""() => {
              const character=visuals[3].character;
              const meshes=s.meshes.filter(m=>m.name.startsWith('barbara-')&&/^Barbara glasses (frame|lenses)$/.test(m.material?.name||''));
              const lens=meshes.find(m=>m.material.name==='Barbara glasses lenses');
              const frame=meshes.find(m=>m.material.name==='Barbara glasses frame');
              const shown=meshes.length===2&&meshes.every(m=>m.isEnabled());
              character.setMaskWorn(true);
              const hidden=meshes.every(m=>!m.isEnabled());
              character.setMaskWorn(false);
              const restored=meshes.every(m=>m.isEnabled());
              return {shown,hidden,restored,count:character.glassesCount,alpha:lens?.material.alpha,frame:frame?.getTotalVertices(),lens:lens?.getTotalVertices()};
            }""")
            assert optics["shown"] and optics["hidden"] and optics["restored"] and optics["count"]==2 and optics["frame"]>0 and optics["lens"]>0 and 0<optics["alpha"]<.15, optics
            print("Barbara glasses: transparent lenses, fitted frame and mask visibility passed", flush=True)
            ear_report=page.evaluate("""() => {
              const ears=s.meshes.filter(m=>m.name.startsWith('barbara-')&&m.material?.name==='Barbara sculpted ear');
              return ears.map(m=>({vertices:m.getTotalVertices(),enabled:m.isEnabled(),height:m.getBoundingInfo().boundingBox.extendSize.y*2,paint:!!m.getVerticesData(B.VertexBuffer.ColorKind)}));
            }""")
            assert len(ear_report)==2 and all(e["vertices"]>800 and e["enabled"] and  .065<e["height"]<.08 and e["paint"] for e in ear_report), ear_report
            print("Barbara: two detailed painted ears attached to head", flush=True)
            lock_report=page.evaluate("""() => s.meshes.filter(m=>m.name.startsWith('barbara-')&&m.material?.name==='Barbara temple hair').map(m=>({vertices:m.getTotalVertices(),paint:!!m.getVerticesData(B.VertexBuffer.ColorKind),rigid:!m.skeleton}))""")
            assert len(lock_report)==4 and all(l["vertices"]>1200 and l["paint"] and l["rigid"] for l in lock_report), lock_report
            print("Barbara: four fuller painted temple layers fitted over ear and glasses area", flush=True)


            if os.environ.get("BARBARA_REVIEW_ONLY"):
                browser.close()
                return
        expect(page.locator("#view")).to_be_visible()
        expect(page.locator("#release")).to_have_text(release["version"])
        expect(page.locator("#release")).to_have_attribute("data-commit", release["commit"])
        page.evaluate("""() => {
          player.rotation.y = cam.alpha - Math.PI / 2;
          npc.position.set(0, 0, 1.9);
        }""")
        page.locator("#greet").tap()
        page.wait_for_function("greeting > 0")
        page.wait_for_function("greeting === 0")
        page.keyboard.down("w")
        page.wait_for_function("s.animationGroups.some(g => g.name === 'player-Walk' && g.isPlaying)")
        assert page.evaluate("""() => {
          const walk = s.animationGroups.find(g => g.name === 'player-Walk');
          const pitch = name => walk.targetedAnimations.find(t => t.target.name.endsWith(name))
            .animation.getKeys().map(k => k.value.toEulerAngles().x);
          const range = values => Math.max(...values)-Math.min(...values);
          const right = pitch('UpperArm.R'), left = pitch('UpperArm.L');
          return range(right)>.61 && range(left)>.61
            && right.reduce((sum,value,i) => sum+value*left[i],0)<0
            && ['Forearm.R','Forearm.L'].every(joint => range(pitch(joint))>.32);
        }""")
        page.keyboard.down("Shift")
        page.wait_for_function("s.animationGroups.some(g => g.name === 'player-Run' && g.isPlaying)")
        page.keyboard.up("Shift")
        page.keyboard.up("w")
        page.wait_for_function("s.animationGroups.some(g => g.name === 'player-Idle' && g.isPlaying)")
        assert page.evaluate(r"""() => s.skeletons.length === actors.length && s.skeletons.every(skeleton =>
          skeleton.bones.filter(bone => /(?:Index|Middle|Ring|Little|Thumb)[123]\.[RL]$/.test(bone.name)).length === 30 &&
          skeleton.bones.filter(bone => /(?:Hair|ChestSoft|HipSoft)\.[RL]$/.test(bone.name)).length === 6)
        """)
        page.locator("#jump").tap()
        page.wait_for_function("player.position.y > .12 && s.animationGroups.some(g => g.name === 'player-jump' && g.isPlaying)")
        page.wait_for_function("jumpTime === 0")
        page.locator("#dance").tap()
        page.wait_for_function("s.animationGroups.some(g => g.name === 'player-dance' && g.isPlaying)")
        page.locator("#dance").tap()
        page.evaluate("npc.position.copyFrom(player.position); npc.position.z += 1.2")
        page.locator("#drag").tap()
        page.wait_for_function("dragging && s.animationGroups.some(g => g.name === 'npc-drag' && g.isPlaying)")
        page.locator("#drag").tap()
        page.wait_for_function("!dragging")
        page.wait_for_function("s.animationGroups.some(g => g.name === 'player-Idle' && g.isPlaying)")
        page.evaluate("""() => {
          player.position.set(0, 0, 0);
          player.rotation.y = 0;
          npc.position.set(0, 0, .78);
          npc.rotation.y = Math.PI;
          cam.alpha = .18;
          cam.beta = 1.42;
        }""")
        assert page.evaluate("visuals[0].character.chestCenters().every(center=>contactAtChest(player,center)===0)")
        page.locator("#hug").tap()
        page.wait_for_function("""hugSession && hugSession.elapsed >= 1.25 &&
          s.animationGroups.filter(g => g.name.endsWith('hug') && g.isPlaying).length === 2""")
        assert page.evaluate("B.Vector3.Distance(player.position, npc.position) < .46")
        hands=page.evaluate("hugSession.handErrors")
        print(f"Hug palm errors: {hands}",flush=True)
        assert len(hands)==4 and max(hands)<.20,hands
        assert page.evaluate("""() => [0,1].every(i => {
          const character = visuals[i].character;
          return character.chestCenters().some(center => contactAtChest(actors[i],center)>.10)
            && ['ChestSoft.R','ChestSoft.L'].some(name => character.joint(name).scaling.z<.94);
        })""")
        page.screenshot(path=output / "hug.png", scale="css")
        page.wait_for_function("hugSession && hugSession.elapsed >= 5.15")
        page.screenshot(path=output / "hug-hold.png",scale="css")
        page.wait_for_function("hugSession && hugSession.elapsed >= 6.20")
        page.screenshot(path=output / "hug-release.png",scale="css")
        page.wait_for_function("!hugSession")
        # Test the real mobile control and both orientation-dependent contact paths.
        for kind in ("front", "back"):
            page.evaluate("""kind => {
              player.position.set(0,0,0);
              player.rotation.y=0;
              npc.position.set(0,0,.67);
              npc.rotation.y=kind==='front'?Math.PI:0;
              cam.alpha=.22; cam.beta=1.36; cam.radius=3.1;
            }""",kind)
            page.wait_for_function("relativeTap() !== null")
            assert page.evaluate("relativeTap().kind") == kind
            page.screenshot(path=output / f"tap-{kind}-before.png", scale="css")
            page.locator("#playtap").tap()
            page.wait_for_function("tapSession && tapSession.elapsed>=.21")
            page.screenshot(path=output / f"tap-{kind}-windup.png", scale="css")
            page.wait_for_function("tapSession && tapSession.elapsed>=.43")
            page.screenshot(path=output / f"tap-{kind}-contact.png", scale="css")
            page.wait_for_function("tapSession && tapSession.elapsed>=.67")
            page.screenshot(path=output / f"tap-{kind}-response.png", scale="css")
            page.wait_for_function("lastTap !== null && !tapSession")
            result=page.evaluate("lastTap")
            print(f"Tap {kind}: {result}", flush=True)
            assert result["kind"] == kind and result["hit"], result
            assert result["contactError"] < .12 and result["impactPeak"] > .045 and result["positive"] > .009 and result["negative"] < -.009 and result["reversals"] >= 2, result
            assert result["sound"], result
            page.screenshot(path=output / f"tap-{kind}-recovered.png", scale="css")
        page.evaluate("""() => {
          engine.stopRenderLoop();
          player.position.set(0, 0, 0);
          player.rotation.y = 0;
          npc.position.set(3, 0, 1);
          cam.lowerRadiusLimit = 0.7;
          densityLimit = 1.75;
          resizeGame();
        }""")
        views = [
            ("face", 1.57, 1.05, 1.50),
            ("three-quarter", 0.90, 2.4, 1.17),
            ("profile-left", 0.05, 2.65, 1),
            ("back", -1.57, 2.65, 1),
            ("profile-right", 3.10, 2.65, 1),
            ("npc", 1.57, 2.65, 1),
        ]
        for name, angle, distance, height in views:
            page.evaluate("""([name, angle, distance, height]) => {
              const actor = name === 'npc' ? npc : player;
              cam.target.set(actor.position.x, height, actor.position.z);
              cam.alpha = actor.rotation.y + angle;
              cam.beta = 1.42;
              cam.radius = distance;
              s.render();
            }""", [name, angle, distance, height])
            page.screenshot(path=output / f"{name}.png", scale="css")
        if release.get("harleyV2Path"):
            for i in range(8):
                page.evaluate("""i => {
                  cam.target.set(thirdRoot.position.x, .94, thirdRoot.position.z);
                  cam.alpha=thirdRoot.rotation.y+i*Math.PI/4;
                  cam.beta=1.43;cam.radius=2.8;s.render();
                }""", i)
                page.screenshot(path=output / f"harley-form-{i}.png", scale="css")
        for name, scene_frame in [("walk-first-step", 8), ("walk-opposite-step", 42)]:
            page.evaluate("""frame => {
              cam.target.set(player.position.x, 1, player.position.z);
              cam.alpha = player.rotation.y + 0.90;
              cam.radius = 2.65;
              player.computeWorldMatrix(true);
              const walk = s.animationGroups.find(group => group.name === 'player-Walk');
              const idle = s.animationGroups.find(group => group.name === 'player-Idle');
              idle.stop();
              walk.start(true);
              walk.goToFrame(frame);
              walk.pause();
              s.render();
            }""", scene_frame)
            page.screenshot(path=output / f"{name}.png", scale="css")
        browser.close()
        if errors:
            raise RuntimeError("\n".join(errors))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Review the Game 2 build and verify the default character bytes.")
    parser.add_argument("--url", help="Test an existing Cloudflare preview instead of serving this checkout.")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    output = root / "review"
    output.mkdir(exist_ok=True)
    subprocess.run(["node", "tools/build-release.mjs"], cwd=root, check=True)
    public = root / "dist"
    release = json.loads((public / "release.json").read_text())
    if args.url:
        review(args.url, output, release)
    else:
        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=public)
        with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            try:
                review(f"http://127.0.0.1:{server.server_port}/", output, release)
            finally:
                server.shutdown()
    if summary := os.getenv("GITHUB_STEP_SUMMARY"):
        with open(summary, "a") as file:
            file.write("The default game loaded the exact GLB in this commit. Both rigs rendered and idle, greet, walk, run, jump, dance, drag, and hug passed. "
                       "Inspect the attached views before accepting any visual changes.\n")
