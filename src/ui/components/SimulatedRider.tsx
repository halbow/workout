import { useEffect, useState } from 'react'
import type { MockTrainer } from '../../trainer/mock-trainer'

interface Props {
  trainer: MockTrainer
  /** Current ERG target, for the "Match target" shortcut. */
  targetPower?: number
  max: number
}

/** Lets the user play the rider on the simulated trainer: the slider sets the watts pushed. */
export function SimulatedRider({ trainer, targetPower, max }: Props) {
  const [watts, setWatts] = useState(0)

  // Every ride starts with the rider still.
  useEffect(() => trainer.setRiderPower(0), [trainer])

  const change = (value: number) => {
    setWatts(value)
    trainer.setRiderPower(value)
  }

  return (
    <div className="sim-rider">
      <label className="sim-rider-label" htmlFor="sim-rider-power">
        Simulated rider <strong>{watts} W</strong>
      </label>
      <input
        id="sim-rider-power"
        type="range"
        min={0}
        max={max}
        step={5}
        value={watts}
        onChange={(e) => change(Number(e.target.value))}
      />
      <div className="sim-rider-actions">
        <button className="btn btn-secondary" onClick={() => change(0)}>
          Stop pedalling
        </button>
        <button
          className="btn btn-secondary"
          disabled={targetPower === undefined}
          onClick={() => targetPower !== undefined && change(Math.min(max, targetPower))}
        >
          Match target
        </button>
      </div>
    </div>
  )
}
