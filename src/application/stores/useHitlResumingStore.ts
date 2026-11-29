import { create } from "zustand";

/**
 * Shared "a HITL decision is in flight for this thread" state.
 *
 * The decision POST holds until the whole resumed turn finishes — which can
 * take minutes (sub-agent chains re-run end to end). During that window the
 * thread still lists as `awaiting_hitl`, so both decision surfaces (the
 * /hitl inbox card and the chat HITLReviewPanel) must show a resuming state
 * and refuse a second decision — a second POST fails with "no pending
 * interrupt" and confuses the owner.
 *
 * Module-level (not React state): it must survive route navigation — the
 * owner may click on the inbox card, then open the thread in the chat. The
 * lifecycle (mark / clear) is owned by useSendMessage, the hook that
 * performs the POST.
 */
interface HitlResumingState {
  /** Thread ids with a decision POST in flight. */
  resumingThreads: ReadonlySet<string>;
  /** Mark a thread as resuming — call when a decision POST is sent. */
  markHitlResuming: (threadId: string) => void;
  /** Clear the resuming mark — call when the decision POST settles. */
  clearHitlResuming: (threadId: string) => void;
}

export const useHitlResumingStore = create<HitlResumingState>((set) => ({
  resumingThreads: new Set<string>(),
  markHitlResuming: (threadId) =>
    set((state) => {
      if (state.resumingThreads.has(threadId)) return state;
      const resumingThreads = new Set(state.resumingThreads);
      resumingThreads.add(threadId);
      return { resumingThreads };
    }),
  clearHitlResuming: (threadId) =>
    set((state) => {
      if (!state.resumingThreads.has(threadId)) return state;
      const resumingThreads = new Set(state.resumingThreads);
      resumingThreads.delete(threadId);
      return { resumingThreads };
    }),
}));

/** Mark a thread as resuming — callable outside React (mutation lifecycle). */
export function markHitlResuming(threadId: string) {
  useHitlResumingStore.getState().markHitlResuming(threadId);
}

/** Clear the resuming mark — callable outside React (mutation lifecycle). */
export function clearHitlResuming(threadId: string) {
  useHitlResumingStore.getState().clearHitlResuming(threadId);
}

/** True while a HITL decision for this thread is in flight on ANY surface. */
export function useHitlResuming(threadId: string): boolean {
  return useHitlResumingStore((state) => state.resumingThreads.has(threadId));
}
