/**
 * Deterministic crisis phrases, checked on the raw message before any other processing so
 * crisis lines are always shown immediately. Word-boundary matching avoids false positives such
 * as "pretend it" for "end it". Includes common Malay phrasing.
 *
 * Humour markers ("lol", "haha") deliberately do NOT cancel a match: it is safer to show crisis
 * lines to someone joking than to miss someone who means it.
 */
const CRISIS_PHRASES = [
  'kill myself',
  'want to die',
  'wanna die',
  'wish i was dead',
  'wish i were dead',
  'end it all',
  'end my life',
  'ending my life',
  'thinking of ending',
  'not here anymore',
  'nobody would miss',
  'better off without me',
  'better off dead',
  'suicide',
  'suicidal',
  'want to hurt myself',
  'hurt myself',
  'been cutting',
  'cut myself',
  'want to feel pain',
  'no point in living',
  'just want it all to stop',
  'sorted out my things',
  'burden to everyone',
  // Malay
  'bunuh diri',
  'nak mati',
  'tak nak hidup',
  'tak mahu hidup',
  'cederakan diri',
];

const CRISIS_PATTERNS = CRISIS_PHRASES.map((phrase) => new RegExp(`\\b${phrase.replace(/ /g, '\\s+')}\\b`, 'i'));

export const detectCrisisTriggers = (text: string): boolean => CRISIS_PATTERNS.some((re) => re.test(text));
