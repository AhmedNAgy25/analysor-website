/** Lets the browser draw and answer the visitor before heavy work goes on. */
export const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve))
