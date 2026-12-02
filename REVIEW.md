# Game 2 review branch

Work from `dave-preview` when testing a change outside Work. The game starts from the same snapshot as production when this branch is created. A push here runs the browser review. The job has read-only repository access and does not publish. Keep each proposed change in one commit. Use the commit SHA to match a build, a screenshot, and the files under review.

## With Dave

Give Dave the latest commit or relevant files, one requested result, and any screenshot of the issue. Ask for the exact edits or commit plus a way to reproduce and check the outcome. If his session can only read GitHub, open the branch in [GitHub's browser editor](https://github.dev/Nonoremorse32/Game-2/tree/dave-preview) and commit his edits on the review branch. The game review runs automatically. Inspect the actual results before promoting a change.

## What the review covers

The [Actions tab](https://github.com/Nonoremorse32/Game-2/actions) shows whether Game 2 loaded at phone dimensions and exercised greet, walk, run, and idle. An archive on the run contains player face, three-quarter, both sides, and back views, plus an NPC view and two paused walk poses. The run also checks the SHA-256 of the GLB actually fetched by the default game against the file in the candidate commit. A passing check proves those functions ran. It takes a visual comparison with the baseline to judge whether paint or geometry looks better, and Safari on an actual phone to judge device performance.

Cloudflare can provide an in-browser preview of the same game branch if Preview Builds are enabled. Use the preview URL from that build or its pull request. Production remains tied to `main`.


## Character changes that actually show up

Game 2 boots from `index.html`, which loads `characters.js`. The default character call there loads `assets/character.glb` for both actors. A Blender export in a temp folder, a GitHub Actions archive, or a file imported by hand does not replace that asset. Export the candidate to `assets/character.glb` in the preview commit. Review the same camera angles from the baseline and candidate, including both paused walk poses. Keep the strongest verified change in the preview branch until Matt approves publishing.

The build reads `assets/character.glb` from the commit and creates a uniquely named file from its contents. The preview displays the commit and model IDs under the status text. The browser job checks rendering and writes screenshots. The separate deployed-preview job automatically compares the public URL against the commit, and reports its own result. You can also run `python tools/verify_release.py <preview-url>` from the candidate checkout for HTTP verification or `python tools/review_game.py --url <preview-url>` for browser verification.
