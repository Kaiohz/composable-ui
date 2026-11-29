/**
 * Spec: hitl-inbox.md — sidebar navigation entry
 * The SURFACES nav must gain a "HITL" destination pointing to /hitl,
 * positioned right after "Threads", following the existing NAV_ITEMS
 * NavLink/data-od-id/active-state patterns.
 *
 * Step-1 (Red): NAV_ITEMS does not include the HITL destination yet.
 */
import { screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderWithProviders } from "../../../utils/render";
import Sidebar from "@/application/components/layout/Sidebar";
import { useSidebarStore } from "@/application/stores/useSidebarStore";

vi.mock("@/application/hooks/auth/useCurrentUser", () => ({
  useCurrentUser: vi.fn(),
}));

import { useCurrentUser } from "@/application/hooks/auth/useCurrentUser";

// Route change must actually resolve the new page: mock pages to keep the
// router render minimal (repo convention from App / Sidebar tests).
vi.mock("@/application/pages/ChatPage", () => ({ default: () => <div /> }));
vi.mock("@/application/pages/SettingsPage", () => ({ default: () => <div /> }));
vi.mock("@/application/pages/HitlPage", () => ({ default: () => <div /> }));

describe("Sidebar — HITL navigation entry", () => {
  beforeEach(() => {
    vi.mocked(useCurrentUser).mockReturnValue({
      profile: {
        userId: "user-123",
        email: "jane@example.com",
        name: "Jane Doe",
        username: "jane",
      },
      isLoading: false,
      isError: false,
      error: null,
    });
    useSidebarStore.setState({ isOpen: false });
  });

  it("renders a HITL nav link pointing to /hitl with a stable data-od-id", () => {
    renderWithProviders(<Sidebar />, { initialEntries: ["/hitl"] });

    const link = screen.getByRole("link", { name: /hitl/i });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute("href", "/hitl");
    expect(link).toHaveAttribute("data-od-id", "nav-hitl");
  });

  it("places the HITL entry right after Threads in the SURFACES section", () => {
    renderWithProviders(<Sidebar />, { initialEntries: ["/"] });

    const threads = screen.getByRole("link", { name: /threads/i });
    const hitl = screen.getByRole("link", { name: /hitl/i });
    const agents = screen.getByRole("link", { name: /agents/i });

    const order = [threads.compareDocumentPosition(hitl), threads.compareDocumentPosition(agents)];
    // hitl and agents both come AFTER threads…
    expect(order.every((pos) => pos & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    // …and hitl comes BEFORE agents (i.e. right after Threads).
    expect(hitl.compareDocumentPosition(agents) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it("applies the active style when the HITL route is current", () => {
    renderWithProviders(<Sidebar />, { initialEntries: ["/hitl"] });

    const link = screen.getByRole("link", { name: /hitl/i });
    expect(link).toHaveClass("border-l-accent");
  });
});
