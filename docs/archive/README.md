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

## Security review of this archive (2026-11-28)

The archived audit was reviewed before keeping it in this **public** repository:

- **No secrets, credentials, API keys, connection strings, hostnames, IP addresses, e-mail addresses or personal data** are present.
- It **does** describe security weaknesses of the retired online backend: unauthenticated endpoints, Socket.IO identity spoofing, a client-side Azure key, and a de-anonymisation path. That code was removed from the working tree in 2.1.0, but it remains in public Git history (commit `b4f09fb` and earlier), so the reports add little beyond what the history already shows.
- **Action for the owner:** if the old Render service, its MongoDB database or the Azure OpenAI resource still exist, shut them down or rotate their credentials. The current app does not use them.
- Git history has **not** been rewritten. Doing so (e.g. to purge the vendored third-party keystore or old build output) requires the owner's explicit approval and a force-push.
