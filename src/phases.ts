import data from './phases.json' with { type: 'json' }

export interface Load {
  name: string
  /** Seconds between opening the page and the start of this file. */
  start: number
  seconds: number
}

export interface Phase {
  file: string
  bytes: number
  /** When everything on the page had arrived. */
  loadSeconds: number
  requests: readonly Load[]
}

export const phases: readonly Phase[] = data

/** The files large enough to see, from first to last. A phase that merges files leaves some of these out. */
export const loadNames = ['Page', 'Styles', 'Script', 'Picture', 'Text font', 'Code font', '3D engine'] as const

/** Every phase in the same order. A file that a phase does not load has no length. */
export const loads: readonly (readonly Load[])[] = phases.map((phase) =>
  loadNames.map((name) => phase.requests.find((request) => request.name === name) ?? { name, start: phases[0]?.requests.find((request) => request.name === name)?.start ?? 0, seconds: 0 }),
)
