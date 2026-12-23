import data from './capture.json' with { type: 'json' }

export interface CapturedRequest {
  request: string
  /** Seconds between the start of the recording and the start of this request. */
  start: number
  seconds: number
  /** Analysor's impact score out of 100, or null when it did not rank the request. */
  score: number | null
}

export const requests: readonly CapturedRequest[] = data.requests
export const durations = requests.map((entry) => entry.seconds)
export const slowSeconds = Math.max(...durations)
export const slowLane = durations.indexOf(slowSeconds)

/** Request indexes from highest impact to lowest. Unranked requests keep their original order at the end. */
export const byImpact = requests
  .map((_, index) => index)
  .sort((a, b) => (requests[b]?.score ?? -1) - (requests[a]?.score ?? -1) || a - b)
