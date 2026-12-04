const KEY = 'codeck:codePause';
export const CODE_PAUSE_MS = 60 * 60 * 1000;

export function codePausedUntil(): number | null {
  try {
    const v = Number(localStorage.getItem(KEY));
    return v && v > Date.now() ? v : null;
  } catch {
    return null;
  }
}

export function pauseCode() {
  const until = Date.now() + CODE_PAUSE_MS;
  try { localStorage.setItem(KEY, String(until)); } catch { }
  return until;
}

export function resumeCode() {
  try { localStorage.removeItem(KEY); } catch { }
}
