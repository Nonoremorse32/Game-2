"""Verify the deployed HTML and model bytes for a Game 2 checkout."""

import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import time
from urllib.parse import urljoin


def read(url):
    response = subprocess.run(
        ["curl", "--fail", "--silent", "--show-error", "--location",
         "--max-time", "12", "--header", "Cache-Control: no-cache", url],
        capture_output=True,
    )
    if response.returncode:
        raise OSError(f"{url}: {response.stderr.decode(errors='replace').strip()}")
    return response.stdout


def verify(base_url, public, expected):
    deployed = json.loads(read(urljoin(base_url, "release.json")))
    if deployed != expected:
        raise ValueError(f"Preview reports build {deployed.get('commit')}, expected {expected['commit']}")
    if expected.get("ivyPath"):
        ivy_digest = hashlib.sha256(read(urljoin(base_url, expected["ivyPath"]))).hexdigest()
        if ivy_digest != expected["ivySha256"]:
            raise ValueError(f"Preview Ivy SHA-256 is {ivy_digest}, expected {expected['ivySha256']}")
    if expected.get("harleyV2Path"):
        digest = hashlib.sha256(read(urljoin(base_url, expected["harleyV2Path"]))).hexdigest()
        if digest != expected["harleyV2Sha256"]:
            raise ValueError("Preview Harley V2 differs from the fitted asset")
    if expected.get("cleanWardrobePath"):
        outfit_digest = hashlib.sha256(read(urljoin(base_url, expected["cleanWardrobePath"]))).hexdigest()
        if outfit_digest != expected["cleanWardrobeSha256"]:
            raise ValueError("Preview clean player differs from this build")
    if expected.get("wardrobeThumbsPath"):
        if hashlib.sha256(read(urljoin(base_url, expected["wardrobeThumbsPath"]))).hexdigest()!=expected["wardrobeThumbsSha256"]: raise ValueError('Wardrobe thumbnails differ')
    if expected.get("barbaraHeadPath"):
        head_digest = hashlib.sha256(read(urljoin(base_url, expected["barbaraHeadPath"]))).hexdigest()
        if head_digest != expected["barbaraHeadSha256"]:
            raise ValueError("Preview Barbara head asset is missing or differs from this build")
    if read(base_url) != (public / "index.html").read_bytes():
        raise ValueError("Preview HTML differs from this build")
    actual = hashlib.sha256(read(urljoin(base_url, expected["modelPath"]))).hexdigest()
    if actual != expected["modelSha256"]:
        raise ValueError(f"Preview model SHA-256 is {actual}, expected {expected['modelSha256']}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--attempts", type=int, default=1)
    args = parser.parse_args()
    if args.attempts < 1:
        parser.error("--attempts must be at least 1")

    root = Path(__file__).resolve().parents[1]
    subprocess.run(["node", "tools/build-release.mjs"], cwd=root, check=True)
    public = root / "dist"
    expected = json.loads((public / "release.json").read_text())
    base_url = args.url.rstrip("/") + "/"

    for attempt in range(args.attempts):
        try:
            verify(base_url, public, expected)
        except (OSError, ValueError) as error:
            if attempt + 1 == args.attempts:
                raise SystemExit(str(error)) from error
            print(f"Waiting for deployment: {error}", flush=True)
            time.sleep(10)
        else:
            print(f"Verified HTTP release {expected['commit']} at {base_url}")
            break
