# Archived documentation (historical)

These files describe **earlier versions** of WellMind V2. They are kept for reference and do
**not** describe the current offline implementation. For the current state, see the
[project README](../../README.md) and the documents in [`docs/`](../).

| Location | What it is |
|---|---|
| [`2026-11-27-online-version-analysis/`](2026-11-27-online-version-analysis/) | Source-code audit of the **online** version (Express + Socket.IO + MongoDB on Render, Azure OpenAI, FCM). Written 2026-11-27, before the offline restoration. Its security findings (no server auth, client-side API key, de-anonymisation) refer to code that has since been **removed**. Several safety and bug findings were fixed during the restoration (see [`../TESTING_AND_ISSUES.md`](../TESTING_AND_ISSUES.md)). |
| Git history: `00_START_HERE.md`, `ARCHITECTURE_DIAGRAMS.md` (commit `b4f09fb` and earlier) | Earlier "counselor system" notes describing a file structure that no longer existed even before the restoration. Removed from the working tree. Retrieve them with `git show b4f09fb:00_START_HERE.md` if needed. |

The online server code (`api/`, `config/`), counselor dashboard and counselor chat/call UI can
be recovered from commit `b4f09fb` (`origin/main` before the offline restoration).
