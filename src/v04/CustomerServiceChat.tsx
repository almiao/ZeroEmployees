import {
  Camera,
  ChatCircleDots,
  DeviceMobile,
  FileText,
  Package,
  Truck,
  VideoCamera,
} from "@phosphor-icons/react";
import { useEffect, useRef } from "react";
import type { ChatAttachmentKind, CustomerServiceLine } from "./types";

const ATTACHMENT_ICONS = {
  order: Package,
  image: Camera,
  video: VideoCamera,
  document: FileText,
  device: DeviceMobile,
  logistics: Truck,
} satisfies Record<ChatAttachmentKind, typeof Package>;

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
}) {
  const messagesRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const messages = messagesRef.current;
    if (!messages) return;
    messages.scrollTop = messages.scrollHeight;
  }, [lines.length, pendingLabel, systemEvent]);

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
        <span className="v04-service-chat-status">{status}</span>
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
                          <Icon size={17} weight="duotone" aria-hidden="true" />
                          <span>
                            <strong>{attachment.label}</strong>
                            <small>{attachment.detail}</small>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            </li>
          );
        })}
        {pendingLabel ? (
          <li className="outgoing v04-service-message-pending" aria-live="polite">
            <span className="v04-service-message-author">{agentLabel}</span>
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

      <div className="v04-service-chat-composer">
        <span>{composerLabel}</span>
        <p>{footerNote}</p>
      </div>
    </section>
  );
}
