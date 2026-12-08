# Changelog

## 0.8.1 — 2026-12-08

- Add the missing agent-usage screenshot required by the plugin catalog; refresh cover and screenshots.

## 0.8.0 — 2026-12-07

- Chats tab: add a *Waiting for you* strip at the top with the end of each agent's reply, read from its terminal (`terminal:read`).
- Jump straight to a chat's terminal pane (`terminal.focus`); fall back to opening the workspace on older Orca versions.
- Pin folders with a star; pinned folders sort first and get shortcuts that show only their chats. Folders start collapsed.
- Add a status bar counter of chats waiting for you and the command *Chats: go to the next chat waiting for you*; each use cycles from the oldest waiting chat.
- Waiting notifications show the end of the reply instead of only the chat title.
- New setting to hide the status bar counter.

## 0.7.0 — 2026-11-14

- Add Gemini CLI readers for legacy JSON and current JSONL sessions, with project registry/marker lookup and deduplication of updated messages.
- Add Cursor CLI chat metadata and JSONL transcript readers. Preserve explicit missing-token states; never derive activity from filesystem modification times.
- Add agent filters, usage cards for four tools, agent participation per project, and input/output/cache details in all four panel languages.
- Keep agent/model/session identities separate across tools and use the newest copy of a repeated usage record.
- Show partial cost estimates and unavailable prices explicitly. Do not apply direct Anthropic prices to models run through other tools.
- Keep commits, pomodoro and tasks period-wide when filtering agent usage.
- Add parser, snapshot and report regression tests; refresh the offline demo, portable HTML preview, README and catalog images with fictional data.

Cursor CLI support covers local chat metadata and structured transcripts. Token usage is available only when explicitly recorded by Cursor; the Cursor IDE database is outside this integration.
