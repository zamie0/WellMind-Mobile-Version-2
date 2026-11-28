# 04 — UI/UX and Design System Analysis

> **Important limitation:** the app could **not be run or viewed**, because `node_modules` is not installed and installing was out of scope. **Every finding below comes from reading the source code** and is labelled `[source]`. Nothing has been visually verified. Items that need visual confirmation are marked `[verify visually]`.

---

## 1. Overall design concept `[source]`

- **Calm, nature-inspired and soft.** The palette is sage/teal green with coral, sky, lavender and honey accents on cream backgrounds. Cards are heavily rounded (`--radius: 1rem`, with `2xl`/`3xl` used widely). Gradients and blurred "orb" decorations sit in the background.
- **Mobile-first single column.** Content is constrained to `max-w-md`, with a fixed bottom navigation and iOS-style safe-area padding (`env(safe-area-inset-top)`).
- **Playful and gamified.** Emoji are used heavily (mood buttons, toasts such as "Welcome back! 🌿"), alongside a virtual pet, coins, badges and confetti-style motion.
- **Typography:** the DM Sans variable font is loaded from Google Fonts (`index.html`). Headings use tight letter-spacing (`-0.02em`).

This direction suits a student wellness app: warm, low-threat, not clinical. The gamification and emoji density could feel trivialising when a user is in acute distress. Severe-state screens (crisis alert, panic flow) appropriately switch to calmer gradients and fewer emoji.

---

## 2. Design system inventory `[source]`

### 2.1 Colour tokens (`src/index.css`, `tailwind.config.ts`)
| Token | HSL | Use |
|---|---|---|
| `--primary` / `--sage` | 160 35% 45% | primary actions, active nav |
| `--accent` / `--coral` | 20 85% 75% | counselor role accent, highlights |
| `--background` | 45 30% 98% (cream) | page |
| `--foreground` | 200 15% 20% | text |
| `--muted-foreground` | 200 10% 50% | secondary text |
| `--destructive` | 0 70% 55% | panic button, errors |
| Emotion tokens | `--emotion-happy/neutral/sad/anxious/stressed/exhausted/numb` | mood UI |
| Gradients / shadows | `--gradient-sage/calm/sunrise/hero`, `--shadow-soft/card` | cards, hero |

**But the tokens are mostly bypassed.** The source has:
- **1,621** inline `style={{…}}` blocks.
- **1,438** hard-coded hex colours (**144 unique**), e.g. `#39a89b`, `#1a2b38`, `#e8735a`, `#8fa3b1`, `#5f7585`.

The real palette therefore lives in component code, not in tokens. Theme changes, dark mode and contrast fixes would mean editing hundreds of files.

### 2.2 Undefined Tailwind classes (`FUN-13`)
`tailwind.config.ts` defines `sage`, `coral`, `sky`, `lavender` and `honey` with only `DEFAULT`/`light`/`dark` keys, and **no `cream` at all**. Yet components use numeric shades: `text-sage-800`, `text-sage-500`, `bg-sage-500`, `from-sage-500 to-sage-600`, `from-coral-500 to-coral-600`, `from-sage-50 to-cream-100`, `text-coral-500`, and others (≈50 occurrences, mainly `pages/Auth.tsx`, `pages/PinVerify.tsx`, `Profile-Page/PinSetup.tsx`).

Tailwind generates **no CSS** for these. Likely effects:
- the Auth/PIN backgrounds and title colours fall back to defaults;
- the gradient submit buttons lose their gradient and show the shadcn `bg-primary` base, or nothing if the gradient wins the cascade.

`[verify visually]`

### 2.3 Components
- shadcn/ui (Radix) primitives: 49 present, **15 used** (button, input, input-otp, dialog, sheet, tabs, progress, slider, switch, label, textarea, toast/toaster, sonner, tooltip, badge-like custom pills).
- Many feature screens use custom-built cards, sheets and buttons styled inline rather than the primitives. This produces visual variations in padding, radius and shadow per screen `[verify visually]`.
- Icons: lucide-react, consistent stroke style, often `strokeWidth={1.75}`.
- Dark mode: `darkMode: ["class"]` is configured, but there is no theme toggle and no ThemeProvider (only sonner reads `next-themes`). There are only **5** `dark:` classes outside `ui/`. **Dark mode is effectively unsupported**, and the inline hex colours would break it.

### 2.4 Motion
Framer Motion appears in 105 files: page fade/slide-ins, `whileTap` scale on buttons, infinite floating background blobs (`Auth.tsx:74-83`, `PinVerify.tsx`), breathing circles, and a `layoutId` nav indicator. There is **no `prefers-reduced-motion` handling** (no `useReducedMotion` or `motion-reduce:` usage was found). Constant motion can be uncomfortable for anxious users and those with vestibular disorders.

---

## 3. Screen-level observations `[source]`

| Screen | Strengths | Issues |
|---|---|---|
| Auth (`pages/Auth.tsx`) | Clear role selector (User vs Counselor) with colour coding; counselor banner explains that registration is disabled; show/hide password | No "forgot password"; artificial 500 ms delay; undefined Tailwind classes; an animated spinner icon (Sparkles) is used as the loading indicator with no text; error feedback only via toast |
| Permission modal | Explains each permission | Appears **before login or context** and asks for camera and microphone immediately. Better to ask just in time (first call or photo). |
| Onboarding | Short (3 slides plus name); includes a medical disclaimer (`:347`) | Slide 2 makes a false data-location claim |
| PIN setup / verify | Familiar 6-box OTP input; logout escape | Error message logic uses stale `attempts` (shows "Too many attempts" on the 3rd failure, logs out on the 5th); no biometric option |
| Home | Warm greeting; one clear primary action (mood check-in); panic button always visible as a floating red circle | Very dense: hero, streak, mood, affirmation, suggestion, prediction, 11 quick actions, games, sounds. **High cognitive load** for a distressed user. The streak chip never appears (`FUN-01`). |
| Mood selector | 7 emotions with emoji and colour; optional note and triggers | "Numb" and "Exhausted" are good inclusions; no intensity scale |
| Panic support | Calm full-screen gradient; staged flow (breathe 4-hold-6 → 5-4-3-2-1 grounding → affirmations); progress dots; sound toggle | **No crisis numbers or "talk to a counselor" exit** (`SAF-07`). A red panic button may itself feel alarming; consider a softer colour with clear labelling. |
| Insights | Period tabs, summary cards, chart | Prediction with fake "confidence" % may mislead (`SAF-06`); smartwatch panels show web-only messages in a browser |
| Mindfulness | 9 well-scripted exercises with timers | No audio guidance (text only, apart from ambient sounds); completion not tracked |
| MindBuddy | Engaging pet; chat with an expressive buddy; crisis alert with large `tel:` buttons for Befrienders, Talian Kasih and 999; emotion dashboard | Pet care mechanics can create guilt or "obligation" loops (pet gets sad or sick when neglected, via decay logic) — a known risk for vulnerable users. The chat calls the bot a "counselor" in the system prompt only (not visible), but users may still over-trust it. |
| Self-assessment | Clear one-question-per-screen flow; colour-coded result; disclaimer at the bottom | "(reverse)" wording shown to users; no actionable buttons on severe results (call / book); disclaimer placed at the bottom of the list, easily missed |
| Counselor support | Multi-view flow (setup → browse → chat/sessions); anonymity toggle; booking modal with date, slot, type, reminders, notes | "Anonymous" implies stronger privacy than is delivered; the reminder toggles do nothing; counselor status always "away" until a presence event; rating missing |
| Community / Events / Mentorship / Volunteering / Programs / Resources | Attractive cards | **Feedback is misleading**: "Request sent to X!", "Signed up!", "You're going! 🎉" with no real effect; "Opening: …" toasts without opening anything |
| Profile | Grouped settings; crisis support entry; help | "Delete data" shows a "demo, disabled" toast; export gives only settings |
| Counselor app | Clean tabbed dashboard; inbox with attachments and calls | Notes is a placeholder reachable only from Home; the "Video sessions are not connected yet" toast contradicts the working video call in the inbox |

---

## 4. Navigation and information architecture

- **User bottom nav has 6 items** (Home, Insights, Mindful, MindBuddy, Counselor, Profile) with 10px labels in a `w-16` slot. That exceeds the common 3–5 item guideline and the labels are small `[verify visually]`.
- Quick actions add **11 more entry points**, five of which are mock community features. Consider grouping them under "Explore".
- Sub-screens (profile settings, counselor tabs, sheets) are **state-driven rather than routes**: no deep links, the browser back button does not close them, and Android hardware back exits the app (`AND-03`).
- Route naming is inconsistent (`/MindBuddy`, `/Counselor` capitalised; others lowercase).
- Counselor nav is clean (6 tabs), but Notes is orphaned.

---

## 5. Accessibility `[source]`

| Check | Finding |
|---|---|
| Zoom | `index.html` viewport sets `maximum-scale=1.0, user-scalable=no`, which **blocks pinch-zoom** (WCAG 1.4.4 concern) |
| Text size | **188** uses of `text-[9px]`, `text-[10px]` or `text-[11px]`; nav labels are 10px; many secondary texts are 11px. Too small for comfortable reading. |
| Contrast | Secondary text colours such as `#8fa3b1` and `#9ca3af` on white or cream are likely **below 4.5:1** (estimated about 2.6–2.9:1) `[verify with tool]`. `--muted-foreground` (≈50% lightness) is borderline. |
| Labels | 75 `aria-label`s exist (good for icon buttons in many places), but many inline-styled `motion.button` icons and emoji-only controls appear without labels `[verify]` |
| Semantics | Many clickable `div`s and `motion.div`s; headings mostly correct |
| Focus | Custom buttons rarely define focus styles; shadcn primitives do |
| Motion | No reduced-motion support |
| Touch targets | Most primary buttons are ≥ 44px (`h-12`/`h-14`). Some icon buttons and 10px chips are smaller `[verify]`. |
| Screen-reader announcements | Toasts (sonner) are announced. Chat messages have no `aria-live` region `[verify]`. |
| Language | `lang="en"` only. The Malay/Manglish audience has no BM localisation. Crisis content is English only. |

---

## 6. Emotional comfort and cognitive load

**Positives**
- Gentle copy ("Your feelings are valid 🌿"), validation-first MindBuddy prompts, calming visuals, a clear crisis directory and a panic flow.

**Concerns**
1. **Information overload on Home**, exactly where a struggling user lands.
2. **Gamification pressure:** streaks ("Don't break your N-day streak!"), coins, a pet that decays. These can produce guilt or shame in depressed users. Consider making them optional or gentle.
3. **Misleading success feedback** (community requests, data export, cancellation that reverts) erodes trust. That trust matters for help-seeking.
4. **Overstated privacy** (onboarding claim, "Anonymous" label) creates false safety (see `05`).
5. **No language options** for the Malaysian audience.
6. **Error messages** are sometimes raw server text, e.g. `'Request failed'` or Azure error bodies routed into logs. Most user-visible errors are friendly.

---

## 7. Loading, empty and error states

| State | Coverage |
|---|---|
| Loading | Spinners on Auth/PIN/booking buttons; chats show nothing until loaded (no skeleton) |
| Empty | Present for notes, clients, sessions, chats, journal |
| Error | Toasts; failed chat messages flagged `failed:true` (the visual treatment needs checking) `[verify]`; no offline banner; no error boundary, so a render error blanks the app |

---

## 8. Recommendations (UI/UX, ordered by value)

1. Fix undefined Tailwind classes (add `sage-50…900`, `coral-…`, `cream-…` scales, or replace the classes). Then do a visual QA pass on Auth and PIN.
2. Remove `user-scalable=no`. Raise the minimum text size to 12–13px. Run a contrast audit and darken secondary greys.
3. Add `prefers-reduced-motion` support and stop infinite background animations.
4. Simplify Home: one primary action, a crisis/panic entry, and a "Today" card. Move games, sounds and community into an "Explore" area. Reduce the bottom nav to 5 tabs.
5. Add crisis numbers and a "Talk to a counselor" button to the panic flow and to severe assessment results.
6. Replace misleading success toasts on mock features with "Coming soon" or real integrations.
7. Move tokens out of inline styles into Tailwind theme and CSS variables. This is a prerequisite for dark mode and consistency.
8. Turn state-based sub-screens into routes, or handle Android back explicitly.
9. Add a BM (Bahasa Melayu) localisation, at least for crisis and safety content.
10. Make the gamification gentler: optional streak reminders, no punishing pet decay.
