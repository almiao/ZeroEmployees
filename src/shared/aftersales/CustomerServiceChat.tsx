import {
  Camera,
  ChatCircleDots,
  DeviceMobile,
  FileText,
  Package,
  Quotes,
  Truck,
  VideoCamera,
  X,
} from "@phosphor-icons/react";
import {
  useEffect,
  useId,
  useRef,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import type { ChatAttachmentKind, CustomerServiceLine } from "./types";
import type { EvidenceCitation } from "./verification";

export interface VerifiableMessageRef {
  readonly id: string;
  readonly quote: string;
}

function messageContainsQuote(message: string, quote: string): boolean {
  if (message.includes(quote)) return true;
  return quote
    .split(/[，。！？；,.!?;]/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 8)
    .some((part) => message.includes(part));
}

const ATTACHMENT_ICONS = {
  order: Package,
  image: Camera,
  video: VideoCamera,
  document: FileText,
  device: DeviceMobile,
  logistics: Truck,
} satisfies Record<ChatAttachmentKind, typeof Package>;

export interface CustomerServiceComposer {
  readonly value: string;
  readonly placeholder?: string;
  readonly disabled?: boolean;
  readonly error?: string | null;
  readonly retryLabel?: string;
  readonly onRetry?: () => void;
  readonly maxLength?: number;
  readonly onChange: (value: string) => void;
  readonly onSubmit: (value: string) => void;
}

export function CustomerServiceChat({
  customer,
  subject,
  agentLabel,
  lines,
  status,
  ariaLabel,
  composerLabel = agentLabel,
  systemEvent,
  selectedAgentLine = null,
  onSelectAgentLine,
  selectableAgentLines,
  footerNote,
  pendingLabel,
  pendingSide = "agent",
  composer,
  citationMessages,
  activeCitations = [],
  citationStatus,
  onToggleCitation,
  onRemoveCitation,
}: {
  readonly customer: string;
  readonly subject: string;
  readonly agentLabel: "你" | "欧拉";
  readonly lines: readonly CustomerServiceLine[];
  readonly status: string;
  readonly ariaLabel: string;
  readonly composerLabel?: "你" | "欧拉";
  readonly systemEvent?: string;
  readonly selectedAgentLine?: string | null;
  readonly onSelectAgentLine?: (line: string) => void;
  readonly selectableAgentLines?: readonly string[];
  readonly footerNote: string;
  readonly pendingLabel?: string;
  readonly pendingSide?: "agent" | "customer";
  readonly composer?: CustomerServiceComposer;
  readonly citationMessages?: readonly VerifiableMessageRef[];
  readonly activeCitations?: readonly EvidenceCitation[];
  readonly citationStatus?: string | null;
  readonly onToggleCitation?: (citationId: string) => void;
  readonly onRemoveCitation?: (citationId: string) => void;
}) {
  const messagesRef = useRef<HTMLOListElement>(null);
  const composerId = useId();

  useEffect(() => {
    const messages = messagesRef.current;
    if (!messages) return;
    messages.scrollTop = messages.scrollHeight;
  }, [lines.length, pendingLabel, systemEvent]);

  const composerCanSubmit = Boolean(
    composer && !composer.disabled && composer.value.trim().length > 0,
  );
  const submitComposer = () => {
    if (!composer || !composerCanSubmit) return;
    composer.onSubmit(composer.value);
  };
  const handleComposerSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submitComposer();
  };
  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    ) return;
    event.preventDefault();
    submitComposer();
  };

  const composerHintId = `${composerId}-hint`;
  const composerErrorId = `${composerId}-error`;
  const composerDescription = composer
    ? [footerNote ? composerHintId : null, composer.error ? composerErrorId : null]
      .filter(Boolean)
      .join(" ") || undefined
    : undefined;

  return (
    <section className="v04-service-chat" aria-label={ariaLabel}>
      <div className="v04-service-chat-header">
        <span className="v04-service-chat-avatar" aria-hidden="true">
          {customer.slice(0, 1)}
        </span>
        <div>
          <strong>{customer}</strong>
          <span>{subject}</span>
        </div>
        <span className={`v04-service-chat-status${status.includes("等待老板") ? " is-owner-pending" : ""}`}>
          {status}
        </span>
      </div>

      <div className="v04-service-chat-channel">
        <ChatCircleDots size={16} weight="duotone" aria-hidden="true" />
        售后在线会话
      </div>

      <ol ref={messagesRef} className="v04-service-chat-messages" aria-label="聊天消息">
        {lines.map((line, index) => {
          if (line.speaker === "system") {
            return (
              <li className="v04-service-system-event" key={`system-${index}-${line.text}`}>
                <span>{line.text}</span>
              </li>
            );
          }
          const outgoing = line.speaker !== "customer";
          const citationRef = line.speaker === "customer"
            ? citationMessages?.find(({ quote }) => messageContainsQuote(line.text, quote)) ?? null
            : null;
          const citationActive = citationRef
            ? activeCitations.some(({ id }) => id === citationRef.id)
            : false;
          const selectable = line.speaker === "vera" && Boolean(onSelectAgentLine) &&
            (!selectableAgentLines || selectableAgentLines.includes(line.text));
          return (
            <li
              className={outgoing ? "outgoing" : "incoming"}
              key={`${line.speaker}-${index}-${line.text}`}
            >
              <span className="v04-service-message-author">
                {line.speaker === "owner" ? "你" : outgoing ? agentLabel : customer}
              </span>
              <div className="v04-service-message-stack">
                {selectable ? (
                  <button
                    type="button"
                    className="v04-service-message-bubble v04-correctable-line"
                    aria-pressed={selectedAgentLine === line.text}
                    onClick={() => onSelectAgentLine?.(line.text)}
                  >
                    {line.text}
                  </button>
                ) : (
                  <p className="v04-service-message-bubble">{line.text}</p>
                )}
                {line.attachments?.length ? (
                  <ul className="v04-service-attachments" aria-label="随消息提交的材料">
                    {line.attachments.map((attachment) => {
                      const Icon = ATTACHMENT_ICONS[attachment.kind];
                      return (
                        <li key={`${attachment.kind}-${attachment.label}`}>
                          {attachment.kind === "image" ? (
                            <span className="v04-service-attachment-preview">
                              <span>素材待补</span>
                              {attachment.image ? (
                                <img
                                  src={attachment.image}
                                  alt={attachment.label}
                                  onError={(event) => { event.currentTarget.style.display = "none"; }}
                                />
                              ) : null}
                            </span>
                          ) : <Icon size={17} weight="duotone" aria-hidden="true" />}
                          <span>
                            <strong>{attachment.label}</strong>
                            <small>{attachment.detail}</small>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
                {citationRef && onToggleCitation ? (
                  <button
                    type="button"
                    className="v04-message-citation-action"
                    aria-pressed={citationActive}
                    onClick={() => onToggleCitation(citationRef.id)}
                    aria-label={`${citationActive ? "取消引用" : "引用"}客户消息：${citationRef.quote}`}
                  >
                    <Quotes size={13} weight="bold" aria-hidden="true" />
                    <span className="v04-visually-hidden">{citationActive ? "已引用" : "引用"}</span>
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
        {pendingLabel ? (
          <li className={`${pendingSide === "customer" ? "incoming" : "outgoing"} v04-service-message-pending`} aria-live="polite">
            <span className="v04-service-message-author">{pendingSide === "customer" ? customer : agentLabel}</span>
            <p className="v04-service-message-bubble">
              <span>{pendingLabel}</span>
              <span className="v04-typing-indicator" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </p>
          </li>
        ) : null}
        {systemEvent ? (
          <li className="v04-service-system-event">
            <span>{systemEvent}</span>
          </li>
        ) : null}
      </ol>

      {composer ? (
        <form className="v04-service-chat-composer" onSubmit={handleComposerSubmit}>
          <span aria-hidden="true">{composerLabel}</span>
          <div>
            {activeCitations.length ? (
              <section className="v04-composer-citations" role="group" aria-label="本次回复的内部依据">
                <div className="v04-composer-citation-heading">
                  <strong>内部依据</strong>
                  <small>不会自动发送给客户</small>
                </div>
                <div className="v04-composer-citation-list">
                  {activeCitations.map((citation) => (
                    <article key={citation.id}>
                      <span>{citation.source} · {citation.label}</span>
                      <strong>{citation.value}</strong>
                      {onRemoveCitation ? (
                        <button
                          type="button"
                          onClick={() => onRemoveCitation(citation.id)}
                          aria-label={`移除引用：${citation.source} ${citation.label}`}
                        >
                          <X size={13} weight="bold" aria-hidden="true" />
                        </button>
                      ) : null}
                    </article>
                  ))}
                </div>
                {citationStatus ? <p role="status">{citationStatus}</p> : null}
              </section>
            ) : null}
            <label className="v04-visually-hidden" htmlFor={composerId}>
              {composerLabel}回复
            </label>
            <textarea
              id={composerId}
              value={composer.value}
              placeholder={composer.placeholder ?? "输入回复"}
              disabled={composer.disabled}
              maxLength={composer.maxLength}
              aria-describedby={composerDescription}
              aria-invalid={composer.error ? "true" : undefined}
              onChange={(event) => composer.onChange(event.currentTarget.value)}
              onKeyDown={handleComposerKeyDown}
            />
            <button type="submit" disabled={!composerCanSubmit}>发送</button>
            {footerNote ? <p id={composerHintId}>{footerNote}</p> : null}
            {composer.error ? (
              <div className="v04-service-chat-error">
                <p id={composerErrorId} role="alert">{composer.error}</p>
                {composer.onRetry ? (
                  <button type="button" onClick={composer.onRetry}>{composer.retryLabel ?? "重试"}</button>
                ) : null}
              </div>
            ) : null}
          </div>
        </form>
      ) : (
        <div className="v04-service-chat-composer">
          <span>{composerLabel}</span>
          <p>{footerNote}</p>
        </div>
      )}
    </section>
  );
}
