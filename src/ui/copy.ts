/** Every `[data-copy]` button copies its value and says so. */
export function setUpCopyButtons(): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-copy]')) {
    button.addEventListener('click', () => {
      navigator.clipboard.writeText(button.dataset.copy ?? '').then(
        () => (button.textContent = 'Copied'),
        () => (button.textContent = 'Select to copy'),
      )
    })
  }
}
