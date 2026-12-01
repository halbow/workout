/**
 * A minimal FIT encoder, written from the public FIT protocol documentation
 * (https://developer.garmin.com/fit/protocol/): little-endian, no compressed timestamps, no
 * developer fields. Garmin's SDK isn't bundled because its license doesn't allow redistributing it.
 */

type BaseType = 'enum' | 'uint8' | 'uint16' | 'uint32' | 'uint32z'

const BASE_TYPES: Record<BaseType, { id: number; size: number; invalid: number }> = {
  enum: { id: 0x00, size: 1, invalid: 0xff },
  uint8: { id: 0x02, size: 1, invalid: 0xff },
  uint16: { id: 0x84, size: 2, invalid: 0xffff },
  uint32: { id: 0x86, size: 4, invalid: 0xffffffff },
  uint32z: { id: 0x8c, size: 4, invalid: 0 },
}

export interface FieldSpec {
  /** Field definition number, from the FIT profile. */
  num: number
  type: BaseType
  /** Stored value = value × scale. */
  scale?: number
}

export interface MessageSpec<K extends string = string> {
  /** Global message number, from the FIT profile. */
  global: number
  fields: Record<K, FieldSpec>
}

export function message<K extends string>(
  global: number,
  fields: Record<K, FieldSpec>,
): MessageSpec<K> {
  return { global, fields }
}

/** Seconds between the Unix epoch and the FIT epoch, 1989-12-31T00:00:00Z. */
const FIT_EPOCH_S = 631065600

/** FIT `date_time`: seconds since the FIT epoch. */
export function fitTime(ms: number): number {
  return Math.floor(ms / 1000) - FIT_EPOCH_S
}

const HEADER_SIZE = 14
const PROTOCOL_VERSION = 0x20
const PROFILE_VERSION = 2100

/** Writes messages in order; each message type gets a local type and is defined on first use. */
export class FitWriter {
  private readonly data: number[] = []
  private readonly locals = new Map<MessageSpec, number>()

  write<K extends string>(spec: MessageSpec<K>, values: Partial<Record<K, number>>) {
    const fields = Object.entries<FieldSpec>(spec.fields)
    let local = this.locals.get(spec)
    if (local === undefined) {
      local = this.locals.size
      if (local > 15) throw new Error('A FIT file has at most 16 local message types.')
      this.locals.set(spec, local)
      this.data.push(0x40 | local, 0, 0, ...uint(spec.global, 2), fields.length)
      for (const [, f] of fields)
        this.data.push(f.num, BASE_TYPES[f.type].size, BASE_TYPES[f.type].id)
    }
    this.data.push(local)
    for (const [key, f] of fields) {
      const { size, invalid } = BASE_TYPES[f.type]
      const value = values[key as K]
      const raw = value === undefined ? invalid : Math.round(value * (f.scale ?? 1))
      // Out of range or NaN: written as "no value" rather than wrapped around.
      const valid = raw >= 0 && raw < 2 ** (size * 8) && raw !== invalid
      this.data.push(...uint(valid ? raw : invalid, size))
    }
  }

  /** The whole file: header, messages, CRC. */
  finish(): Uint8Array<ArrayBuffer> {
    const header = [
      HEADER_SIZE,
      PROTOCOL_VERSION,
      ...uint(PROFILE_VERSION, 2),
      ...uint(this.data.length, 4),
      ...'.FIT'.split('').map((c) => c.charCodeAt(0)),
    ]
    header.push(...uint(crc(header), 2))
    const body = [...header, ...this.data]
    return new Uint8Array([...body, ...uint(crc(body), 2)])
  }
}

function uint(value: number, size: number): number[] {
  const bytes = []
  for (let i = 0; i < size; i++) bytes.push(Math.floor(value / 2 ** (8 * i)) & 0xff)
  return bytes
}

const CRC_TABLE = [
  0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401,
  0x5000, 0x9c01, 0x8801, 0x4400,
]

/** The FIT CRC-16, one nibble at a time. */
export function crc(bytes: number[]): number {
  let crc = 0
  for (const byte of bytes) {
    for (const nibble of [byte & 0xf, (byte >> 4) & 0xf]) {
      const tmp = CRC_TABLE[crc & 0xf]!
      crc = ((crc >> 4) & 0x0fff) ^ tmp ^ CRC_TABLE[nibble]!
    }
  }
  return crc
}
