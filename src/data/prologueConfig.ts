export const PROLOGUE_IDLE_TRIGGER_MS = 8000;

export function parsePrologueIdleMs(search: string): number {
  try {
    const raw = new URLSearchParams(search).get('prologue_idle_ms');
    if (raw === null || raw.trim() === '') {
      return PROLOGUE_IDLE_TRIGGER_MS;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return PROLOGUE_IDLE_TRIGGER_MS;
    }
    if (parsed === 0) {
      return 0;
    }
    return Math.floor(parsed);
  } catch {
    return PROLOGUE_IDLE_TRIGGER_MS;
  }
}
