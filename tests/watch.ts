import type { Page } from '@playwright/test'

/** Collects anything that should never happen: errors, blocked content, and requests to other sites. */
export function watch(page: Page): string[] {
  const problems: string[] = []
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text())
  })
  page.on('request', (request) => {
    if (new URL(request.url()).hostname !== 'localhost') problems.push(`Request to ${request.url()}`)
  })
  return problems
}
