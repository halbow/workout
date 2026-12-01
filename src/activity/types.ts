/** One reading per second while the workout runs. */
export interface ActivitySample {
  /** `Date.now()`. */
  time: number
  /** Watts. */
  power?: number
  /** RPM. */
  cadence?: number
  /** km/h. */
  speed?: number
  heartRate?: number
  /** Watts. Undefined during free segments. */
  targetPower?: number
  /** Meters since the start, from speed: indoors there is no GPS. */
  distance: number
}

/** A time span, `Date.now()` values. */
export interface TimeSpan {
  start: number
  end: number
}

/** One workout segment. Pauses inside it are part of the lap. */
export interface ActivityLap extends TimeSpan {
  segmentIndex: number
}

/** A recorded ride, what gets exported. */
export interface Activity {
  id: string
  workoutName: string
  outcome: 'finished' | 'stopped'
  startedAt: number
  endedAt: number
  /** When the workout clock ran: the gaps are pauses. */
  running: TimeSpan[]
  laps: ActivityLap[]
  samples: ActivitySample[]
}
