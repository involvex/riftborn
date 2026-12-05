/**
 * Prod builds omit the console debug API unless `?smoke=1` (Playwright /
 * agent hub boots). Dev always installs.
 */
export function shouldInstallRiftbornDebug(opts: {
  isDev: boolean;
  smoke: boolean;
}): boolean {
  return opts.isDev || opts.smoke;
}

export function isSmokeQuery(
  search = typeof window !== 'undefined' ? window.location.search : '',
): boolean {
  try {
    return new URLSearchParams(search).has('smoke');
  } catch {
    return false;
  }
}
