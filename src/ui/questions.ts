import { need } from './dom'
import { prefersStill } from './loop'

const MOVE = { duration: 420, easing: 'cubic-bezier(0.3, 0.7, 0.1, 1)' }

/** With fractions, because rounded heights add up to a visible nudge. */
const heightOf = (element: HTMLElement): number => element.getBoundingClientRect().height

interface Question {
  details: HTMLDetailsElement
  answer: HTMLElement
  moving: Animation | null
}

function read(details: HTMLDetailsElement): Question {
  const answer = details.querySelector<HTMLElement>('.reply')
  if (!answer) throw new Error('A question has no answer')
  // The browser would close the other question at once. Here it closes while this one opens.
  details.removeAttribute('name')
  return { details, answer, moving: null }
}

/** Opens or closes one question from wherever it is now, even halfway through the last move. */
function move(question: Question, open: boolean): void {
  const { details, answer } = question
  const from = details.open ? heightOf(answer) : 0
  question.moving?.cancel()
  details.open = true
  details.classList.toggle('shown', open)
  const to = open ? heightOf(answer) : 0
  const moving = answer.animate({ height: [`${from}px`, `${to}px`], opacity: open ? [0, 1] : [1, 0] }, { ...MOVE, duration: prefersStill() ? 0 : MOVE.duration })
  question.moving = moving
  moving.addEventListener('finish', () => {
    details.open = open
    question.moving = null
  })
}

/** Keeps room for the longest answer, so nothing around the questions moves when one opens. */
function reserveRoom(list: HTMLElement, questions: readonly Question[]): void {
  const were = questions.map(({ details }) => details.classList.contains('shown'))
  for (const { details, moving } of questions) {
    moving?.finish()
    details.open = true
  }
  const longest = Math.max(...questions.map(({ answer }) => heightOf(answer)))
  const closed = questions.reduce((sum, { details, answer }) => sum + heightOf(details) - heightOf(answer), 0)
  questions.forEach(({ details }, index) => (details.open = were[index] ?? false))
  list.style.minHeight = `${closed + longest}px`
}

/** One answer is open at most. Opening another closes it in the same movement. */
export function setUpQuestions(): void {
  const list = need('.questions', HTMLElement)
  const questions = [...list.querySelectorAll('details')].map(read)
  for (const question of questions) {
    question.details.classList.toggle('shown', question.details.open)
    question.details.querySelector('summary')?.addEventListener('click', (event) => {
      event.preventDefault()
      const open = !question.details.classList.contains('shown')
      for (const other of questions) if (other !== question && other.details.classList.contains('shown')) move(other, false)
      move(question, open)
    })
  }
  const reserve = (): void => reserveRoom(list, questions)
  reserve()
  void document.fonts.ready.then(reserve)
  addEventListener('resize', reserve)
}
