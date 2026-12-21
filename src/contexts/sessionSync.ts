export const SESSION_END_KEY = 'bareum:session-ended';

export function notifyOtherTabsOfSessionEnd(email: string) {
  try {
    localStorage.setItem(
      SESSION_END_KEY,
      JSON.stringify({ email: email.toLowerCase(), id: crypto.randomUUID() }),
    );
  } catch {
    // The current tab still signs out when browser storage is unavailable.
  }
}

export function endedSessionEmail(event: StorageEvent): string | null {
  if (event.key !== SESSION_END_KEY || !event.newValue) return null;
  try {
    const value: unknown = JSON.parse(event.newValue);
    if (!value || typeof value !== 'object' || !('email' in value)) return null;
    return typeof value.email === 'string' ? value.email.toLowerCase() : null;
  } catch {
    return null;
  }
}
