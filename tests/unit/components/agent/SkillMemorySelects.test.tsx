/**
 * Spec: skills pill select value-format contract (bug 2026-11-29)
 * The agent config stores skills as "skills/<name>/" (NO leading slash) — the
 * canonical format the backend skill loader resolves. The store listing
 * returns paths WITH a leading slash ("/skills/<name>/SKILL.md").
 *
 * SkillPillMultiSelect must bridge the two:
 *   - option values are CANONICAL ("skills/<name>/") so the edit form writes
 *     what the backend can load;
 *   - selected values are NORMALIZED before matching so both legacy formats
 *     (with or without leading slash) display in read-only viewers;
 *   - the empty message only shows when the store truly has no SKILL.md.
 *
 * Bug observed: the agent config viewer rendered "Skills (2)" followed by
 * "No skills found. Create skills in the Skills page first." because
 * selected "skills/x/" never matched option "/skills/x/".
 */
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderWithProviders } from "../../../utils/render";
import { SkillPillMultiSelect } from "@/application/components/agent/SkillMemorySelects";
import type { StoreFileMetadata, StoreFile } from "@/domain/entities/store/storeFile";

// Outbound boundary mocks: the store hooks/API (repo convention — mock the
// network-facing modules, never the component under test).
const { filesState, getFileImpl } = vi.hoisted(() => ({
  filesState: {
    data: undefined as StoreFileMetadata[] | undefined,
    isLoading: false,
  },
  getFileImpl: vi.fn(),
}));

vi.mock("@/application/hooks/store/useStoreFiles", () => ({
  useStoreFiles: () => filesState,
}));

vi.mock("@/infrastructure/api/store/storeApi", () => ({
  storeApi: {
    getFile: getFileImpl,
  },
}));

const SKILL_FILE = (name: string): StoreFile => ({
  path: `/skills/${name}/SKILL.md`,
  content: `---\nname: ${name}\ndescription: test skill\n---\nbody`,
});

function setupFiles(names: string[]) {
  filesState.data = names.map(
    (name) => ({ path: `/skills/${name}/SKILL.md` }) as StoreFileMetadata,
  );
  getFileImpl.mockImplementation((path: string) => {
    const name = path.replace(/^\/skills\//, "").replace(/\/SKILL\.md$/, "");
    return Promise.resolve(SKILL_FILE(name));
  });
}

describe("SkillPillMultiSelect — value format contract", () => {
  beforeEach(() => {
    filesState.data = undefined;
    getFileImpl.mockReset();
  });

  it("renders a selected skill stored in the canonical config format (no leading slash)", async () => {
    setupFiles(["prospection-icp"]);

    renderWithProviders(<SkillPillMultiSelect selected={["skills/prospection-icp/"]} readOnly />);

    expect(await screen.findByRole("button", { name: /prospection-icp/i })).toBeInTheDocument();
    expect(screen.queryByText(/no skills found/i)).not.toBeInTheDocument();
  });

  it("still renders a selected skill saved with a leading slash (legacy form format)", async () => {
    setupFiles(["prospection-icp"]);

    renderWithProviders(<SkillPillMultiSelect selected={["/skills/prospection-icp/"]} readOnly />);

    expect(await screen.findByRole("button", { name: /prospection-icp/i })).toBeInTheDocument();
    expect(screen.queryByText(/no skills found/i)).not.toBeInTheDocument();
  });

  it("emits canonical values (no leading slash) when a skill is toggled in edit mode", async () => {
    setupFiles(["rag"]);
    const onChange = vi.fn();
    const user = userEvent.setup();

    renderWithProviders(<SkillPillMultiSelect selected={[]} onChange={onChange} />);

    await user.click(await screen.findByRole("button", { name: /rag/i }));

    expect(onChange).toHaveBeenCalledWith(["skills/rag/"]);
  });

  it("shows the empty message only when the store has no SKILL.md", () => {
    setupFiles([]);

    renderWithProviders(<SkillPillMultiSelect selected={[]} readOnly />);

    expect(screen.getByText(/no skills found/i)).toBeInTheDocument();
  });
});
