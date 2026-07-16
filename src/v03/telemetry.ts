export interface V03TelemetryEvent {
  seq: number;
  type: string;
  atMs: number;
  wallTime: string;
  stage: string;
  payload?: Record<string, unknown>;
}

export interface V03TelemetrySnapshot {
  schemaVersion: "v03-1";
  build: "validation-v0.3";
  sessionId: string;
  startedAt: string | null;
  exportedAt: string;
  events: readonly V03TelemetryEvent[];
  [key: string]: unknown;
}

const STORAGE_KEY = "zero-employees.v03-session";

function makeSessionId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `v03-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function v03ExportFilename(sessionId: string): string {
  return `euler-v03-validation-${sessionId}.json`;
}

export class V03TelemetryRecorder {
  private startedAt: string | null = null;
  private startedAtMs: number | null = null;
  private readonly events: V03TelemetryEvent[] = [];

  constructor(
    private readonly now: () => number = () => performance.now(),
    private readonly wallNow: () => string = () => new Date().toISOString(),
    readonly sessionId: string = makeSessionId(),
  ) {}

  start(stage: string): void {
    if (this.startedAtMs !== null) return;
    this.startedAt = this.wallNow();
    this.startedAtMs = this.now();
    this.record("session_started", stage);
  }

  record(type: string, stage: string, payload?: Record<string, unknown>): V03TelemetryEvent {
    const event: V03TelemetryEvent = {
      seq: this.events.length + 1,
      type,
      atMs: this.startedAtMs === null ? 0 : Math.round(this.now() - this.startedAtMs),
      wallTime: this.wallNow(),
      stage,
      payload,
    };
    this.events.push(event);
    this.persist();
    return event;
  }

  snapshot(extra: Record<string, unknown> = {}): V03TelemetrySnapshot {
    return {
      schemaVersion: "v03-1",
      build: "validation-v0.3",
      sessionId: this.sessionId,
      startedAt: this.startedAt,
      exportedAt: this.wallNow(),
      events: [...this.events],
      ...extra,
    };
  }

  download(extra: Record<string, unknown> = {}): void {
    const blob = new Blob([JSON.stringify(this.snapshot(extra), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = v03ExportFilename(this.sessionId);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  private persist(): void {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.snapshot()));
    } catch {
      // Local persistence is best effort; the game remains playable without it.
    }
  }
}
