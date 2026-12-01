import { summarize, type ActivitySummary } from '../summary'
import type { Activity } from '../types'
import { FitWriter, fitTime, message } from './writer'

// Field numbers and enum values from the FIT profile (Profile.xlsx in the FIT SDK).
const MANUFACTURER_DEVELOPMENT = 255
const FILE_ACTIVITY = 4
const SPORT_CYCLING = 2
const SUB_SPORT_INDOOR_CYCLING = 6
const EVENT = { timer: 0, session: 8, lap: 9, activity: 26 }
const EVENT_TYPE = { start: 0, stop: 1, stopAll: 4 }

const FILE_ID = message(0, {
  type: { num: 0, type: 'enum' },
  manufacturer: { num: 1, type: 'uint16' },
  product: { num: 2, type: 'uint16' },
  timeCreated: { num: 4, type: 'uint32' },
})

const DEVICE_INFO = message(23, {
  timestamp: { num: 253, type: 'uint32' },
  deviceIndex: { num: 0, type: 'uint8' },
  manufacturer: { num: 2, type: 'uint16' },
  product: { num: 4, type: 'uint16' },
})

const EVENT_MESG = message(21, {
  timestamp: { num: 253, type: 'uint32' },
  event: { num: 0, type: 'enum' },
  eventType: { num: 1, type: 'enum' },
})

const RECORD = message(20, {
  timestamp: { num: 253, type: 'uint32' },
  heartRate: { num: 3, type: 'uint8' },
  cadence: { num: 4, type: 'uint8' },
  distance: { num: 5, type: 'uint32', scale: 100 },
  speed: { num: 6, type: 'uint16', scale: 1000 },
  power: { num: 7, type: 'uint16' },
})

const LAP = message(19, {
  timestamp: { num: 253, type: 'uint32' },
  messageIndex: { num: 254, type: 'uint16' },
  event: { num: 0, type: 'enum' },
  eventType: { num: 1, type: 'enum' },
  startTime: { num: 2, type: 'uint32' },
  totalElapsedTime: { num: 7, type: 'uint32', scale: 1000 },
  totalTimerTime: { num: 8, type: 'uint32', scale: 1000 },
  totalDistance: { num: 9, type: 'uint32', scale: 100 },
  totalCalories: { num: 11, type: 'uint16' },
  avgSpeed: { num: 13, type: 'uint16', scale: 1000 },
  maxSpeed: { num: 14, type: 'uint16', scale: 1000 },
  avgHeartRate: { num: 15, type: 'uint8' },
  maxHeartRate: { num: 16, type: 'uint8' },
  avgCadence: { num: 17, type: 'uint8' },
  maxCadence: { num: 18, type: 'uint8' },
  avgPower: { num: 19, type: 'uint16' },
  maxPower: { num: 20, type: 'uint16' },
  sport: { num: 25, type: 'enum' },
  subSport: { num: 39, type: 'enum' },
  totalWork: { num: 41, type: 'uint32' },
})

/** The same fields as a lap, mostly under other numbers. */
const SESSION = message(18, {
  timestamp: { num: 253, type: 'uint32' },
  messageIndex: { num: 254, type: 'uint16' },
  event: { num: 0, type: 'enum' },
  eventType: { num: 1, type: 'enum' },
  startTime: { num: 2, type: 'uint32' },
  sport: { num: 5, type: 'enum' },
  subSport: { num: 6, type: 'enum' },
  totalElapsedTime: { num: 7, type: 'uint32', scale: 1000 },
  totalTimerTime: { num: 8, type: 'uint32', scale: 1000 },
  totalDistance: { num: 9, type: 'uint32', scale: 100 },
  totalCalories: { num: 11, type: 'uint16' },
  avgSpeed: { num: 14, type: 'uint16', scale: 1000 },
  maxSpeed: { num: 15, type: 'uint16', scale: 1000 },
  avgHeartRate: { num: 16, type: 'uint8' },
  maxHeartRate: { num: 17, type: 'uint8' },
  avgCadence: { num: 18, type: 'uint8' },
  maxCadence: { num: 19, type: 'uint8' },
  avgPower: { num: 20, type: 'uint16' },
  maxPower: { num: 21, type: 'uint16' },
  firstLapIndex: { num: 25, type: 'uint16' },
  numLaps: { num: 26, type: 'uint16' },
  totalWork: { num: 48, type: 'uint32' },
})

const ACTIVITY = message(34, {
  timestamp: { num: 253, type: 'uint32' },
  totalTimerTime: { num: 0, type: 'uint32', scale: 1000 },
  numSessions: { num: 1, type: 'uint16' },
  type: { num: 2, type: 'enum' },
  event: { num: 3, type: 'enum' },
  eventType: { num: 4, type: 'enum' },
  localTimestamp: { num: 5, type: 'uint32' },
})

/** `<date>_<time>_<workout>.fit`, in local time. */
export function activityFileName(activity: Activity): string {
  const d = new Date(activity.startedAt)
  const pad = (n: number) => String(n).padStart(2, '0')
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const time = `${pad(d.getHours())}-${pad(d.getMinutes())}`
  const name = activity.workoutName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `${date}_${time}${name ? `_${name}` : ''}.fit`
}

/**
 * An indoor cycling activity file: records and timer events in time order, then the laps (one per
 * segment), the session and the activity ("summary last", as the FIT docs allow).
 */
export function encodeActivity(activity: Activity): Uint8Array<ArrayBuffer> {
  const w = new FitWriter()
  const start = fitTime(activity.startedAt)
  const end = fitTime(activity.endedAt)

  w.write(FILE_ID, {
    type: FILE_ACTIVITY,
    manufacturer: MANUFACTURER_DEVELOPMENT,
    product: 0,
    timeCreated: start,
  })
  w.write(DEVICE_INFO, {
    timestamp: start,
    deviceIndex: 0,
    manufacturer: MANUFACTURER_DEVELOPMENT,
    product: 0,
  })

  for (const span of activity.running) {
    w.write(EVENT_MESG, {
      timestamp: fitTime(span.start),
      event: EVENT.timer,
      eventType: EVENT_TYPE.start,
    })
    for (const s of activity.samples) {
      if (s.time < span.start || s.time > span.end) continue
      w.write(RECORD, {
        timestamp: fitTime(s.time),
        heartRate: s.heartRate,
        cadence: s.cadence,
        distance: s.distance,
        speed: s.speed !== undefined ? s.speed / 3.6 : undefined,
        power: s.power,
      })
    }
    w.write(EVENT_MESG, {
      timestamp: fitTime(span.end),
      event: EVENT.timer,
      eventType: EVENT_TYPE.stopAll,
    })
  }

  activity.laps.forEach((lap, i) => {
    w.write(LAP, {
      ...summaryValues(summarize(activity.samples, lap, activity.running)),
      event: EVENT.lap,
      messageIndex: i,
    })
  })

  const session = summarize(
    activity.samples,
    { start: activity.startedAt, end: activity.endedAt },
    activity.running,
  )
  w.write(SESSION, {
    ...summaryValues(session),
    event: EVENT.session,
    messageIndex: 0,
    firstLapIndex: 0,
    numLaps: activity.laps.length,
  })

  const offset = -new Date(activity.endedAt).getTimezoneOffset() * 60
  w.write(ACTIVITY, {
    timestamp: end,
    totalTimerTime: session.timerTime,
    numSessions: 1,
    type: 0,
    event: EVENT.activity,
    eventType: EVENT_TYPE.stop,
    localTimestamp: end + offset,
  })

  return w.finish()
}

/** The values laps and sessions share. */
function summaryValues(s: ActivitySummary) {
  return {
    timestamp: fitTime(s.end),
    eventType: EVENT_TYPE.stop,
    startTime: fitTime(s.start),
    totalElapsedTime: s.elapsedTime,
    totalTimerTime: s.timerTime,
    totalDistance: s.distance,
    totalCalories: s.calories,
    avgSpeed: s.avgSpeed,
    maxSpeed: s.maxSpeed,
    avgHeartRate: s.avgHeartRate,
    maxHeartRate: s.maxHeartRate,
    avgCadence: s.avgCadence,
    maxCadence: s.maxCadence,
    avgPower: s.avgPower,
    maxPower: s.maxPower,
    sport: SPORT_CYCLING,
    subSport: SUB_SPORT_INDOOR_CYCLING,
    totalWork: s.work,
  }
}
