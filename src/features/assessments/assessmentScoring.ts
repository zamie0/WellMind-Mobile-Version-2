/**
 * Self-assessment definitions and scoring (pure functions, unit-tested).
 *
 * PHQ-9 (Kroenke, Spitzer & Williams, 2001) and GAD-7 (Spitzer et al., 2006) items are shown in
 * shortened wording with their standard 0–3 scale and published severity cut-offs.
 * PSS-4 (Cohen, Kamarck & Mermelstein, 1983) has no official clinical cut-offs; the bands below
 * are descriptive only. These are screening tools, not a diagnosis.
 */

export type Tone = 'positive' | 'mild' | 'moderate' | 'severe';

export interface Interpretation {
  level: string;
  tone: Tone;
  advice: string;
}

export interface Assessment {
  id: 'phq9' | 'gad7' | 'stress';
  title: string;
  description: string;
  questions: string[];
  scale: { label: string; value: number }[];
  /** Zero-based indexes of reverse-scored items. */
  reverseItems?: number[];
  interpret: (score: number) => Interpretation;
}

export interface AssessmentResult {
  score: number;
  interpretation: Interpretation;
  /** True when the answers call for immediate safety guidance (e.g. PHQ-9 item 9 > 0). */
  needsSafetyCheck: boolean;
}

const STD_SCALE = [
  { label: 'Not at all', value: 0 },
  { label: 'Several days', value: 1 },
  { label: 'More than half the days', value: 2 },
  { label: 'Nearly every day', value: 3 },
];

export const PHQ9_SELF_HARM_ITEM = 8;

export const ASSESSMENTS: Assessment[] = [
  {
    id: 'phq9',
    title: 'Depression Check (PHQ-9)',
    description: '9 questions • ~2 min • Screens for depression symptoms over the last 2 weeks.',
    questions: [
      'Little interest or pleasure in doing things',
      'Feeling down, depressed, or hopeless',
      'Trouble falling/staying asleep, or sleeping too much',
      'Feeling tired or having little energy',
      'Poor appetite or overeating',
      'Feeling bad about yourself, or that you are a failure',
      'Trouble concentrating on things',
      'Moving/speaking slowly, or being fidgety/restless',
      'Thoughts that you would be better off dead or hurting yourself',
    ],
    scale: STD_SCALE,
    interpret: (s) => {
      if (s <= 4) return { level: 'Minimal', tone: 'positive', advice: 'You seem to be doing well. Keep up your healthy routines.' };
      if (s <= 9) return { level: 'Mild', tone: 'mild', advice: 'A few signs of mild low mood. Try journaling and gentle activity.' };
      if (s <= 14) return { level: 'Moderate', tone: 'moderate', advice: 'Consider talking with a counselor or someone you trust.' };
      if (s <= 19) return { level: 'Moderately Severe', tone: 'severe', advice: 'We recommend reaching out to a counselor or doctor soon.' };
      return { level: 'Severe', tone: 'severe', advice: 'Please contact a mental health professional or a crisis line today.' };
    },
  },
  {
    id: 'gad7',
    title: 'Anxiety Check (GAD-7)',
    description: '7 questions • ~1 min • Screens for anxiety symptoms over the last 2 weeks.',
    questions: [
      'Feeling nervous, anxious, or on edge',
      'Not being able to stop or control worrying',
      'Worrying too much about different things',
      'Trouble relaxing',
      'Being so restless it is hard to sit still',
      'Becoming easily annoyed or irritable',
      'Feeling afraid as if something awful might happen',
    ],
    scale: STD_SCALE,
    interpret: (s) => {
      if (s <= 4) return { level: 'Minimal', tone: 'positive', advice: 'Anxiety appears low. Keep practicing mindfulness.' };
      if (s <= 9) return { level: 'Mild', tone: 'mild', advice: 'Mild anxiety. Try breathing exercises and grounding.' };
      if (s <= 14) return { level: 'Moderate', tone: 'moderate', advice: 'Consider relaxation routines and a check-in with someone you trust or a counselor.' };
      return { level: 'Severe', tone: 'severe', advice: 'High anxiety. Please reach out to a counselor or doctor for support.' };
    },
  },
  {
    id: 'stress',
    title: 'Stress Check (PSS-4)',
    description: '4 questions • ~1 min • Quick measure of how stressed you felt in the last month.',
    questions: [
      'How often have you felt unable to control the important things in your life?',
      'How often have you felt confident about your ability to handle your personal problems?',
      'How often have you felt that things were going your way?',
      'How often have you felt difficulties were piling up so high that you could not overcome them?',
    ],
    scale: [
      { label: 'Never', value: 0 },
      { label: 'Almost never', value: 1 },
      { label: 'Sometimes', value: 2 },
      { label: 'Fairly often', value: 3 },
      { label: 'Very often', value: 4 },
    ],
    // Items 2 and 3 are positively worded and must be reverse-scored (4 − answer).
    reverseItems: [1, 2],
    interpret: (s) => {
      if (s <= 5) return { level: 'Lower stress', tone: 'positive', advice: 'Your perceived stress seems manageable. Keep your balanced habits.' };
      if (s <= 9) return { level: 'Moderate stress', tone: 'mild', advice: 'Some stress. Short breaks, breathing exercises and sleep can help.' };
      return { level: 'Higher stress', tone: 'severe', advice: 'Stress seems high. Consider rest, support from people you trust, or a counselor.' };
    },
  },
];

export const getAssessment = (id: Assessment['id']) => ASSESSMENTS.find((a) => a.id === id)!;

export const scoreAssessment = (assessment: Assessment, answers: number[]): AssessmentResult => {
  const maxValue = Math.max(...assessment.scale.map((s) => s.value));
  const reverse = new Set(assessment.reverseItems ?? []);
  const score = answers.reduce((sum, value, index) => sum + (reverse.has(index) ? maxValue - value : value), 0);
  const interpretation = assessment.interpret(score);
  const selfHarmAnswer = assessment.id === 'phq9' ? answers[PHQ9_SELF_HARM_ITEM] ?? 0 : 0;
  return {
    score,
    interpretation,
    needsSafetyCheck: selfHarmAnswer > 0 || (assessment.id === 'phq9' && score >= 20),
  };
};
