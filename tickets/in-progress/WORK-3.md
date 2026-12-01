---
title: Activity recording and FIT export
priority: high
size: M
labels: [activity-export]
created: 2026-10-01
---

As a user, when I complete or stop a workout, I can download the ride as a `.fit` file, which I can
then import into Garmin Connect, Strava, intervals.icu, etc.

First part of the activity export, split into:
- WORK-3 (this ticket): recording + FIT export + download
- WORK-18: Garmin Connect import shortcut
- WORK-19: direct upload to Garmin Connect

## Recording
- An activity recorder samples the ride once per second while the runner is running: power,
  cadence, speed, heart rate, target power.
- It records pauses and resumes, so the file has timer time (moving) vs elapsed time.
- Each workout segment becomes a lap.
- Distance is accumulated from speed (indoor, no GPS).
- Finished activities are stored in IndexedDB (last N kept).

## FIT file
- Sport `cycling`, sub-sport `indoor_cycling`.
- Messages: `file_id`, `device_info`, `event` (timer start/stop), `record` (1 Hz), `lap` per segment,
  `session`, `activity`.
- Session and lap summaries: duration, distance, avg/max power, avg/max cadence, avg/max heart rate,
  total work (kJ), calories.

## UX
- On the end-of-workout screen: a "Download .FIT" button.

## Acceptance criteria
- The downloaded file imports into Garmin Connect as an indoor cycling activity with power,
  cadence and heart rate charts and one lap per segment.
- The encoded file decodes back (round-trip test) with the expected records, laps and session.
- Pauses don't count in moving time.
