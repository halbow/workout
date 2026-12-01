---
title: Local Garmin uploader (Playwright on the Mac)
priority: medium
size: M
labels: [activity-export, exploration]
created: 2026-10-09
---

As a user, each `.fit` I download from the app ends up in Garmin Connect without manual steps,
using a small automation running on my Mac.

Personal tooling, outside the web build: `tools/garmin-uploader/` (Node + TypeScript + Playwright).

Why not from the browser: Garmin only allows its own origins (CORS). A preflight from
`https://workout.lofiso.app` gets a 403 on `sso.garmin.com` and `connectapi.garmin.com`, while
`https://connect.garmin.com` is allowed. A local process has no CORS. Driving the real website
also avoids reverse-engineering Garmin's login API (see WORK-19).

## Step 1: folder watcher (no app change)

- launchd agent watching `~/Downloads` for new `*.fit` files.
- Playwright with a persistent profile (`launchPersistentContext`, e.g. `~/.garmin-uploader-profile`),
  `channel: 'chrome'`, headed or minimized (headless risks Cloudflare blocks).
- First run opens a visible window: the user logs in by hand (MFA included). The script never
  sees or stores the password.
- Upload: open `https://connect.garmin.com/modern/import-data`, `setInputFiles()` on the file
  input, click Import, wait for the success message.
- Session expired (redirected to login): open a visible window and ask the user to log in again,
  never fill the form automatically.
- Result shown as a macOS notification (success, duplicate, failure). Keep track of uploaded
  files so a file is never uploaded twice.

## Step 2 (optional): trigger from the app

- The daemon also listens on `http://127.0.0.1:<port>`, `POST /upload` with the FIT file,
  `GET /health`.
- CORS: answer with `Access-Control-Allow-Origin: https://workout.lofiso.app` only. Reject other
  origins, and require a shared token, set once in the app settings.
- The app shows "Upload to Garmin" only if `/health` answers, then shows "Uploaded ✓" or the error.
- Check Chrome's local network access permission prompt. Safari may block https → http://127.0.0.1.

## Acceptance criteria

- After a one-time manual login, a `.fit` downloaded from the app appears in Garmin Connect
  without user action (Mac on and awake).
- No Garmin password stored anywhere.
- README in `tools/garmin-uploader/`: install, first login, launchd setup, troubleshooting.

Limits: against Garmin's ToS (automation of my own session), breaks when the import page
changes, personal use only.

Depends on WORK-3.
