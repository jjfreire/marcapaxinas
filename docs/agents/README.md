# Agent roles

Roles for splitting marcapaxinas work between sessions: a person, a Claude Code session, a Claude Code subagent (`.claude/agents/marcapaxinas-*.md` wrap these files) or an orchestrated worker (Orca). Each role is a file here; whoever starts the work names the role, the task and the branch.

| Role | What it does | Edits code? | Suggested model |
|---|---|---|---|
| [implementer](implementer.md) | Builds one slice of a milestone end to end | Yes, on its branch | Opus at medium effort |
| [reviewer-spoilers](reviewer-spoilers.md) | Hunts spoiler leaks and authorization holes | No, reports | Sonnet at medium effort |
| [reviewer-ux](reviewer-ux.md) | Checks copy in three languages, touch, accessibility, design rules | No, reports | Sonnet at medium effort |

What makes a review independent is a fresh context, not a bigger model.

## How work is split

- **Foundation first, slices after.** Anything several slices share (schema changes, shared helpers, new dictionary sections, the page that hosts the tabs) lands first, in one commit on `main`. Then each slice (e.g. M2 notes, M2 characters, M2 quotes) can go to its own implementer on its own branch or worktree.
- **Files several slices touch** are the dictionaries (`i18n/dictionaries/*.ts`) and `PLAN.md`. Each slice adds its own top-level dictionary section (`notes`, `characters`…) so merges stay mechanical; only the person or session merging updates the Status section of `PLAN.md`.
- **Every slice goes through both reviewers** before it merges. A reviewer reads its role file from `main`, reviews the branch's latest commit and, from the second round, only what changed. After three rounds with findings still open, stop and hand it to the maintainer.
- **Product questions go to the maintainer**, never decided by an agent: write them as open questions with a proposal (see `CLAUDE.md`, "Working in this repo").
- With only one session at hand, do the same in order: foundation, each slice, then the two reviews as subagents (they can run in parallel).
