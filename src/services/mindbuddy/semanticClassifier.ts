import type { SemanticDetectionResult, IntentLabel, EmotionSignal } from '@/services/mindbuddy/types';

const ANXIETY_KEYWORDS = ['anxious', 'anxiety', 'panic', 'nervous', 'worried', 'worry', 'overthinking', 'heart racing', 'risau', 'berdebar'];
const STRESS_KEYWORDS = ['stressed', 'stress', 'overwhelmed', 'tension', 'pressure', 'burnt out', 'burnout', 'penat', 'tension gila', 'too much'];
const ACADEMIC_KEYWORDS = ['exam', 'assignment', 'study', 'fail', 'failed', 'grade', 'results', 'class', 'lecture', 'test', 'quiz', 'fyp', 'thesis', 'cgpa', 'pointer'];
const DEPRESSED_KEYWORDS = ['depressed', 'depression', 'hopeless', 'empty', 'numb', 'worthless', 'no point', 'no reason', 'sedih', 'lonely', 'alone', 'isolated', 'no friends', 'friendless', 'left out', 'excluded', 'rejected', 'unwanted', 'no one wants to be my friend', 'no one wants to be my friends', 'no one wanna be my friends', 'nobody wants to be my friend', 'nobody wants to be my friends'];
const HAPPY_KEYWORDS = ['happy', 'excited', 'great', 'good', 'amazing', 'wonderful', 'fantastic', 'love it', 'so good', 'blessed', 'thankful', 'grateful'];
const DISTRESS_KEYWORDS = ['crying', 'cried', 'broke down', 'cant stop crying', 'sobbing', 'hurt', 'pain', 'heartbroken', 'heartbreak', 'upset', 'devastated'];

const SELF_HARM_PHRASES = [
    'want to kill myself',
    'wanna kill myself',
    'want to hurt myself',
    'wanna hurt myself',
    'want to hit myself',
    'wanna hit myself',
    'want to cut myself',
    'wanna cut myself',
    'want to die',
    'wanna die',
    'kill myself',
    'hurt myself',
    'hit myself',
    'cut myself',
    'suicide',
    'end my life',
    // Malay (raw and after preprocessing: nak→"want to", tak→"not")
    'bunuh diri',
    'nak mati',
    'want to mati',
    'tak nak hidup',
    'not want to hidup',
    'cederakan diri',
];

export const localKeywordClassifier = (text: string): SemanticDetectionResult => {
    const t = text.toLowerCase();

    if (SELF_HARM_PHRASES.some((phrase) => t.includes(phrase))) {
        return {
            intent: 'self_harm_risk',
            intent_confidence: 0.92,
            emotion: 'hopelessness',
            emotion_confidence: 0.88,
            self_harm_intent: 0.95,
            hopelessness_level: 0.7,
            stress_level: 0.5,
            context_escalation: 0,
            reason: ['local: direct self-harm phrase detected'],
        };
    }

    const has = (list: string[]) => list.some((kw) => t.includes(kw));
    const score = (list: string[]) => list.filter((kw) => t.includes(kw)).length;

    const anxietyScore = score(ANXIETY_KEYWORDS);
    const stressScore = score(STRESS_KEYWORDS);
    const academicScore = score(ACADEMIC_KEYWORDS);
    const depressScore = score(DEPRESSED_KEYWORDS);
    const happyScore = score(HAPPY_KEYWORDS);
    const distressScore = score(DISTRESS_KEYWORDS);
 
    const isAcademic = academicScore > 0;
    const isAnxious = anxietyScore > 0;
    const isStressed = stressScore > 0 || (isAcademic && (has(['stressed', 'overwhelmed', 'cant cope', 'cannot cope'])));
    const isDepressed = depressScore > 0 || distressScore >= 2;
    const isHappy = happyScore > 0 && !isAnxious && !isDepressed && !isStressed;

    let intent: IntentLabel = 'casual_chat';
    let emotion: EmotionSignal = 'neutral';
    let intent_confidence = 0.55;
    let emotion_confidence = 0.55;
    let stress_level = 0;
    let hopelessness_level = 0;
    const reason: string[] = [];

    if (isDepressed) {
        intent = 'depression_risk';
        emotion = depressScore > 0 ? 'hopelessness' : 'sadness';
        intent_confidence = Math.min(0.9, 0.6 + depressScore * 0.1 + distressScore * 0.05);
        emotion_confidence = intent_confidence;
        hopelessness_level = Math.min(1, depressScore * 0.25 + distressScore * 0.15);
        stress_level = 0.3;
        reason.push('local: depression/distress keywords detected');
    } else if (isAnxious) {
        intent = 'anxiety';
        emotion = 'anxiety';
        intent_confidence = Math.min(0.9, 0.65 + anxietyScore * 0.1);
        emotion_confidence = intent_confidence;
        stress_level = 0.5 + anxietyScore * 0.1;
        reason.push('local: anxiety keywords detected');
    } else if (isAcademic && (isStressed || has(['fail', 'failed']))) {
        intent = 'academic_stress';
        emotion = 'stress';
        intent_confidence = Math.min(0.9, 0.65 + academicScore * 0.08 + stressScore * 0.08);
        emotion_confidence = intent_confidence;
        stress_level = Math.min(1, 0.5 + stressScore * 0.15);
        reason.push('local: academic stress keywords detected');
    } else if (isStressed) {
        intent = 'emotional_distress';
        emotion = 'stress';
        intent_confidence = Math.min(0.85, 0.6 + stressScore * 0.1);
        emotion_confidence = intent_confidence;
        stress_level = Math.min(1, 0.4 + stressScore * 0.15);
        reason.push('local: stress keywords detected');
    } else if (isHappy) {
        intent = 'casual_chat';
        emotion = 'positive';
        intent_confidence = Math.min(0.9, 0.6 + happyScore * 0.1);
        emotion_confidence = intent_confidence;
        reason.push('local: positive/happy keywords detected');
    } else {
        reason.push('local: no strong signal, defaulting to casual');
    }

    return {
        intent,
        intent_confidence,
        emotion,
        emotion_confidence,
        self_harm_intent: 0,
        hopelessness_level,
        stress_level,
        context_escalation: 0,
        reason,
    };
};

/**
 * Offline semantic classification. The online version sent text to Azure OpenAI; the offline
 * edition only uses the local keyword classifier above (no network, no AI).
 */
export const classifySemantics = (preprocessedUserInput: string): SemanticDetectionResult =>
    localKeywordClassifier(preprocessedUserInput);
