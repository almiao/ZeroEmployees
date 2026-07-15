export interface V022TelemetryEvent {
  seq: number;
  type: string;
  atMs: number;
  wallTime: string;
  stage: string;
  payload?: Record<string, unknown>;
}

const STORAGE_KEY = "zero-employees.v022-session";

function makeSessionId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `v022-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export class V022TelemetryRecorder {
  readonly sessionId = makeSessionId();
  private startedAt = "";
  private startedAtMs: number | null = null;
  private events: V022TelemetryEvent[] = [];

  start(stage: string): void {
    if (this.startedAtMs !== null) return;
    this.startedAt = new Date().toISOString();
    this.startedAtMs = performance.now();
    this.record("session_started", stage);
  }

  record(type: string, stage: string, payload?: Record<string, unknown>): V022TelemetryEvent {
    const event: V022TelemetryEvent = {
      seq: this.events.length + 1,
      type,
      atMs: this.startedAtMs === null ? 0 : Math.round(performance.now() - this.startedAtMs),
      wallTime: new Date().toISOString(),
      stage,
      payload,
    };
    this.events.push(event);
    this.persist();
    return event;
  }

  snapshot(extra: Record<string, unknown> = {}) {
    return {
      schemaVersion: "v022-1",
      build: "validation-v0.2.2",
      sessionId: this.sessionId,
      startedAt: this.startedAt || null,
      exportedAt: new Date().toISOString(),
      events: [...this.events],
      ...extra,
    };
  }

  download(extra: Record<string, unknown> = {}): void {
    const blob = new Blob([JSON.stringify(this.snapshot(extra), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vera-v022-validation-${this.sessionId}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.snapshot()));
    } catch {
      // Local persistence is best effort. The slice remains playable without it.
    }
  }
}
