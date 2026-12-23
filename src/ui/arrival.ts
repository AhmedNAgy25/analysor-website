/**
 * Leaving a page while it is still sliding in skips the slide. The browser reports that as an error,
 * but nothing went wrong, so it is not worth a line in anyone's console.
 */
export function allowSkippedArrival(): void {
  addEventListener('unhandledrejection', (event) => {
    if (event.reason instanceof DOMException && event.reason.name === 'AbortError' && event.reason.message.includes('Transition was skipped')) event.preventDefault()
  })
}
