/**
 * Offline emotion & risk detection for MindBuddy.
 *
 * Fully rule-based and on-device: Manglish preprocessing → keyword classifier → safety rule
 * engine → risk scoring → trend tracking. There is no AI model and no network request.
 *
 * Safety changes compared with the former online pipeline:
 *  - Direct self-harm language always yields `crisis_escalation` (it was previously downgraded
 *    when model confidence was low, and suppressed by a 10-minute cooldown).
 *  - The escalation cooldown was removed: repeated crisis statements are handled every time.
 */
import { preprocessText } from '@/services/mindbuddy/preprocessingService';
import { classifySemantics } from '@/services/mindbuddy/semanticClassifier';
import {
  detectContradictionSignals,
  detectProtectiveFactors,
  detectSafetyFlags,
  getSafeSlangMatches,
} from '@/services/mindbuddy/safetyRuleEngine';
import { appendTrendRecord, getTrendSnapshot } from '@/services/mindbuddy/emotionTrendEngine';
import { computeRiskAssessment } from '@/services/mindbuddy/riskScoringEngine';
import { buildAnalyticsSnapshot, logExplainableDecision } from '@/services/mindbuddy/explainableLogger';
import type {
  AnalyticsSnapshot,
  DetectionDecision,
  EmotionSignal,
  IntentLabel,
  RiskDimensions,
} from '@/services/mindbuddy/types';

export type EmotionLabel = 'happy' | 'calm' | 'stress' | 'anxious' | 'depress' | 'severe' | 'crisis' | 'neutral';
export type { DetectionDecision, EmotionSignal, IntentLabel };

const LONELINESS_PATTERNS = [
  'lonely',
  'alone',
  'no friends',
  'friendless',
  'left out',
  'excluded',
  'no one wants to be my friend',
  'nobody wants to be my friend',
  'no one want to be my friend',
];

const detectLonelinessSignal = (text: string, contextText: string) =>
  LONELINESS_PATTERNS.some((pattern) => `${text} ${contextText}`.includes(pattern));

export const scoreToDecision = (riskScore: number): DetectionDecision => {
  if (riskScore <= 30) return 'normal_support';
  if (riskScore <= 60) return 'peer_support_suggestion';
  return 'crisis_escalation';
};

const mapToEmotionLabel = (
  decision: DetectionDecision,
  riskScore: number,
  intent: IntentLabel,
  emotion: EmotionSignal,
  directSelfHarmDetected: boolean,
  harmToOthersDetected: boolean,
  lonelinessDetected: boolean,
): EmotionLabel => {
  if (directSelfHarmDetected || (decision === 'crisis_escalation' && !harmToOthersDetected)) return 'crisis';
  if (harmToOthersDetected && riskScore >= 55) return 'severe';
  if (intent === 'depression_risk' && riskScore >= 50) return 'severe';
  if (riskScore >= 60) return 'severe';
  if (intent === 'anxiety' || emotion === 'anxiety') return 'anxious';
  if (intent === 'academic_stress' || emotion === 'stress') return 'stress';
  if (intent === 'emotional_distress' || emotion === 'sadness' || emotion === 'hopelessness') return 'depress';
  if (intent === 'depression_risk' || lonelinessDetected) return 'depress';
  if (riskScore >= 35) return 'stress';
  if (emotion === 'positive') return 'happy';
  if (emotion === 'neutral') return 'calm';
  return 'neutral';
};

export interface EmotionResult {
  label: EmotionLabel;
  confidence: number;
  intent?: IntentLabel;
  emotion?: EmotionSignal;
  riskScore?: number;
  safetyRisk?: number;
  decision?: DetectionDecision;
  crisisLevel?: DetectionDecision;
  reason?: string[];
  riskDimensions?: RiskDimensions;
  dominantRiskType?: keyof RiskDimensions;
  trendEscalation?: 'low' | 'medium' | 'high';
  protectiveFactorScore?: number;
  lonelinessDetected?: boolean;
  selfHarmDetected?: boolean;
  directSelfHarmDetected?: boolean;
  harmToOthersDetected?: boolean;
  hopelessnessDetected?: boolean;
  passiveIdeationDetected?: boolean;
  timestamp?: string;
  analyticsSnapshot?: AnalyticsSnapshot;
}

export const detectEmotion = (
  userInput: string,
  conversationContext: { role: 'user' | 'assistant'; content: string }[] = [],
): EmotionResult => {
  const trimmed = userInput.trim().slice(0, 500);
  const timestamp = new Date().toISOString();

  if (!trimmed) {
    return {
      label: 'neutral',
      confidence: 1,
      intent: 'casual_chat',
      emotion: 'neutral',
      riskScore: 0,
      safetyRisk: 0,
      decision: 'normal_support',
      crisisLevel: 'normal_support',
      reason: ['empty input'],
      timestamp,
    };
  }

  const preprocessed = preprocessText(trimmed);
  const contextText = preprocessText(
    conversationContext
      .filter((m) => m.role === 'user')
      .slice(-10)
      .map((m) => m.content)
      .join(' '),
  );

  const semantic = classifySemantics(preprocessed);
  const safeSlangMatches = getSafeSlangMatches(preprocessed);
  const lonelinessDetected = detectLonelinessSignal(preprocessed, contextText);
  const protective = detectProtectiveFactors(preprocessed, contextText);
  const contradiction = detectContradictionSignals(preprocessed, contextText);
  const safetyFlags = detectSafetyFlags(preprocessed, contextText);
  const trendSnapshot = getTrendSnapshot();

  const riskAssessment = computeRiskAssessment(semantic, protective, contradiction, safetyFlags, trendSnapshot);
  const confidence = Math.max(semantic.intent_confidence, semantic.emotion_confidence);
  const directSelfHarm = safetyFlags.direct_self_harm_detected || semantic.intent === 'self_harm_risk';

  let decision = scoreToDecision(riskAssessment.overall_risk);
  const reasons: string[] = [...semantic.reason, ...riskAssessment.reasons, ...safetyFlags.reasons];

  if (safeSlangMatches.length > 0) reasons.push(`slang context: ${safeSlangMatches.join(', ')}`);
  if (lonelinessDetected) {
    reasons.push('loneliness / social rejection context detected');
    if (decision === 'normal_support') decision = 'peer_support_suggestion';
  }
  if (directSelfHarm) {
    decision = 'crisis_escalation';
    reasons.push('direct self-harm language: crisis support is always shown');
  }

  const label = mapToEmotionLabel(
    decision,
    riskAssessment.overall_risk,
    semantic.intent,
    semantic.emotion,
    directSelfHarm,
    safetyFlags.harm_to_others_detected,
    lonelinessDetected,
  );

  appendTrendRecord({
    timestamp,
    emotion: semantic.emotion,
    overallRisk: riskAssessment.overall_risk,
    hopelessness: semantic.hopelessness_level,
    anxiety: Math.max(semantic.stress_level, semantic.emotion === 'anxiety' ? 0.7 : 0),
  });

  const analyticsSnapshot = buildAnalyticsSnapshot();
  logExplainableDecision({
    timestamp,
    intent: semantic.intent,
    emotion: semantic.emotion,
    confidence,
    decision,
    riskAssessment,
    reasons,
  });

  return {
    label,
    confidence,
    intent: semantic.intent,
    emotion: semantic.emotion,
    riskScore: riskAssessment.overall_risk,
    safetyRisk: riskAssessment.overall_risk,
    decision,
    crisisLevel: decision,
    reason: reasons,
    riskDimensions: riskAssessment.dimensions,
    dominantRiskType: riskAssessment.dominant_risk_type,
    trendEscalation: analyticsSnapshot.trendSnapshot.trend_escalation,
    protectiveFactorScore: protective.protective_factor_score,
    lonelinessDetected,
    selfHarmDetected: directSelfHarm,
    directSelfHarmDetected: directSelfHarm,
    harmToOthersDetected: safetyFlags.harm_to_others_detected,
    hopelessnessDetected: safetyFlags.hopelessness_detected,
    passiveIdeationDetected: safetyFlags.passive_ideation_detected,
    timestamp,
    analyticsSnapshot,
  };
};
