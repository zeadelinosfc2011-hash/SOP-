# Global Search Implementation Plan

> **For agentic workers:** Native implementation in this session; use test-driven development for the pure search utilities.

**Goal:** Add an immersive, keyboard-accessible global search that indexes searchable fields across all current SOP workspaces and filters results by area.

**Architecture:** A standalone browser module authenticates the current user, reads user-scoped Supabase records in pages, builds a temporary in-memory index, and performs accent-insensitive multi-term matching over text, dates, numbers, statuses, and durations. A modal overlay presents grouped results and routes selections through the existing SPA navigation. No database schema or RLS changes.

**Tech Stack:** Vanilla JavaScript ES modules, Supabase JS v2, CSS, Node built-in test runner.

**Spec:** Global search feature agreed in conversation (2026-12-01).

## Global Constraints

- Preserve the existing SPA and Supabase authentication flow.
- Use only the current authenticated user's records and retain existing RLS enforcement.
- Do not create or modify database tables, policies, or storage permissions.
- Do not expose signed file URLs or private file contents in search results.
- Index all existing text/metadata fields; binary file bodies require a later extraction/indexing capability.
- Keep the UI responsive on mobile and desktop.

## Review Focus

- A query with accents or mixed case must match the same text without accents.
- A query with multiple terms must match across the indexed record text, not only the title.
- Durations must be searchable in seconds, minutes, and hours.
- One unavailable table must not prevent results from other workspaces.
- Search must not return another user's records or retain records after logout.

---

### Task 1: Search matching utilities

**Files:**
- Create: `js/global-search-utils.mjs`
- Test: `tests/global-search.test.mjs`

**Interfaces:**
- Produces: `normalizeSearchText(value)`, `matchesSearchText(recordText, query)`, `formatSearchDuration(seconds)`, `buildSearchExcerpt(text, query, maxLength)`.

- [ ] Write tests for accent-insensitive matching, all-term matching, duration representations, and contextual excerpts.
- [ ] Run tests and verify expected failures.
- [ ] Implement the four pure utilities.
- [ ] Run the test file and existing workspace utility tests.

### Task 2: Search data index and modal

**Files:**
- Create: `js/global-search.js`
- Create: `css/global-search.css`
- Modify: `index.html`

**Interfaces:**
- Consumes: utilities from Task 1 and `supabase` from `js/supabase.js`.
- Produces: `mountGlobalSearch()`; UI uses `data-search-area` and `data-search-section` attributes.

- [ ] Query the existing tables in pages, filtered by authenticated user ID; enrich related subject, project, category, and habit labels.
- [ ] Build searchable documents for tasks, subjects, sessions, study-material metadata, projects, milestones, calendar events, goals, habits and entries, finance transactions/categories, notes, and profile.
- [ ] Render accessible modal with search input, area filters, grouped results, highlighted matches, loading/empty/error states, and refresh control.
- [ ] Add Ctrl/Cmd+K, Escape, focus management, and mobile-responsive layout.
- [ ] Verify that table errors are isolated and logout clears in-memory index.

### Task 3: SPA integration and verification

**Files:**
- Modify: `index.html`
- Modify: `js/tasks-router.js`

- [ ] Mount global search after dashboard auth state is established.
- [ ] Route result selections using existing `data-section` navigation.
- [ ] Ensure search modal does not conflict with module launcher or auth view.
- [ ] Run automated utility tests and inspect all changed files after commits.
