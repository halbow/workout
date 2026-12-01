---
title: Direct upload to Garmin Connect
priority: medium
size: L
labels: [activity-export, exploration]
created: 2026-10-01
---

As a user, I can connect my Garmin account once, and each finished workout is uploaded to Garmin
Connect in one click (or automatically).

Exploration, blocked on access:
- Apply to the Garmin Connect Developer Program (the official way, used by Zwift and TrainerRoad).
  Approval mostly targets business use cases; a personal project may be refused.
- OAuth needs a client secret and Garmin's endpoints don't allow CORS, so this needs a small proxy
  (e.g. a Cloudflare Worker). The app is no longer backend-free.
- Rejected: unofficial libraries logging in with the user's Garmin password (against the ToS,
  break often, MFA issues).
- Alternative worth a look: on desktop Chrome, write the file to a USB-connected Garmin device
  (`/Garmin/NewFiles`) with the File System Access API; the device syncs it.

Depends on WORK-3.
