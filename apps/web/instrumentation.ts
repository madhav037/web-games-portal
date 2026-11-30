export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { exitOnInvalidConfig } = await import('./instrumentation-node');
    exitOnInvalidConfig();
  }
}
