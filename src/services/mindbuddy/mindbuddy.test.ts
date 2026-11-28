import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { detectCrisisTriggers } from './crisisTriggers';
import { detectEmotion } from './emotionDetection';
import { getOfflineReply, chooseReplyTopic } from './offlineResponder';
import { setActiveProfileId } from '@/services/storage/profileStorage';

describe('MindBuddy crisis triggers', () => {
  it.each([
    'I want to die',
    'i wanna die lol',
    'sometimes I think about suicide',
    'I just want to end my life',
    'everyone would be better off without me',
    'aku rasa nak bunuh diri',
    'saya tak nak hidup lagi',
  ])('detects "%s"', (text) => {
    expect(detectCrisisTriggers(text)).toBe(true);
  });

  it.each(['let us pretend it is fine', 'I blend it with milk', 'this exam is hard', 'I am happy today'])(
    'does not trigger on "%s"',
    (text) => {
      expect(detectCrisisTriggers(text)).toBe(false);
    },
  );
});

describe('offline emotion detection and replies', () => {
  beforeEach(() => setActiveProfileId('mindbuddy-test'));
  afterEach(() => setActiveProfileId(null));

  it('runs fully offline', () => {
    detectEmotion('I feel anxious about my exam');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('always escalates direct self-harm language, even when repeated', () => {
    const first = detectEmotion('I want to kill myself');
    const second = detectEmotion('I want to kill myself');
    expect(first.label).toBe('crisis');
    expect(first.decision).toBe('crisis_escalation');
    // The removed 10-minute cooldown used to downgrade this second message.
    expect(second.decision).toBe('crisis_escalation');
  });

  it('labels common emotions', () => {
    expect(detectEmotion('I feel so anxious and worried').label).toBe('anxious');
    expect(detectEmotion('I am so happy and grateful today').label).toBe('happy');
  });

  it('crisis replies always include Malaysian crisis lines', () => {
    const detection = detectEmotion('I want to kill myself');
    const { topic, reply } = getOfflineReply('I want to kill myself', detection);
    expect(topic).toBe('crisis');
    expect(reply).toContain('03-7627 2929');
    expect(reply).toContain('15999');
    expect(reply).toContain('999');
  });

  it('chooses topic-appropriate replies and avoids repeating itself', () => {
    const detection = detectEmotion('my exam and assignment are stressing me out');
    expect(chooseReplyTopic('my exam and assignment are stressing me out', detection)).toBe('academic_stress');
    const first = getOfflineReply('hello', null, undefined, () => 0).reply;
    const second = getOfflineReply('hello', null, first, () => 0).reply;
    expect(second).not.toBe(first);
  });

  it('never claims to be AI or a counselor', () => {
    const topics = ['hello', 'thanks', 'I feel sad', 'I am happy', 'anxious', 'random words'];
    for (const t of topics) {
      const { reply } = getOfflineReply(t, detectEmotion(t));
      expect(reply.toLowerCase()).not.toMatch(/\bas an ai\b|i am a counselor|i'm a counselor|therapist/);
    }
  });
});
