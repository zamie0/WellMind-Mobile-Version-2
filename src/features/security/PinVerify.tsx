import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { useProfileStore, type LocalProfile, type UnlockResult } from '@/stores/profileStore';

interface PinVerifyProps {
  profile: LocalProfile;
  onBack?: () => void;
}

const formatWait = (ms: number) => {
  const seconds = Math.ceil(ms / 1000);
  return seconds >= 60 ? `${Math.ceil(seconds / 60)} min` : `${seconds}s`;
};

const PinVerify = ({ profile, onBack }: PinVerifyProps) => {
  const unlock = useProfileStore((s) => s.unlock);
  const deleteProfile = useProfileStore((s) => s.deleteProfile);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [isVerifying, setIsVerifying] = useState(false);
  const [lockedFor, setLockedFor] = useState(() =>
    profile.lockedUntil ? Math.max(0, profile.lockedUntil - Date.now()) : 0,
  );
  const [forgotStep, setForgotStep] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    if (lockedFor <= 0) return;
    const timer = window.setInterval(() => {
      setLockedFor((prev) => Math.max(0, prev - 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockedFor]);

  const handlePinChange = async (value: string) => {
    if (isVerifying || lockedFor > 0) return;
    setError('');
    setPin(value);
    if (value.length !== 6) return;

    setIsVerifying(true);
    const result = await unlock(profile.id, value);
    setIsVerifying(false);
    if (result.ok === true) return;
    const failure = result as Extract<UnlockResult, { ok: false }>;

    setPin('');
    setShakeKey((k) => k + 1);
    if (failure.reason === 'locked') {
      setLockedFor(failure.retryAfterMs ?? 30_000);
      setError('Too many incorrect attempts.');
    } else {
      setError('Incorrect PIN. Try again.');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-sage-50 to-cream-100 flex flex-col items-center justify-center p-6">
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <motion.div
          className="absolute top-20 left-10 w-32 h-32 bg-sage-200/30 rounded-full blur-3xl"
          animate={{ y: [0, 20, 0] }}
          transition={{ duration: 8, repeat: Infinity }}
        />
        <motion.div
          className="absolute bottom-32 right-10 w-40 h-40 bg-coral-200/20 rounded-full blur-3xl"
          animate={{ y: [0, -20, 0] }}
          transition={{ duration: 10, repeat: Infinity }}
        />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md text-center relative z-10"
      >
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="absolute -top-2 left-0 flex items-center gap-1 text-sm text-sage-600"
            aria-label="Back to profiles"
          >
            <ArrowLeft className="w-4 h-4" /> Profiles
          </button>
        )}

        <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-sage-400 to-sage-500 rounded-3xl shadow-lg mb-4">
          <img src="/logo_removed_bg.png" alt="WellMind logo" className="w-20 h-20 object-contain" />
        </div>

        <h1 className="text-2xl font-bold text-sage-800 mb-2">Welcome back, {profile.name}</h1>
        <p className="text-sage-600 mb-8">Enter your PIN to continue</p>

        <motion.div
          key={shakeKey}
          initial={{ x: shakeKey > 0 ? [-10, 10, -10, 10, 0] : 0 }}
          animate={{ x: 0 }}
          className="flex justify-center mb-6"
        >
          <InputOTP
            maxLength={6}
            value={pin}
            onChange={handlePinChange}
            disabled={isVerifying || lockedFor > 0}
            inputMode="numeric"
            aria-label="6-digit PIN"
          >
            <InputOTPGroup>
              {[0, 1, 2, 3, 4, 5].map((index) => (
                <InputOTPSlot key={index} index={index} className="w-12 h-14 text-xl font-bold border-sage-300 rounded-xl" />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </motion.div>

        {(error || lockedFor > 0) && (
          <div role="alert" className="flex items-center justify-center gap-2 text-coral-600 mb-4">
            <AlertCircle className="w-4 h-4" />
            <span className="text-sm">
              {error}
              {lockedFor > 0 ? ` Try again in ${formatWait(lockedFor)}.` : ''}
            </span>
          </div>
        )}

        <p className="text-sage-500 text-xs mb-6">{isVerifying ? 'Checking PIN…' : 'Your PIN never leaves this device.'}</p>

        {forgotStep === 0 && (
          <Button variant="ghost" onClick={() => setForgotStep(1)} className="text-sage-600 hover:text-sage-800">
            Forgot PIN?
          </Button>
        )}

        {forgotStep >= 1 && (
          <div className="mt-2 rounded-2xl bg-white/80 p-4 text-left text-sm text-sage-700 shadow">
            <p className="mb-3">
              WellMind works fully offline, so there is no account or server that can reset your PIN. The only way to
              regain access is to delete this profile and all of its data on this device.
            </p>
            {forgotStep === 1 ? (
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setForgotStep(0)}>
                  Keep profile
                </Button>
                <Button variant="destructive" className="flex-1" onClick={() => setForgotStep(2)}>
                  Delete profile…
                </Button>
              </div>
            ) : (
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setForgotStep(0)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  className="flex-1"
                  onClick={() => {
                    deleteProfile(profile.id);
                    onBack?.();
                  }}
                >
                  Permanently delete
                </Button>
              </div>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
};

export default PinVerify;
