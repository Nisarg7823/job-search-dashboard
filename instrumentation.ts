export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startSyncScheduler } = await import("./lib/sync/scheduler");
    startSyncScheduler();
  }
}
