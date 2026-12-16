/** Runs `fn` over `items`, `size` at a time in parallel, waiting for each batch before starting the next. */
export async function runInBatches<T>(items: T[], size: number, fn: (item: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i += size) {
    const batch = items.slice(i, i + size);
    await Promise.all(batch.map(fn));
  }
}
