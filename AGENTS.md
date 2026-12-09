# Game 2

Read REVIEW.md before changing the game. Use the dave-preview branch for candidate changes. The production branch is main. Publish there only with Matt's approval.

The repository is the source of truth. For model edits, read and update assets/character.glb directly from GitHub using the editing environment. Use the existing build and preview links for review. Matt plays on iPhone and wants a browser link, so keep binary export, transfer, fingerprinting, and build verification on the tooling side.

Report the commit, visible build/model IDs, a playable preview link, and exactly which checks or images you inspected. The browser job distinguishes rendering from the deployed-preview job, which checks served files. A successful build alone says nothing about whether an artistic repair looks good. If your session lacks the editing, write, or visual verification capability needed, name that blocker directly.

Use BUILD_VERSION for the simple player-visible build number. Start at .01 and increment by one for each subsequent user-facing update (.02, .03, etc.). Keep the same number for fixes needed to deliver that update. Keep the commit and model IDs alongside the number for verification.

## Permanent visible update numbering
Every user-facing Game 2 update, including a rollback or small correction, MUST increment BUILD_VERSION by one in the same commit as the change. Never reuse a previous visible update number for a distinct update. Do not claim deployment or visual verification unless checked.
