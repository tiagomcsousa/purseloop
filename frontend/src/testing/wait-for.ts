/** Loading code and opening a sheet take seconds on a busy computer. */
export const WAIT_LIMIT = 5000;

/** Tries again until the check passes, and returns its result. Use it instead of `vi.waitFor`, which stops after 1 s. */
export function waitFor<T>(check: () => T | Promise<T>): Promise<T> {
  return vi.waitFor(check, { timeout: WAIT_LIMIT });
}
