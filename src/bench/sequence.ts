/** Low-discrepancy point in the unit square, so even a few samples look evenly spread. */
export const sequence = (i: number): [number, number] => [(0.5 + i * 0.7548776662) % 1, (0.5 + i * 0.569840291) % 1]
