import { supports3d } from './bench/context'
import { allowSkippedArrival } from './ui/arrival'
import { setUpAssistants } from './ui/assistants'
import { setUpCompare } from './ui/compare'
import { setUpCopyButtons } from './ui/copy'
import { need } from './ui/dom'
import { fadeOverflow } from './ui/overflow'
import { setUpPaging } from './ui/paging'
import { setUpQuestions } from './ui/questions'
import { startStage } from './ui/stage'
import { setUpUseCases } from './ui/tabs'
import { setUpWait } from './ui/wait'

/** Without 3D the picture stands still, but the wait still runs on the clock. */
function startDrawnPage(): void {
  const time = need('.tip strong', HTMLElement)
  setUpWait((seconds) => (time.textContent = `${seconds.toFixed(2)} s`))
}

function start(): void {
  allowSkippedArrival()
  setUpCopyButtons()
  fadeOverflow()
  setUpUseCases()
  setUpQuestions()

  const has3d = supports3d(need('.bench', HTMLCanvasElement))
  if (has3d) {
    const root = document.documentElement
    root.classList.add('has-3d')
    startStage().catch((error: unknown) => {
      root.classList.remove('has-3d')
      console.error('The 3D scene could not start, so the page shows its drawn version.', error)
      startDrawnPage()
    })
  } else {
    startDrawnPage()
  }
  setUpCompare(has3d)
  setUpAssistants(has3d)
  setUpPaging()
}

const LONGEST_WAIT_MS = 1000

/** On a first visit the words are drawn before anything else runs. Arriving at a place further down needs the final layout at once. */
function startAfterWords(): void {
  const [visit] = performance.getEntriesByType('navigation')
  const fresh = visit instanceof PerformanceNavigationTiming && visit.type === 'navigate' && location.hash === '' && !document.referrer.startsWith(location.origin)
  if (!fresh) return start()
  let started = false
  const once = (): void => {
    if (started) return
    started = true
    start()
  }
  requestAnimationFrame(() => setTimeout(once))
  // A window that is covered may never draw, and its buttons should work all the same.
  setTimeout(once, LONGEST_WAIT_MS)
}

startAfterWords()
