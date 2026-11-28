import { describe, expect, it } from 'vitest';
import { getAssessment, scoreAssessment } from './assessmentScoring';

describe('assessment scoring', () => {
  it('PHQ-9 uses standard cut-offs', () => {
    const phq9 = getAssessment('phq9');
    expect(scoreAssessment(phq9, [0, 0, 0, 0, 0, 0, 0, 0, 0]).interpretation.level).toBe('Minimal');
    expect(scoreAssessment(phq9, [1, 1, 1, 1, 1, 0, 0, 0, 0]).interpretation.level).toBe('Mild');
    expect(scoreAssessment(phq9, [2, 2, 2, 2, 2, 0, 0, 0, 0]).interpretation.level).toBe('Moderate');
    expect(scoreAssessment(phq9, [3, 3, 3, 3, 3, 0, 0, 0, 0]).interpretation.level).toBe('Moderately Severe');
    expect(scoreAssessment(phq9, [3, 3, 3, 3, 3, 3, 2, 0, 0]).interpretation.level).toBe('Severe');
  });

  it('flags PHQ-9 item 9 for safety guidance even when the total is low', () => {
    const phq9 = getAssessment('phq9');
    const result = scoreAssessment(phq9, [0, 0, 0, 0, 0, 0, 0, 0, 1]);
    expect(result.score).toBe(1);
    expect(result.interpretation.level).toBe('Minimal');
    expect(result.needsSafetyCheck).toBe(true);
    expect(scoreAssessment(phq9, [3, 3, 0, 0, 0, 0, 0, 0, 0]).needsSafetyCheck).toBe(false);
  });

  it('GAD-7 uses standard cut-offs and never needs the PHQ-9 item check', () => {
    const gad7 = getAssessment('gad7');
    expect(scoreAssessment(gad7, [0, 0, 0, 0, 0, 0, 4]).interpretation.level).toBe('Minimal');
    expect(scoreAssessment(gad7, [3, 3, 3, 3, 3, 0, 0]).interpretation.level).toBe('Severe');
    expect(scoreAssessment(gad7, [3, 3, 3, 3, 3, 3, 3]).needsSafetyCheck).toBe(false);
  });

  it('PSS-4 reverse-scores items 2 and 3', () => {
    const pss4 = getAssessment('stress');
    // Felt in control, confident and things going well: lowest stress.
    expect(scoreAssessment(pss4, [0, 4, 4, 0]).score).toBe(0);
    // Out of control, not confident, things not going well, piling up: highest stress.
    expect(scoreAssessment(pss4, [4, 0, 0, 4]).score).toBe(16);
    expect(scoreAssessment(pss4, [2, 2, 2, 2]).score).toBe(8);
  });

  it('does not show "(reverse)" hints to users', () => {
    expect(getAssessment('stress').questions.join(' ')).not.toMatch(/reverse/i);
  });
});
