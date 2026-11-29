import { bullets, docLink, lbl, para, steps, sub, txt, type DocChapter } from "../types";

/**
 * DOC-13 — HITL. The pending-approvals inbox: every gated run across chat,
 * crons and one-shot MCP executions waiting on an owner decision.
 */
const hitl: DocChapter = {
  doc: "DOC-13",
  slug: "hitl",
  navLabel: "HITL",
  title: "HITL — Pending Approvals",
  blocks: [
    para(
      txt(
        "Agents with HITL rules pause before the gated tool runs: a send, a write to an external system, a file deletion — anything you decided must not happen silently. When a run hits such a gate it parks, and nothing happens until you decide. The ",
      ),
      lbl("HITL"),
      txt(
        " surface gathers every parked run in one inbox, so a gate never waits unnoticed on a thread you are not watching — this is where cron and one-shot runs surface their approvals.",
      ),
    ),

    sub("What a gate card shows"),
    bullets(
      [
        txt("The "),
        lbl("agent"),
        txt(" that hit the gate and the badge for where the run came from ("),
        lbl("chat"),
        txt(", "),
        lbl("cron"),
        txt(" or "),
        lbl("mcp"),
        txt(" one-shot)."),
      ],
      [
        txt("The gated "),
        lbl("tool"),
        txt(" name(s), the time the run parked, and the thread id — press "),
        lbl("Review Data"),
        txt(" to expand the exact tool arguments before deciding."),
      ],
      [
        txt("A link to "),
        lbl("Open thread"),
        txt(" for the full conversation context around the gate."),
      ],
    ),

    sub("Decide"),
    steps(
      [
        txt("Press "),
        lbl("Approve"),
        txt(
          " on the card to let every gated tool call of that run proceed — the conversation resumes immediately and the card clears.",
        ),
      ],
      [
        txt("Press "),
        lbl("Reject"),
        txt(" for an optional reason, then "),
        lbl("Confirm Reject"),
        txt(" — the agent receives the refusal and continues without running the tool."),
      ],
      [
        txt(
          "Nothing is ever sent by the inbox itself: approving only releases the gated tool call the agent requested (see the ",
        ),
        docLink("/documentation/agents", "Agents"),
        txt(" chapter for how gates are declared)."),
      ],
      [
        txt("A decision "),
        txt("resumes the agent"),
        txt(
          " — the POST runs until the whole resumed turn finishes, which can take minutes with sub-agent chains. While it runs every decision surface shows ",
        ),
        lbl("Resuming thread…"),
        txt(" and refuses a second decision for that thread."),
      ],
    ),

    sub("Rejections are final"),
    steps(
      [
        txt(
          "When you reject a gated operation, the agent may not run it and may not get around the refusal by re-attempting it — a retry (a new tool call id, a new sub-agent delegation, different arguments) is ",
        ),
        txt("rejected automatically"),
        txt(" without asking you again."),
      ],
      [
        txt(
          "If the agent keeps trying after two automatic rejections, the run is terminated with an explicit error instead of looping. Nothing you rejected is ever executed.",
        ),
      ],
      [
        txt("A rejection binds until you send a "),
        txt("new message"),
        txt(
          " to the thread — fresh instructions re-enable the operation and its gate surfaces again for a new decision.",
        ),
      ],
    ),

    sub("Keep in mind"),
    bullets(
      [
        txt(
          "The list refreshes itself; new gates (for example from a Monday cron) appear without a reload.",
        ),
      ],
      [txt("A decision you submit clears the card instantly — resolved runs never linger.")],
      [
        txt(
          "Gates from agents that no longer exist do not surface: their threads can never be resumed, so there is nothing to decide.",
        ),
      ],
      [
        txt("When nothing is parked the page reads "),
        lbl("No pending approvals — all clear"),
        txt(" — that is the goal state."),
      ],
    ),
  ],
};

export default hitl;
