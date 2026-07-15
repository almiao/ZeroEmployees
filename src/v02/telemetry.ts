export interface V02TelemetryEvent {
  type: string;
  atMs: number;
  wallTime: string;
  stage: string;
  payload?: Record<string, unknown>;
}

const STORAGE_KEY = "zero-employees.v02-session";

function makeSessionId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `v02-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export class V02TelemetryRecorder {
  readonly sessionId = makeSessionId();
  readonly startedAt = new Date().toISOString();
  private readonly startedAtMs = performance.now();
  private events: V02TelemetryEvent[] = [];

  record(type: string, stage: string, payload?: Record<string, unknown>) {
    const event: V02TelemetryEvent = {
      type,
      atMs: Math.round(performance.now() - this.startedAtMs),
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
      build: "validation-v0.2",
      sessionId: this.sessionId,
      startedAt: this.startedAt,
      exportedAt: new Date().toISOString(),
      events: [...this.events],
      ...extra,
    };
  }

  download(extra: Record<string, unknown> = {}) {
    const blob = new Blob([JSON.stringify(this.snapshot(extra), null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vera-v02-validation-${this.sessionId}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  private persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.snapshot()));
    } catch {
      // Local persistence is best effort. The validation slice remains playable.
    }
  }
}
