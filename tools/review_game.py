import functools
import http.server
import os
from pathlib import Path
import threading

from playwright.sync_api import expect, sync_playwright


def review(url, output):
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
        page.goto(url, wait_until="domcontentloaded")
        expect(page.locator("#status")).to_contain_text("Character ready", timeout=45_000)
        expect(page.locator("#view")).to_be_visible()
        page.evaluate("""() => {
          player.rotation.y = cam.alpha - Math.PI / 2;
          npc.position.set(0, 0, 1.9);
        }""")
        page.locator("#greet").tap()
        page.wait_for_function("greeting > 0")
        page.wait_for_function("greeting === 0")
        page.keyboard.down("w")
        page.wait_for_function("s.animationGroups.some(g => g.name === 'player-Walk' && g.isPlaying)")
        page.keyboard.down("Shift")
        page.wait_for_function("s.animationGroups.some(g => g.name === 'player-Run' && g.isPlaying)")
        page.keyboard.up("Shift")
        page.keyboard.up("w")
        page.wait_for_function("s.animationGroups.some(g => g.name === 'player-Idle' && g.isPlaying)")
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
        browser.close()
        if errors:
            raise RuntimeError("\n".join(errors))


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    output = root / "review"
    output.mkdir(exist_ok=True)
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=root)
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            review(f"http://127.0.0.1:{server.server_port}/", output)
        finally:
            server.shutdown()
    if summary := os.getenv("GITHUB_STEP_SUMMARY"):
        with open(summary, "a") as file:
            file.write("Game loaded, both rigs rendered, and greet, walk, run, and idle passed. "
                       "Inspect the six attached views before accepting any visual changes.\n")
