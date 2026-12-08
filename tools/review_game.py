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
            page.goto(url, wait_until="domcontentloaded")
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
        expect(page.locator("#status")).to_contain_text(expected_status, timeout=45_000)
        if release.get("barbaraHeadPath"):
            assert page.evaluate("actors.length === 4 && actors[3] === barbaraRoot && barbaraRoot.isEnabled() && !!visuals[3]?.character"), "Barbara was not spawned"
            head_parts = page.evaluate("""() => {
              const meshes = s.meshes.filter(m => m.name.startsWith('barbara-'));
              return meshes.filter(m => m.material?.name === 'Barbara eyes').map(m =>
                [m.morphTargetManager?.getTarget(0)?.name, m.morphTargetManager?.getTarget(1)?.name]);
            }""")
            assert head_parts == [["Blink", "Glance"], ["Blink", "Glance"]], head_parts
            assert page.evaluate(r"""() => {
              const sculpt = s.meshes.find(m => m.name.startsWith('barbara-') && m.material?.name === 'Barbara painted sculpt');
              const locks = s.meshes.find(m => m.name.startsWith('barbara-') && m.material?.name === 'Barbara loose locks');
              const tips = new Set(locks.skeleton.bones.filter(b => /HairTip\.(R|L|InnerR|Center|InnerL)$/.test(b.name)).map(b => b.getIndex()));
              const ids = locks.getVerticesData(B.VertexBuffer.MatricesIndicesKind);
              const weights = locks.getVerticesData(B.VertexBuffer.MatricesWeightsKind);
              const activeTips = new Set(Array.from(weights,(weight,i) => weight > .2 && tips.has(ids[i]) ? ids[i] : -1));
              return sculpt.morphTargetManager.getTarget(2).name === 'Smile' &&
                tips.size === 5 && [...tips].every(id => activeTips.has(id));
            }"""), "Barbara's smile or independent hair weights failed to load"
            motion = page.evaluate("""() => {
              const character = visuals[3].character;
              const hair = character.joint('HairTip.R');
              const center = character.joint('HairTip.Center');
              const root = character.joint('Hair.R');
              const head = character.joint('Head');
              const offset = () => B.Vector3.Distance(root.getAbsolutePosition(), head.getAbsolutePosition());
              const eye = s.meshes.find(m => m.name.startsWith('barbara-') && m.material?.name === 'Barbara eyes');
              const blink = eye.morphTargetManager.getTarget(0);
              let peakBlink = 0;
              for (let i = 0; i < 120; i++) {
                character.pose('idle', 1/60);
                peakBlink = Math.max(peakBlink, blink.influence);
              }
              const originalYaw = barbaraRoot.rotation.y;
              s.onAfterAnimationsObservable.notifyObservers(s);
              const rest = hair.rotationQuaternion.clone();
              const centerRest = center.rotationQuaternion.clone();
              const rootOffset = offset();
              let anchorDrift = 0;
              for (let i = 0; i < 20; i++) {
                barbaraRoot.rotation.y += .022;
                character.pose('walk', 1/60);
                s.onAfterAnimationsObservable.notifyObservers(s);
                anchorDrift = Math.max(anchorDrift, Math.abs(offset()-rootOffset));
              }
              barbaraRoot.rotation.y = originalYaw;
              character.pose('idle');
              const tipMotion = 1-Math.abs(B.Quaternion.Dot(rest,hair.rotationQuaternion));
              const centerMotion = 1-Math.abs(B.Quaternion.Dot(centerRest,center.rotationQuaternion));
              return {peakBlink, anchorDrift, tipMotion, centerMotion};
            }""")
            assert motion["peakBlink"] > .75 and motion["tipMotion"] > .0001 and motion["centerMotion"] > .00005 and abs(motion["centerMotion"]-motion["tipMotion"]) > .00001 and motion["anchorDrift"] < .005, motion
            print("Barbara spawned with blink, glance, smile, and weighted hair tips", flush=True)
        expect(page.locator("#view")).to_be_visible()
        expect(page.locator("#release")).to_contain_text("Build " + release["version"])
        expect(page.locator("#release")).to_contain_text(release["commit"][:7])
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
