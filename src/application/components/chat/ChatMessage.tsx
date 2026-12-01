import { memo, useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { MessageRole, MessageStatus, type Message } from "@/domain/entities/chat/message";
import type { TraceEvent } from "@/domain/entities/chat/traceEvent";
import { TraceEventType } from "@/domain/entities/chat/traceEvent";
import StatusBadge from "@/application/components/shared/StatusBadge";
import HITLReviewPanel from "@/application/components/chat/HITLReviewPanel";
import ThinkingBlock from "@/application/components/chat/ThinkingBlock";
import ToolCallGroup from "@/application/components/chat/ToolCallGroup";
import SubagentPanel from "@/application/components/chat/SubagentPanel";
import StructuredResponseCard from "@/application/components/chat/StructuredResponseCard";
import { MARKDOWN_PROSE_CLASSES } from "@/application/components/chat/markdownStyles";
import ChatAttachmentList from "@/application/components/chat/ChatAttachmentList";
import { useStoredAttachmentImages } from "@/application/hooks/chat/useStoredAttachmentImages";
import { useCurrentUser } from "@/application/hooks/auth/useCurrentUser";
import { getDisplayName } from "@/domain/entities/auth/currentUser";

interface ChatMessageProps {
  message: Message;
  agentName: string;
  threadId?: string;
  events?: TraceEvent[];
  /** The turn's announced tool-call count (the Tools(N) badge). */
  toolCallCount?: number;
  isLast?: boolean;
  /** False = do NOT replay the enter animation (refetch remounts). */
  animate?: boolean;
  /** True = the AI message's Thinking block mounts expanded. */
  expandThinking?: boolean;
}

interface SubagentTimeline {
  name: string;
  content: string;
  thinking: string;
  toolCalls: TraceEvent[];
  toolResults: TraceEvent[];
}

function buildSubagentTimelines(events: TraceEvent[]): SubagentTimeline[] {
  const bySource = new Map<string, SubagentTimeline>();
  const order: string[] = [];
  for (const ev of events) {
    if (ev.source === null) continue;
    let entry = bySource.get(ev.source);
    if (!entry) {
      entry = {
        name: ev.source,
        content: "",
        thinking: "",
        toolCalls: [],
        toolResults: [],
      };
      bySource.set(ev.source, entry);
      order.push(ev.source);
    }
    if (ev.type === TraceEventType.THINKING && ev.content) {
      entry.thinking += ev.content;
    } else if (ev.type === TraceEventType.CONTENT && ev.content) {
      entry.content += ev.content;
    } else if (ev.type === TraceEventType.TOOL_CALL) {
      entry.toolCalls.push(ev);
    } else if (ev.type === TraceEventType.TOOL_RESULT) {
      entry.toolResults.push(ev);
    }
  }
  return order.map((name) => bySource.get(name) as SubagentTimeline);
}

function parentThinking(events: TraceEvent[]): string {
  return events
    .filter((e) => e.source === null && e.type === TraceEventType.THINKING && e.content)
    .map((e) => e.content as string)
    .join("");
}

function parentToolEvents(events: TraceEvent[]): {
  toolCalls: TraceEvent[];
  toolResults: TraceEvent[];
} {
  const toolCalls: TraceEvent[] = [];
  const toolResults: TraceEvent[] = [];
  for (const ev of events) {
    if (ev.source !== null) continue;
    if (ev.type === TraceEventType.TOOL_CALL) toolCalls.push(ev);
    else if (ev.type === TraceEventType.TOOL_RESULT) toolResults.push(ev);
  }
  return { toolCalls, toolResults };
}

function formatTimestamp(ts: string): string {
  const date = new Date(ts);
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function ChatMessageImpl({
  message,
  agentName,
  threadId,
  events,
  toolCallCount = 0,
  isLast,
  animate = true,
  expandThinking = false,
}: Readonly<ChatMessageProps>) {
  const isHuman = message.role === MessageRole.HUMAN;
  const isAi = message.role === MessageRole.AI;
  const isAwaitingHitl = message.status === MessageStatus.AWAITING_HITL;
  const avatarLetter = agentName.charAt(0).toUpperCase();
  const { profile } = useCurrentUser();
  const userInitial = getDisplayName(profile).charAt(0).toUpperCase() || "Y";

  const subagentTimelines = useMemo(() => (events ? buildSubagentTimelines(events) : []), [events]);
  const parentThinkingText = useMemo(() => (events ? parentThinking(events) : ""), [events]);
  const parentToolCalls = useMemo(
    () => (events ? parentToolEvents(events).toolCalls : []),
    [events],
  );
  const hitlDecisionEvents = useMemo(
    () => (events ? events.filter((e) => e.type === TraceEventType.HITL_DECISION) : []),
    [events],
  );
  // The turn's tool-call count: the DTO badge (light history contract), the
  // timeline announcements as the fallback (legacy payloads/streamed turns).
  const hasParentTools = toolCallCount > 0 || parentToolCalls.length > 0;
  // History attachments (REQ-070): stored images are resolved from the
  // LangGraph store (REQ-027); documents render as plain metadata chips.
  const resolvedImages = useStoredAttachmentImages(threadId, message.attachments);
  const humanAttachments = useMemo(
    () =>
      message.attachments?.map((att) =>
        resolvedImages[att.id] ? { ...att, url: resolvedImages[att.id] } : att,
      ) ?? null,
    [message.attachments, resolvedImages],
  );

  if (isHuman) {
    return (
      <div
        className={`flex flex-row-reverse gap-3 self-end ${animate ? "animate-chat-msg-enter" : ""}`}
      >
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center border border-border bg-surface-warm font-display text-xs uppercase text-fg"
          aria-hidden="true"
        >
          {userInitial}
        </div>
        <article className="flex min-w-0 max-w-[80%] flex-col items-end gap-1">
          <div className="flex flex-row-reverse flex-wrap items-center gap-2">
            <span className="font-mono text-sm text-fg">You</span>
            <time className="font-mono text-xs text-muted" dateTime={message.timestamp}>
              {formatTimestamp(message.timestamp)}
            </time>
          </div>
          <div className="chat-msg-bubble border border-border-soft bg-surface-warm p-4 text-sm text-fg">
            {humanAttachments && (
              <div className="mb-3 flex flex-col items-end gap-2">
                <ChatAttachmentList attachments={humanAttachments} />
              </div>
            )}
            {message.content ? (
              <p className="whitespace-pre-wrap break-words leading-loose">{message.content}</p>
            ) : null}
          </div>
        </article>
      </div>
    );
  }

  if (isAi) {
    const hasTimeline = (events?.length ?? 0) > 0;
    return (
      <div className={`flex gap-3 ${animate ? "animate-chat-msg-enter" : ""}`}>
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center border border-border bg-accent font-display text-xs uppercase text-accent-on"
          aria-hidden="true"
        >
          {avatarLetter}
        </div>

        <article className="flex min-w-0 max-w-[80%] flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm text-fg">{agentName}</span>
            {message.status && <StatusBadge status={message.status} />}
            <time className="font-mono text-xs text-muted" dateTime={message.timestamp}>
              {formatTimestamp(message.timestamp)}
            </time>
          </div>

          <div className="chat-msg-bubble flex flex-col gap-3 border border-border border-l-2 bg-surface p-4 text-sm text-fg">
            {/* Thinking FIRST (think → then answer): ONE de-duplicated block
                above the markdown. The timeline carries the reasoning when
                turn events exist; message.thinking is the fallback for older
                turns. Expanded when the message is the LAST AI message so the
                post-stream swap keeps the reasoning visible in place. */}
            {hasTimeline && (
              <ThinkingBlock
                text={parentThinkingText || message.thinking}
                source={null}
                defaultExpanded={expandThinking}
              />
            )}

            <div className={MARKDOWN_PROSE_CLASSES}>
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
            </div>

            <StructuredResponseCard data={message.structured_response} />

            <div className="flex flex-col gap-2">
              {hitlDecisionEvents.map((ev) => {
                const action = ev.name ?? "";
                let label = "✎ Edited";
                let className = "border-accent text-accent";
                if (action === "approve") {
                  label = "✓ Approved";
                  className = "border-success text-success";
                } else if (action === "reject") {
                  label = ev.content ? `✗ Rejected: ${ev.content}` : "✗ Rejected";
                  className = "border-danger text-danger";
                }
                return (
                  <span
                    key={ev.id}
                    className={`inline-block w-fit border bg-surface px-2 py-1 font-mono text-xs ${className}`}
                  >
                    {label}
                  </span>
                );
              })}

              {hasParentTools && (
                <ToolCallGroup
                  threadId={threadId}
                  turnId={message.turn_id}
                  toolCallEvents={parentToolCalls}
                  toolCallCount={toolCallCount}
                />
              )}
              {/* Results NOT already surfaced by the collapsed group stay
                  visible for calls whose announcement was never streamed
                  (legacy turns) — the group fetches rows by turn id. */}
              {subagentTimelines.map((sub) => (
                <SubagentPanel
                  key={sub.name}
                  name={sub.name}
                  content={sub.content}
                  thinking={sub.thinking}
                  toolCalls={sub.toolCalls}
                  toolResults={sub.toolResults}
                />
              ))}
            </div>
          </div>

          {isAwaitingHitl && !!message.tool_calls?.length && !!threadId && isLast && (
            <HITLReviewPanel toolCalls={message.tool_calls} threadId={threadId} />
          )}
        </article>
      </div>
    );
  }

  return (
    <div className="flex justify-center">
      <span className="mx-auto inline-block border border-border bg-surface-warm px-3 py-1 font-mono text-xs uppercase tracking-[0.1em] text-muted">
        {message.content}
      </span>
    </div>
  );
}

const ChatMessage = memo(ChatMessageImpl, (prev, next) => {
  return (
    prev.agentName === next.agentName &&
    prev.threadId === next.threadId &&
    prev.message === next.message &&
    prev.events === next.events &&
    prev.isLast === next.isLast &&
    prev.animate === next.animate &&
    prev.expandThinking === next.expandThinking
  );
});

export default ChatMessage;
