# Game 2 review branch

Work from `dave-preview` when testing a change outside Work. The game starts from the same snapshot as production when this branch is created. A push here runs the browser review. The job has read-only repository access and does not publish. Keep each proposed change in one commit. Use the commit SHA to match a build, a screenshot, and the files under review.

## With Dave

Give Dave the latest commit or relevant files, one requested result, and any screenshot of the issue. Ask for the exact edits or commit plus a way to reproduce and check the outcome. If his session can only read GitHub, open the branch in [GitHub's browser editor](https://github.dev/Nonoremorse32/Game-2/tree/dave-preview) and commit his edits on the review branch. The game review runs automatically. Inspect the actual results before promoting a change.

## What the review covers

The [Actions tab](https://github.com/Nonoremorse32/Game-2/actions) shows whether Game 2 loaded at phone dimensions and exercised greet, walk, run, and idle. An archive on the run contains player face, three-quarter, both sides, and back views, plus an NPC view. A passing check proves those functions ran. It takes a visual comparison with the baseline to judge whether paint or geometry looks better, and Safari on an actual phone to judge device performance.

Cloudflare can provide an in-browser preview of the same game branch if Preview Builds are enabled. Use the preview URL from that build or its pull request. Production remains tied to `main`.
