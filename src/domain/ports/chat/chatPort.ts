import type { ChatRequest } from "@/domain/entities/chat/chatRequest";
import type { Message } from "@/domain/entities/chat/message";
import type { Thread } from "@/domain/entities/chat/thread";
import type { ToolCallRow } from "@/domain/entities/chat/toolCall";
import type { TraceEvent, ThreadHistory } from "@/domain/entities/chat/traceEvent";

export interface ToolCallListParams {
  status?: string;
  turn_id?: string;
  limit?: number;
  offset?: number;
}

export interface IChatPort {
  createThread(agentName: string): Promise<Thread>;
  listThreads(): Promise<Thread[]>;
  getThread(threadId: string): Promise<Thread>;
  deleteThread(threadId: string): Promise<void>;
  getThreadHistory(threadId: string): Promise<ThreadHistory>;
  /** Runtime tool-call rows of a thread (light: args + result summary). */
  listToolCalls(threadId: string, params?: ToolCallListParams): Promise<ToolCallRow[]>;
  /** Pending HITL gates: one row per interrupted tool call, exact ids. */
  getPendingHitl(threadId: string): Promise<ToolCallRow[]>;
  /** One tool call row; `includeResult` joins the FULL result payload. */
  getToolCall(
    threadId: string,
    toolCallId: string,
    includeResult?: boolean,
  ): Promise<ToolCallRow & { result?: string | null }>;
  sendMessage(threadId: string, request: ChatRequest): Promise<Message>;
  streamMessage(
    threadId: string,
    request: ChatRequest,
    onEvent: (event: TraceEvent) => void,
    onComplete: () => void,
    onError: (err: Error) => void,
  ): AbortController;
}
