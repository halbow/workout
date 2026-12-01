import { useEffect, useState } from 'react'
import { ActivityRecorder, activityFileName, encodeActivity, type Activity } from '../../activity'
import { log } from '../../logging'
import { WorkoutRunner } from '../../runner'
import { saveActivity } from '../../storage/activities'
import { logRecorder } from '../../storage/logs'
import { MockTrainer } from '../../trainer/mock-trainer'
import { formatDuration, type Workout } from '../../workout'
import { BigMetric } from '../components/BigMetric'
import { PowerProfileChart } from '../components/PowerProfileChart'
import { SimulatedRider } from '../components/SimulatedRider'
import { downloadFile } from '../download'
import { useHeartRateMonitor } from '../hooks/useHeartRateMonitor'
import { useRunner } from '../hooks/useRunner'
import { useTrainer } from '../hooks/useTrainer'
import { useWakeLock } from '../hooks/useWakeLock'
import { describePower } from '../zones'

interface Props {
  workout: Workout
  ftp: number
  onExit: () => void
}

export function Ride({ workout, ftp, onExit }: Props) {
  const { session } = useTrainer()
  const { session: hrm } = useHeartRateMonitor()
  const [runner] = useState(
    () => new WorkoutRunner({ workout, trainer: session.trainer, heartRate: hrm.hub, ftp }),
  )
  const [recorder] = useState(() => new ActivityRecorder(runner, workout.name))
  const [activity, setActivity] = useState<Activity>()
  useEffect(() => runner.attach(), [runner])
  useEffect(
    () =>
      recorder.attach((a) => {
        setActivity(a)
        saveActivity(a).catch((e: unknown) =>
          log.log('error', 'ride', 'could not save the activity', String(e)),
        )
      }),
    [recorder],
  )
  return (
    <RideView runner={runner} activity={activity} workout={workout} ftp={ftp} onExit={onExit} />
  )
}

function RideView({
  runner,
  activity,
  workout,
  ftp,
  onExit,
}: Props & { runner: WorkoutRunner; activity?: Activity }) {
  const s = useRunner(runner)
  const { session, status, ready } = useTrainer()
  const hrm = useHeartRateMonitor()
  const active = s.state === 'running' || s.state === 'paused'
  useWakeLock(s.state === 'running' || s.state === 'waiting')

  // Warn before closing the tab mid-ride.
  useEffect(() => {
    if (!active) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [active])

  const power = s.live.power
  const tone =
    power === undefined || s.targetPower === undefined
      ? 'default'
      : Math.abs(power - s.targetPower) <= Math.max(10, s.targetPower * 0.05)
        ? 'good'
        : 'warn'

  const start = () => {
    // One log per workout, named after its start time.
    logRecorder.start(workout.name)
    log.log('info', 'ride', `workout "${workout.name}" started`, {
      ftp,
      trainer: session.trainer.name,
      heartRateMonitor: hrm.status === 'connected' ? hrm.session.monitor.name : undefined,
    })
    runner.startWhenPedalling()
  }

  const exit = () => {
    if (active && !confirm('Stop the workout?')) return
    runner.stop()
    onExit()
  }

  return (
    <section className="screen ride">
      <div className="ride-top">
        <h1 className="ride-title">{workout.name}</h1>
        <button className="btn btn-ghost" onClick={exit}>
          {active ? 'Stop & exit' : 'Exit'}
        </button>
      </div>

      {s.state === 'paused' && s.pauseReason === 'trainer-disconnected' && (
        <div className="banner banner-error">
          <span>The trainer disconnected. The workout is paused.</span>
          {status === 'connecting' ? (
            <button className="btn" disabled>
              Reconnecting…
            </button>
          ) : ready ? null : (
            <button className="btn btn-primary" onClick={() => void session.reconnect()}>
              Reconnect
            </button>
          )}
        </div>
      )}

      {hrm.dropped && (
        <div className="banner banner-warn">
          <span>The heart rate strap disconnected.</span>
          {hrm.status === 'connecting' ? (
            <button className="btn" disabled>
              Reconnecting…
            </button>
          ) : (
            <button className="btn btn-secondary" onClick={() => void hrm.session.reconnect()}>
              Reconnect
            </button>
          )}
        </div>
      )}

      {s.activeTextEvent && <div className="text-event">{s.activeTextEvent.message}</div>}

      <div className="metrics-main">
        <BigMetric
          label="Target"
          value={s.segment?.kind === 'free' ? 'FREE' : s.targetPower}
          unit={s.segment?.kind === 'free' ? undefined : 'W'}
          size="xl"
        />
        <BigMetric label="Power" value={power} unit="W" size="xl" tone={tone} />
      </div>
      <div className="metrics-grid">
        <BigMetric
          label="Cadence"
          value={s.live.cadence !== undefined ? Math.round(s.live.cadence) : undefined}
          unit="rpm"
        />
        <BigMetric label="Step left" value={formatDuration(s.segmentRemaining)} />
        <BigMetric label="Total left" value={formatDuration(s.remaining)} />
        <BigMetric label="Elapsed" value={formatDuration(s.elapsed)} size="md" />
        {s.live.heartRate !== undefined && (
          <BigMetric label="Heart rate" value={s.live.heartRate} unit="bpm" size="md" />
        )}
      </div>

      <div className="step-now">
        <span className="muted">Now</span> {s.segment?.label ?? '—'}
        {s.segment && <span className="muted"> · {describePower(s.segment, ftp)}</span>}
      </div>
      <div className="step-next">
        <span className="muted">Next</span>{' '}
        {s.nextSegment
          ? `${s.nextSegment.label ?? s.nextSegment.kind} · ${describePower(s.nextSegment, ftp)} · ${formatDuration(s.nextSegment.duration)}`
          : 'Finish'}
      </div>

      <PowerProfileChart
        workout={workout}
        elapsed={s.elapsed}
        currentIndex={s.segmentIndex}
        height={100}
      />

      {session.trainer instanceof MockTrainer && (
        <SimulatedRider
          trainer={session.trainer}
          targetPower={s.targetPower}
          max={Math.ceil(Math.max(400, ftp * 2) / 50) * 50}
        />
      )}

      <div className="controls">
        {s.state === 'idle' && (
          <button className="btn btn-primary btn-large" disabled={!ready} onClick={start}>
            Start
          </button>
        )}
        {s.state === 'waiting' && (
          <>
            <p className="waiting">Start pedalling to begin.</p>
            <button className="btn btn-primary btn-large" onClick={() => runner.start()}>
              Start now
            </button>
            <button className="btn btn-secondary btn-large" onClick={() => runner.stop()}>
              Cancel
            </button>
          </>
        )}
        {s.state === 'running' && (
          <button className="btn btn-secondary btn-large" onClick={() => runner.pause()}>
            Pause
          </button>
        )}
        {s.state === 'paused' && (
          <button
            className="btn btn-primary btn-large"
            disabled={!ready}
            onClick={() => runner.resume()}
          >
            Resume
          </button>
        )}
        {active && (
          <button
            className="btn btn-danger btn-large"
            onClick={() => {
              if (confirm('Stop the workout?')) runner.stop()
            }}
          >
            Stop
          </button>
        )}
        {(s.state === 'finished' || s.state === 'stopped') && (
          <div className="done">
            <p>{s.state === 'finished' ? 'Workout complete. Nice work!' : 'Workout stopped.'}</p>
            {activity && activity.samples.length > 0 && (
              <button
                className="btn btn-secondary btn-large"
                onClick={() => downloadFile(activityFileName(activity), encodeActivity(activity))}
              >
                Download .FIT
              </button>
            )}
            <button className="btn btn-primary btn-large" onClick={onExit}>
              Back to workouts
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
