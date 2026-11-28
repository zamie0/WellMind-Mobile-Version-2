# 05 — Security, Privacy and Mental-Wellness Safety Review

> Method: static review of source code only. No intrusive testing was performed, no secrets were read (no `.env` exists in the repository; `.env.example` holds placeholders only), and no live systems were contacted. Findings are **verified by code inspection** unless marked otherwise. Severity: **Critical / High / Medium / Low / Informational**.
>
> **Context:** WellMind processes mental-health data (mood, journals, depression/anxiety screening results, crisis-related chat). In most frameworks this is *sensitive personal data*, including Malaysia's PDPA 2010 ("sensitive personal data" covers physical or mental health). This document **does not claim legal compliance or non-compliance**. It flags gaps that a PDPA review would very likely raise.

---

## 1. Security findings

### SEC-01 — No authentication or authorization on any REST endpoint — **Critical**
- **Evidence:** No auth middleware in `api/server.js`. Login returns a user object only (`api/user/user.controller.js:149-168`, `api/counselor/counselor.controller.js:40-59`). Every handler trusts IDs from the URL, query or body: `listConversations` (`chat.controller.js:157-174`), `listMessages` (`:176-193`), `listAppointments` (`appointment.controller.js:31-46`), `updateUserProfile` (`user.controller.js:55-101`), `updateUserPin` (`:103-125`), `updateCounselorPin`, `registerPushToken`, `updateAppointmentStatus`.
- **Impact:** Anyone who can reach the API can:
  - read any conversation's messages and attachments, given a conversation ID (24-hex; IDs leak through other endpoints);
  - list any user's or counselor's conversations and appointments;
  - **reset any user's or counselor's PIN**;
  - change any user's name or avatar;
  - change any appointment's status;
  - register their own device token on someone else's account to receive their push previews;
  - impersonate a counselor when sending, by supplying the counselor's ID (the "participant" check at `chat.controller.js:211-214` only compares against the claimed ID).
- **Mitigation:** Issue short-lived signed tokens (JWT or opaque session) at login. Add auth middleware that derives `req.user` from the token. Ignore client-supplied `userId`/`participantId`/`senderId`. Enforce ownership and role on every route (users touch only their own resources; counselors only conversations or appointments assigned to them).

### SEC-02 — Socket.IO is unauthenticated; any client can join any room — **Critical**
- **Evidence:** `chat:identify` accepts any `{role, participantId}` and joins `<role>:<id>` (`api/server.js:100-141`). `conversation:join` joins any room (`:143-145`). Presence lists of all online user and counselor IDs are broadcast to every socket (`:51-61`).
- **Impact:** Real-time interception of another person's messages (`message:new`), conversation previews (`conversation:updated` includes `lastMessage`), appointment updates and **incoming call offers**. Attackers can inject call signalling. Online-status tracking of every user is possible.
- **Mitigation:** Authenticate in the `io.use()` handshake with the same token. Derive role and ID server-side. Authorise `conversation:join` against DB membership. Stop broadcasting user presence globally (send counselor presence only, and only to users).

### SEC-03 — Azure OpenAI API key embedded in the client bundle — **Critical**
- **Evidence:** `import.meta.env.VITE_AZURE_OPENAI_API_KEY` is read in browser code and sent as the `api-key` header (`src/lib/azureOpenAI.ts:13-46`). Vite inlines every `VITE_*` variable into the built JS. The APK contains `dist/` assets.
- **Impact:** Anyone with the APK or web bundle can extract the key and use the Azure resource at the owner's cost, or exhaust quota and break MindBuddy. Prompt/response content policy cannot be enforced server-side.
- **Mitigation:** **Rotate the key now** if a build has ever been shared. Move AI calls behind a backend `/api/mindbuddy` endpoint (authenticated, rate-limited, with server-side safety checks and logging policy).

### SEC-04 — De-anonymisation of "anonymous" users — **High**
- **Evidence:**
  1. Conversations store the user's real account ObjectId (`counselorChatStore.createCounselorProfile(..., authUser.id)` at `CounselorSupportChat.tsx:57,97`; `Conversation.userId`).
  2. Counselors receive `userId` in every conversation DTO (`chat.controller.js:11-23`).
  3. `PATCH /api/user/:userId/profile` with a harmless body such as `{"notificationsEnabled":true}` returns `publicUser` including **email and name** (`user.controller.js:5-16, 93-96`), and needs no auth.
- **Impact:** A counselor, or any party who sees a conversation, can resolve an "Anonymous" chat to a real email address. Users disclosing sensitive information under the impression of anonymity are exposed.
- **Mitigation:** Use a separate random pseudonymous ID per user (or per conversation) for counselor-facing data. Never return email from endpoints that are not authenticated self-requests. Describe the feature accurately as "pseudonymous: your counselor sees a nickname, the service can still identify you".

### SEC-05 — PIN brute force and weak local PIN fallback — **High**
- **Evidence:** 6-digit PINs. `POST /api/user/:id/pin/verify` and the counselor equivalent have **no attempt limit or delay** (`user.controller.js:127-147`). The client lockout is a React state counter (`pages/PinVerify.tsx:24-33`). The client also stores `simpleHash(pin)` (a 32-bit string hash) in `localStorage` and accepts it when the API call fails (`authStore.ts:6-14, 278, 317-325`).
- **Impact:** 10⁶ combinations can be enumerated online quickly. On-device, an attacker can recover the PIN offline from the weak hash, or force the fallback path by blocking the network.
- **Mitigation:** Server-side attempt counters with exponential back-off and lockout. Remove the local fallback, or replace it with a proper KDF using Android Keystore / biometric unlock. Consider the PIN a convenience lock, not an authentication factor.

### SEC-06 — PIN gate bypass via non-index routes and deep links — **High**
- **Evidence:** The PIN check is inside `WellMind-User/Index.tsx:53-56` (route `/`) and `CounselorIndex.tsx` only. All other user routes render directly (`App.tsx:64-78`). Push action handlers navigate with `window.location.assign('/Counselor?conversationId=…')` (`lib/nativeNotifications.ts:89-91`). In a browser, any URL works.
- **Impact:** After the app restarts (`isPinVerified` resets to false), tapping a message notification opens counselor chats **without the PIN**. MindBuddy history, insights and assessments are reachable by URL in web builds.
- **Mitigation:** Add a top-level gate in `RootNavigator` that renders PinVerify for **all** routes when `hasPin && !isPinVerified`. Re-lock after inactivity or when the app goes to the background (Capacitor `App` `appStateChange`).

### SEC-07 — No per-user data isolation on the device; logout leaves data and identity behind — **High**
- **Evidence:** Stores persist under fixed keys (`wellmind-storage`, `wellmind-mindbuddy-chat`, `wellmind-counselor-chat`, `wellmind-assessments`, …). `logout()` only resets session flags (`authStore.ts:249-258`). `counselorChatStore` persists `counselorProfile` (with the previous user's ID) and only creates a new one if none exists (`CounselorSupportChat.tsx:55-58`). The socket identity (`lastIdentity`) and joined rooms persist after logout (`lib/realtimeCounselorChat.ts:35-56`).
- **Impact:** On a shared or handed-over device, the next account sees the previous user's moods, journal, MindBuddy conversations and assessment results. It may **chat with counselors as the previous user** and keep receiving the previous user's real-time messages until reload.
- **Mitigation:** Namespace persisted state by user ID (or clear all stores on logout and account switch). Disconnect and recreate the socket on logout. Ideally move sensitive records server-side with encryption.

### SEC-08 — Cleartext transport allowed; no TLS configuration — **High** (for any real deployment)
- **Evidence:** `android:usesCleartextTraffic="true"` (`AndroidManifest.xml`). `.env.example` uses `http://LAN_IP:5001`. The default is `http://localhost:5001`. The server uses `http.createServer` only.
- **Impact:** Credentials, PINs, chat content and attachments travel in plaintext on Wi-Fi.
- **Mitigation:** Terminate TLS (reverse proxy or managed hosting). Use `https://`/`wss://`. Remove cleartext permission (or restrict it to debug via a network security config).

### SEC-09 — Permissive CORS; no rate limiting, security headers or request-size discipline — **Medium**
- **Evidence:** `Access-Control-Allow-Origin: *` default (`server.js:19,33`). No helmet. No rate limiter. 8 MB JSON body limit (`:30`). Avatar strings are unbounded within that limit.
- **Mitigation:** Allow-list origins (including `capacitor://localhost` / `http://localhost` for the app), add `helmet`, add `express-rate-limit` on auth, PIN and message routes, and add per-field size limits.

### SEC-10 — Counselor emails exposed publicly — **Medium**
- **Evidence:** `publicCounselor` includes `email` (`counselor.controller.js:5-19`), returned by the unauthenticated `GET /api/counselor`.
- **Mitigation:** Remove email from public DTOs.

### SEC-11 — Chat stored in plaintext server-side; E2E module is dead code — **Medium**
- **Evidence:** `Message.text` and `Conversation.lastMessage` are plaintext (`api/models/*`). `src/lib/e2eCrypto.ts` (ECDH/AES-GCM, with a header comment claiming "Real end-to-end encryption") is used only by the unused legacy `src/lib/counselorChatStore.ts`.
- **Impact:** DB operators and anyone with DB access (or any API caller, given SEC-01) can read counseling conversations. The existence of E2E code may lead stakeholders to wrongly believe chats are encrypted.
- **Mitigation:** At minimum, enable encryption at rest (MongoDB Atlas default or field-level encryption) and document it accurately. True E2E would require a public-key directory and multi-device key handling; scope it carefully.

### SEC-12 — Sensitive data in unencrypted `localStorage`; Android backup enabled — **Medium**
- **Evidence:** Journals, moods, assessments, MindBuddy chats and the weak PIN hash are stored in WebView `localStorage`. `android:allowBackup="true"`.
- **Mitigation:** Disable backup or use backup rules that exclude WebView data. Consider encrypted storage (e.g. a Capacitor secure-storage plugin backed by the Keystore) for sensitive items.

### SEC-13 — Message content in push and local notifications — **Medium**
- **Evidence:** Server push body = message text (`chat.controller.js:77-87`). Local notification body = message text (`hooks/useGlobalCallListener.ts:57-63`).
- **Impact:** Counseling content appears on lock screens and in notification history. It is also sent to Google FCM.
- **Mitigation:** Use generic previews ("New message from your counselor"). Add an option to show content.

### SEC-14 — Weak account lifecycle controls — **Low**
6-character minimum passwords, no email verification, no password reset, no password change, no account lockout, no session expiry or revocation.

### SEC-15 — Appointment manipulation — **Medium**
Anyone can create appointments for arbitrary user IDs and set any status, including a user "confirming" their own appointment (`appointment.controller.js:48-119`). No date or slot validation. A double-booking race is possible (non-unique index).

### SEC-16 — Unvalidated attachments — **Low**
MIME type and name come from the client. Base64 is not checked. Files are served back to any requester through the messages endpoint (`chat.controller.js:37-58`). If attachments are ever rendered or downloaded with the client-provided MIME, this can enable content spoofing. Validate type by magic bytes and restrict to an allow-list.

### SEC-17 — Sensitive values logged to console — **Low**
`[MindBuddyExplainableDecision]` logs intent, emotion and risk score per message (`src/lib/mindbuddy/explainableLogger.ts:51`). `useVideoCall` logs SDP and constraint details. On Android these reach logcat.

### SEC-18 — Deprecated push infrastructure — **Informational**
The legacy FCM HTTP API with a server key (`api/utils/pushNotifications.js:4,27`) has been retired by Google in favour of HTTP v1 with OAuth service accounts. Push is expected to fail.

### Positive security observations
- Passwords and PINs are hashed server-side with PBKDF2-SHA512 (100k iterations, random salt) and compared with `timingSafeEqual` (`api/utils/password.js`).
- Mongoose `strictQuery` is on. Express 5's default "simple" query parser returns strings or arrays, not nested objects, so operator injection through `participantId` is unlikely. Body fields are coerced with `String(...)` in most handlers. NoSQL-injection risk in the present code appears low, though this was not tested.
- Login responses never return hashes.
- WebRTC media is encrypted by DTLS-SRTP.

---

## 2. Privacy findings

| ID | Severity | Finding | Evidence | Recommendation |
|---|---|---|---|---|
| PRV-01 | **High** | The onboarding promise "All your data stays on your device. We never share your personal information" is **false**: account data, counselor chats and attachments go to the server; MindBuddy messages go to Microsoft Azure OpenAI; push previews go to Google FCM | `pages/Onboarding.tsx:22` | Replace with an accurate, plain-language privacy notice and a privacy policy |
| PRV-02 | **High** | MindBuddy sends the user's last 8 messages, often deeply sensitive, to Azure OpenAI **without any consent prompt or disclosure** | `MindBuddyChat.tsx:322-330`, `azureOpenAI.ts:212-218` | Explicit opt-in consent before first use; disclose processor and region; minimise context; route through the backend |
| PRV-03 | Medium | "Export data" exports only the settings object; "Delete data" is disabled ("For demo purposes") and there is no account-deletion endpoint | `Profile-Page/PrivacySettings.tsx:16-33` | Implement real export (local + server data) and deletion (server cascade + local wipe) |
| PRV-04 | Medium | Privacy toggles (`shareAnonymousData`, `showProfileInCounselorChat`, `allowDirectMessages`) and `dataRetentionDays` are **saved but never enforced** | grep shows no consumers outside settings screens | Enforce them or remove them |
| PRV-05 | Medium | "Anonymous" chat is only a display-name swap (**pseudonymous**, and de-anonymisable via SEC-04). Avatars are not sent to counselors, but userId is. | `CounselorSupportChat.tsx`, `chat.controller.js` | Rename the feature and fix SEC-04 |
| PRV-06 | Low | Camera, microphone and notification permissions are requested on first launch, before login or purpose is clear | `App.tsx:86-120`, `useAppPermissions.ts:180-…` | Request just in time |
| PRV-07 | Medium | No server retention policy: messages, appointments and push tokens are kept forever | models have no TTL | Define and implement retention |
| PRV-08 | Low | Health Connect data is processed on device only (no network calls found). This is good, but no in-app rationale text was reviewed beyond `PermissionsRationaleActivity` | `PermissionsRationaleActivity.kt` | Provide a clear health-data rationale screen (Play policy requirement) `[verify]` |
| PRV-09 | Medium | No consent records, privacy policy, terms or age gating (students may be minors in some programmes) | none found | Add consent flow and age policy |

**Is anonymous chat truly anonymous?** **No.** It is **pseudonymous at the UI level only**. The backend links every "anonymous" conversation to the user's account ID. Because of SEC-01/SEC-04, the real email can be retrieved by anyone holding that ID.

**PDPA-relevant gaps (non-exhaustive, not legal advice):** notice and choice (PRV-01/02), consent for sensitive (mental-health) data, security principle (SEC-01…13), retention (PRV-07), data integrity and access/correction rights (PRV-03), and cross-border transfer disclosure (Azure/FCM region not specified).

---

## 3. MindBuddy and AI analysis

### 3.1 Does MindBuddy actually use AI?
**Yes.** It calls the **Azure OpenAI Chat Completions REST API** directly from the client (`src/lib/azureOpenAI.ts:29-55`). The default deployment name is `gpt-4.1` and the default API version is `2025-01-01-preview`; both can be overridden with `VITE_AZURE_OPENAI_DEPLOYMENT` and `VITE_AZURE_OPENAI_API_VERSION`. The real deployment cannot be confirmed without the `.env`. **Two LLM calls are made per user message:**
1. **Semantic classifier** (temp 0, 180 tokens). It returns strict JSON with intent, emotion, self-harm intent, hopelessness, stress and escalation (`semanticClassifier.ts:149-202`).
2. **Reply generation** (temp 0.3–0.92, **72–120 max tokens**) with a mode-specific system prompt (`MindBuddyChat.tsx:140-226, 322-330`).

If configuration is missing or a call fails, MindBuddy uses the **local keyword classifier** and **canned replies** (`MindBuddyChat.tsx:23-47, 344-351`). The app keeps working offline in a degraded, scripted way.

### 3.2 Processing pipeline
```mermaid
flowchart TD
  M[User message] --> T{"detectCrisisTriggers\n(substring list, MindBuddyChat.tsx:73-112)"}
  T -- match --> CR["Immediate canned crisis reply\n+ Befrienders / Talian Kasih / 999\n(no LLM call)"]
  T -- no --> P["preprocessText\n(Manglish/slang normalisation, typo map)"]
  P --> L{"local SELF_HARM_PHRASES?\n(semanticClassifier.ts:39-54)"}
  L -- yes --> S1["semantic = self_harm_risk 0.95"]
  L -- no --> AI["Azure classifier (JSON)"]
  AI -- parse fail / error --> KW[local keyword classifier]
  AI --> S1b[semantic result]
  KW --> S1b
  S1 & S1b --> R["safetyRuleEngine: direct self-harm, harm-to-others,\nhopelessness, passive ideation, slang, humour, protective factors"]
  R --> RS["riskScoringEngine: 5 dimensions → overall_risk 0–100"]
  RS --> TR["emotionTrendEngine (localStorage, last 12)"]
  TR --> D["decision: normal ≤30 / peer 31–60 / crisis >60\n+ confidence gating + cooldown"]
  D --> LBL["label: crisis / severe / depress / anxious / stress / happy / calm / neutral"]
  LBL --> MODE["response mode → system prompt"]
  MODE --> GEN[Azure reply] --> UI["Chat + alerts\n(crisis alert with tel: links, severe alert → counselor, peer-support alert)"]
```

### 3.3 Capabilities and limits

| Question | Answer |
|---|---|
| Dynamic responses? | Yes (LLM), with canned fallback |
| Rule-based parts? | Crisis trigger list, keyword classifier, slang lists, risk formulas, thresholds |
| Context | Last 8 messages to the reply model; last 6 (preprocessed) to the classifier; last 10 for rule-engine context |
| History persistence | Yes, in `localStorage` (`wellmind-mindbuddy-chat`), unbounded, not per-user, no server copy |
| Uses mood or assessment data? | **No.** Only the pet name and the detected emotion of the current message. |
| Personalisation | Minimal (pet name, response mode) |
| Error handling | `try/catch` → fallback reply. Classifier failure → keyword classifier. Missing config throws and is caught. |
| Data sent externally | User message text and recent history to Azure OpenAI. The pet name is in the system prompt. No email or user ID is sent. |
| Explainability | Decision reasons are logged to the console (`explainableLogger.ts`) |

### 3.4 Safety mechanisms: strengths
- **Defence in depth:** a deterministic crisis short-circuit that does not depend on the LLM or the network; a local self-harm phrase override before the LLM; label overrides ("blocked low-arousal label for direct self-harm content", `azureOpenAI.ts:281-287`).
- **Localised crisis resources:** Befrienders Malaysia 03-7627 2929, Talian Kasih 15999, Emergency 999, with one-tap `tel:` buttons (`MindBuddyChat.tsx:643-689`). Numbers were not independently verified in this audit.
- **Slang awareness** reduces false alarms from academic hyperbole ("this exam killed me").
- **Crisis-mode prompt** instructs the model to ask directly about safety, provide resources and keep engaging.

### 3.5 Safety findings

| ID | Severity | Finding | Evidence | Recommendation |
|---|---|---|---|---|
| SAF-01 | **High** | The system prompt tells the model: "You are … a warm and empathetic **AI counselor** … You are **NOT a chatbot** … using **proven therapeutic techniques**" (CBT, MI, solution-focused). This misrepresents an LLM as a counselor and invites it to deliver quasi-therapy. | `MindBuddyChat.tsx:146-176` | Reframe as a "supportive wellness companion, not a therapist". Forbid diagnosis and treatment advice. Show a visible in-chat disclaimer. |
| SAF-02 | **High** | **Escalation suppression:** a second crisis decision within 10 minutes is downgraded to `peer_support_suggestion` unless risk rises by more than 25 points (`escalationManager.ts:34-73`). Low-confidence crisis decisions are downgraded even when direct self-harm is detected, unless overall risk ≥ 70 (`azureOpenAI.ts:246-259`). Repeated suicidal statements may therefore receive *less* intensive handling. | cited | Never downgrade crisis handling for safety alerts. Use cooldowns only to avoid repeating the *same UI modal*, while still applying crisis-mode replies and resources every time. |
| SAF-03 | **High** | PHQ-9 **item 9** ("thoughts that you would be better off dead or hurting yourself") is not checked separately. A respondent with low total score but a positive item 9 gets "Minimal/Mild" advice with no crisis pathway. | `SelfAssessment.tsx:24-48,135` | Any item-9 answer > 0 should trigger an immediate supportive safety screen with crisis numbers and a counselor option |
| SAF-04 | Medium | PSS-4 items 2 and 3 are labelled "(reverse)" to users and **not reverse-scored**, so totals and bands are wrong. The cut-offs are custom (PSS-4 has no official clinical bands). | `SelfAssessment.tsx:71-91,135` | Reverse-score (4 − value). Remove the label. Present results as relative ("higher than typical") with sources. |
| SAF-05 | Medium | Detection gaps: no Malay crisis phrases (e.g. "bunuh diri" is not present in any list); the safe-slang list includes **"i want to die lol" / "die lol" / "want to die haha"**, which can mask genuine ideation expressed with humour. Preprocessing strips particles ("lah", "la") and maps "gila" to "very" **before** the slang list is checked, so entries like "die lah" or "tension gila" can never match (inconsistent behaviour) `[logic inferred from code; not executed]`. | `safetyRuleEngine.ts:3-36`, `preprocessingService.ts`, `semanticClassifier.ts:32-54` | Add BM/Manglish crisis lexicon reviewed by clinicians. Treat humour qualifiers as *uncertain*, not safe. Unit-test the pipeline. |
| SAF-06 | Medium | Mood "prediction" shows a confident-looking percentage (60–85%) that is **hard-coded**, not statistically derived | `wellmindStore.ts:889-969` | Remove the percentage or label it "rough trend" |
| SAF-07 | Medium | The Panic Support flow has no crisis numbers or human contact option | `Home-Page/PanicButton.tsx` | Add a persistent "Need urgent help?" panel |
| SAF-08 | Medium | Counselor qualification is not verifiable in-app. Approval is a DB flag set outside the system; `isVerified` and certificates are not surfaced or validated. | `Counselor.js`, `counselor.controller.js:50` | Admin verification workflow; show credentials or licensing to users |
| SAF-09 | Low | Reply token caps (72/100/120) may cut responses mid-sentence, including crisis replies. The UI crisis alert and canned crisis message mitigate this. | `MindBuddyChat.tsx:329` | Raise caps for crisis/high-risk modes, or use stop-sequence-friendly prompts |
| SAF-10 | Low | Crisis trigger substrings cause false positives ("end it" matches "pretend it", "blend it"; "i give up" and "what's the point" match casual speech). Repeated false crisis alerts can cause alarm fatigue. | `MindBuddyChat.tsx:74-90` | Word-boundary regexes and context; keep high sensitivity but soften the UX for ambiguous matches |
| SAF-11 | Medium | No automatic human escalation: crisis detection never notifies a counselor or duty officer. Escalation depends entirely on the user tapping a number. | — | For a supervised deployment, define an escalation protocol (with consent) |
| SAF-12 | Low | The gamified pet decay and streak guilt messages may harm vulnerable users | `wellmindStore.decayPetStats`, `notificationScheduler.ts:65-68` | Make them gentle or optional |

### 3.6 Assessment instruments

| Instrument in app | Recognised source? | Fidelity |
|---|---|---|
| PHQ-9 | Yes (Kroenke, Spitzer & Williams, 2001; public domain) | Items **paraphrased/shortened**; scale and cut-offs standard. A validated Malay version exists and is not used. |
| GAD-7 | Yes (Spitzer et al., 2006; public domain) | Items close to the original; standard cut-offs |
| PSS-4 | Yes (Cohen et al., 1983) | **Scoring incorrect** (no reverse scoring); custom bands |
| Burnout | — | Not implemented (README claims it) |

Screening ≠ diagnosis. The app does display "screening tools, not a diagnosis" (`SelfAssessment.tsx:506`) and an onboarding disclaimer (`Onboarding.tsx:347`). The `index.html` description claims the app "helps you detect early signs of depression and anxiety", which should be softened.

### 3.7 Ethical summary
WellMind distinguishes wellness support from treatment in its static copy. However, **the AI framing, the escalation downgrade, missing item-9 handling and overstated privacy** together could lead a vulnerable student to over-trust the app, under-receive crisis support, or disclose information they believe is anonymous. These must be fixed before any real-user pilot. Any pilot should also involve **clinical oversight and an ethics/IRB review**.
