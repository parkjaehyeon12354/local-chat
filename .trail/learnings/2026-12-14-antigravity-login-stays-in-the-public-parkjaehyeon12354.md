---
title: "Antigravity login is in the public repo, its Google client values are not; commits go straight to master"
author: Parkjaehyeon12354
date: 2026-12-14
branch: master
cost: { minutes: 1, tokens: 1198 }
id: l-3ca3e941
scope: repo
status: active
src: agent
touches:
  - server.py
---

## Decided
- The unofficial Antigravity (Google) login code stays in the public repo (user's call, account-ban risk disclosed), but the Antigravity app's OAuth client id/secret live only in a gitignored `ag-client.json` next to server.py. The APK build copies that file in when present.
- Commits go straight to master (matches the repo's history), no feature branch.

## Tried and ruled out
- Committing the client secret in server.py: GitHub push protection blocked it as a Google OAuth client secret, so the values moved to the gitignored file instead of asking the owner to allow it.
- Leaving the whole Antigravity feature out of the repo: offered, the user declined.
- A Claude Pro/Max OAuth login inside the app: not built. Anthropic limits subscription OAuth to its own clients and detects others, so making it work would mean evading those controls. Claude in the app goes through the pasted `claude setup-token` field (same ToS risk, the user's call) or an Anthropic API key under 「API 직접 추가」.

## Watch out
- Never put the client values back in a tracked file; a fresh clone without `ag-client.json` still runs, only the Antigravity button reports the missing file.
- On Android the browser's OAuth callback arrives while the app is in the background, where network is blocked: the callback only stores the code and the settings page finishes login when the app is back in front.

In the code:
- server.py: `_agc` / AG_CLIENT / AG_SECRET read from ag-client.json, the ag_* functions, `_ag["code"]`; set_claude_token / load_claude_token; Handler._foreign (Host/Origin guard).
- android/app/build.gradle: copyServer includes ag-client.json.
