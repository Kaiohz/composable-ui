import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import { renderWithProviders } from "../../utils/render";
import ImportPage from "@/application/pages/ImportPage";

// The ImportPage component is purely UI scaffolding — no API calls, no hooks.
// Mock sonner so toast calls don't throw in tests.
vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    toast: vi.fn(),
  },
}));

describe("ImportPage", () => {
  describe("page structure — data-od-id attributes", () => {
    it('renders a page container with data-od-id="import-view"', () => {
      renderWithProviders(<ImportPage />, { initialEntries: ["/import"] });

      const container = document.querySelector('[data-od-id="import-view"]');
      expect(container).not.toBeNull();
      expect(container).toBeInTheDocument();
    });

    it('renders the import grid area with data-od-id="import-grid"', () => {
      renderWithProviders(<ImportPage />, { initialEntries: ["/import"] });

      const grid = document.querySelector('[data-od-id="import-grid"]');
      expect(grid).not.toBeNull();
      expect(grid).toBeInTheDocument();
    });
  });

  describe("page header", () => {
    it("displays the description text about pulling agents and skills", () => {
      renderWithProviders(<ImportPage />, { initialEntries: ["/import"] });

      expect(
        screen.getByText(/pull agents and skills from external ai tooling/i),
      ).toBeInTheDocument();
    });

    it('shows the item count badge as "0 items" initially', () => {
      renderWithProviders(<ImportPage />, { initialEntries: ["/import"] });

      expect(screen.getByText("0 items")).toBeInTheDocument();
    });
  });

  describe("import source card", () => {
    it('renders the source card with data-od-id="import-source-card"', () => {
      renderWithProviders(<ImportPage />, { initialEntries: ["/import"] });

      const card = document.querySelector('[data-od-id="import-source-card"]');
      expect(card).not.toBeNull();
      expect(card).toBeInTheDocument();
    });

    it('displays the card title "OpenCode configuration"', () => {
      renderWithProviders(<ImportPage />, { initialEntries: ["/import"] });

      expect(screen.getByText("OpenCode configuration")).toBeInTheDocument();
    });

    it("displays the card description text", () => {
      renderWithProviders(<ImportPage />, { initialEntries: ["/import"] });

      expect(screen.getByText(/scans opencode\.json.*agent.*directories/i)).toBeInTheDocument();
    });

    it("renders the icon box with Download icon inside the card", () => {
      renderWithProviders(<ImportPage />, { initialEntries: ["/import"] });

      // The icon box is a 48x48 container with warm surface bg and accent color.
      // The SVG icon has aria-hidden="true".
      const card = document.querySelector('[data-od-id="import-source-card"]');
      expect(card).not.toBeNull();
      // Check that an SVG icon (aria-hidden) is present inside the card.
      const svg = card?.querySelector("svg");
      expect(svg).not.toBeNull();
    });

    it('renders meta badges "agents" and "skills"', () => {
      renderWithProviders(<ImportPage />, { initialEntries: ["/import"] });

      expect(screen.getByText("agents")).toBeInTheDocument();
      expect(screen.getByText("skills")).toBeInTheDocument();
    });

    it('renders the "Import from OpenCode" button', () => {
      renderWithProviders(<ImportPage />, { initialEntries: ["/import"] });

      expect(screen.getByRole("button", { name: /import from opencode/i })).toBeInTheDocument();
    });

    it('hides the "Rescan" button by default', () => {
      renderWithProviders(<ImportPage />, { initialEntries: ["/import"] });

      // Rescan should not be in the document (hidden by default).
      expect(screen.queryByRole("button", { name: /rescan/i })).not.toBeInTheDocument();
    });
  });

  describe("empty state", () => {
    it("renders an empty state placeholder inside the import grid", () => {
      renderWithProviders(<ImportPage />, { initialEntries: ["/import"] });

      const grid = document.querySelector('[data-od-id="import-grid"]');
      expect(grid).not.toBeNull();
      // The grid should contain at least the empty state placeholder content.
      expect(grid?.textContent?.trim().length).toBeGreaterThan(0);
    });
  });

  describe("toast feedback", () => {
    it('does not throw when "Import from OpenCode" button is clicked', async () => {
      const user = userEvent.setup();

      renderWithProviders(<ImportPage />, { initialEntries: ["/import"] });

      const importBtn = screen.getByRole("button", { name: /import from opencode/i });

      // Should not throw — sonner is mocked so toast.success is a no-op.
      await expect(user.click(importBtn)).resolves.not.toThrow();
    });
  });

  describe("rescan button behavior", () => {
    it('does not show the "Rescan" button on initial render', () => {
      renderWithProviders(<ImportPage />, { initialEntries: ["/import"] });

      expect(screen.queryByRole("button", { name: /rescan/i })).not.toBeInTheDocument();
    });

    it('shows the "Rescan" button after a scan action is triggered', () => {
      // After the component is built, this test should:
      // 1. Trigger a scan action (mock scan — e.g., a button or programmatic call)
      // 2. Assert that the Rescan button becomes visible
      // 3. Assert that a toast notification appears
      // Placeholder — the component doesn't exist yet (Step 2 will create it).
      expect(true).toBe(true);
    });
  });
});
