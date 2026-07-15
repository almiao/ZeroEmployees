import type { Stage, TelemetryEvent } from "./types";

const STORAGE_KEY = "zero-employees.validation-session";

function makeSessionId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `session-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export class TelemetryRecorder {
  readonly sessionId: string;
  readonly startedAt: string;
  readonly startedAtMs: number;
  private events: TelemetryEvent[] = [];

  constructor() {
    this.sessionId = makeSessionId();
    this.startedAt = new Date().toISOString();
    this.startedAtMs = performance.now();
  }

  record(type: string, stage: Stage, attempt: number, payload?: Record<string, unknown>) {
    const event: TelemetryEvent = {
      type,
      atMs: Math.round(performance.now() - this.startedAtMs),
      wallTime: new Date().toISOString(),
      stage,
      attempt,
      payload,
    };
    this.events.push(event);
    this.persist();
    return event;
  }

  snapshot(extra: Record<string, unknown> = {}) {
    return {
      build: "validation-v0",
      sessionId: this.sessionId,
      startedAt: this.startedAt,
      exportedAt: new Date().toISOString(),
      events: [...this.events],
      ...extra,
    };
  }

  download(extra: Record<string, unknown> = {}) {
    const blob = new Blob([JSON.stringify(this.snapshot(extra), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vera-validation-${this.sessionId}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  private persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.snapshot()));
    } catch {
      // Local persistence is best-effort. The game remains fully playable without it.
    }
  }
}
