export interface V021TelemetryEvent {
  type: string;
  atMs: number;
  wallTime: string;
  stage: string;
  payload?: Record<string, unknown>;
}

const STORAGE_KEY = "zero-employees.v021-session";

function makeSessionId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `v021-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export class V021TelemetryRecorder {
  readonly sessionId = makeSessionId();
  private startedAt = "";
  private startedAtMs: number | null = null;
  private events: V021TelemetryEvent[] = [];

  start(stage: string): void {
    if (this.startedAtMs !== null) return;
    this.startedAt = new Date().toISOString();
    this.startedAtMs = performance.now();
    this.record("session_started", stage);
  }

  record(type: string, stage: string, payload?: Record<string, unknown>): V021TelemetryEvent {
    const event: V021TelemetryEvent = {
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
      build: "validation-v0.2.1",
      sessionId: this.sessionId,
      startedAt: this.startedAt || null,
      exportedAt: new Date().toISOString(),
      events: [...this.events],
      ...extra,
    };
  }

  download(extra: Record<string, unknown> = {}): void {
    const blob = new Blob([JSON.stringify(this.snapshot(extra), null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vera-v021-validation-${this.sessionId}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.snapshot()));
    } catch {
      // Local persistence is best effort. The slice stays playable without it.
    }
  }
}
