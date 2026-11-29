/** ID estável gerado no cliente para tentativas e eventos (idempotência online e offline). */
export function eventId(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return 'ev-' + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export function timezone(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo'; } catch { return 'America/Sao_Paulo'; }
}
