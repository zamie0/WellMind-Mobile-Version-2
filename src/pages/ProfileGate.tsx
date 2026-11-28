import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Lock, Plus, UserRound, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import PinVerify from '@/features/security/PinVerify';
import { useProfileStore, type LocalProfile } from '@/stores/profileStore';
import { toast } from 'sonner';

/**
 * Entry screen of the offline app: choose or create a local profile, then unlock it with its
 * PIN (if one is set). Replaces the old email/password login.
 */
const ProfileGate = () => {
  const profiles = useProfileStore((s) => s.profiles);
  const lastProfileId = useProfileStore((s) => s.lastProfileId);
  const unlock = useProfileStore((s) => s.unlock);
  const createProfile = useProfileStore((s) => s.createProfile);

  const [selected, setSelected] = useState<LocalProfile | null>(null);
  const [creating, setCreating] = useState(profiles.length === 0);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const autoTried = useRef(false);

  // Convenience: a single profile without a PIN opens directly.
  useEffect(() => {
    if (autoTried.current) return;
    autoTried.current = true;
    const only = profiles.length === 1 ? profiles[0] : null;
    if (only && !only.pin) void unlock(only.id);
    else if (only?.pin) setSelected(only);
    else if (lastProfileId) {
      const last = profiles.find((p) => p.id === lastProfileId);
      if (last?.pin) setSelected(last);
    }
  }, [profiles, lastProfileId, unlock]);

  useEffect(() => {
    if (profiles.length === 0) setCreating(true);
  }, [profiles.length]);

  const handleSelect = async (profile: LocalProfile) => {
    if (profile.pin) {
      setSelected(profile);
      return;
    }
    await unlock(profile.id);
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) {
      toast.error('Please enter a name for this profile');
      return;
    }
    setBusy(true);
    try {
      await createProfile(clean);
    } finally {
      setBusy(false);
    }
  };

  if (selected) {
    const fresh = profiles.find((p) => p.id === selected.id);
    if (fresh) return <PinVerify profile={fresh} onBack={() => setSelected(null)} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-sage-50 to-cream-100 flex flex-col items-center justify-center p-6">
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <motion.div
          className="absolute top-20 left-10 w-32 h-32 bg-sage-200/30 rounded-full blur-3xl"
          animate={{ y: [0, 20, 0], scale: [1, 1.1, 1] }}
          transition={{ duration: 8, repeat: Infinity }}
        />
        <motion.div
          className="absolute bottom-32 right-10 w-40 h-40 bg-coral-200/20 rounded-full blur-3xl"
          animate={{ y: [0, -20, 0], scale: [1, 1.15, 1] }}
          transition={{ duration: 10, repeat: Infinity }}
        />
      </div>

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md relative z-10">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-sage-400 to-sage-500 rounded-3xl shadow-lg mb-4">
            <img src="/logo_removed_bg.png" alt="WellMind logo" className="w-20 h-20 object-contain" />
          </div>
          <h1 className="text-3xl font-bold text-sage-800 mb-2">WellMind</h1>
          <p className="text-sage-600">Your mental wellness companion</p>
        </div>

        <div className="bg-white/80 backdrop-blur-lg rounded-3xl shadow-xl p-6 border border-sage-100">
          <div className="mb-5 flex items-start gap-3 rounded-2xl border border-sage-200 bg-sage-50 p-3 text-left">
            <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-sage-600" />
            <p className="text-xs leading-relaxed text-sage-700">
              Offline edition: no account or internet needed. Your profile and wellness data are stored only on this
              device.
            </p>
          </div>

          {!creating && profiles.length > 0 && (
            <div className="space-y-2 mb-4">
              <p className="text-sm font-semibold text-sage-700">Choose your profile</p>
              {profiles.map((profile) => (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => void handleSelect(profile)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-sage-100 bg-white p-3 text-left shadow-sm transition hover:border-sage-300"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-sage-100 text-sage-700">
                    {profile.avatar ? (
                      <img src={profile.avatar} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <UserRound className="h-5 w-5" />
                    )}
                  </span>
                  <span className="flex-1 font-semibold text-sage-800">{profile.name}</span>
                  {profile.pin && <Lock className="h-4 w-4 text-sage-500" aria-label="PIN protected" />}
                </button>
              ))}
              <Button variant="ghost" className="w-full text-sage-700" onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" /> Add another profile
              </Button>
            </div>
          )}

          {creating && (
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label htmlFor="profile-name" className="mb-2 block text-sm font-semibold text-sage-700">
                  {profiles.length === 0 ? 'Create your profile' : 'New profile'}
                </label>
                <Input
                  id="profile-name"
                  placeholder="Your name or nickname"
                  value={name}
                  maxLength={80}
                  autoComplete="off"
                  onChange={(e) => setName(e.target.value)}
                  className="h-12 rounded-xl"
                />
              </div>
              <Button type="submit" disabled={busy} className="h-12 w-full rounded-xl text-base">
                {busy ? 'Creating…' : 'Start your journey'}
              </Button>
              {profiles.length > 0 && (
                <Button type="button" variant="ghost" className="w-full" onClick={() => setCreating(false)}>
                  Back to profiles
                </Button>
              )}
              <p className="text-center text-xs text-sage-600">You can protect this profile with a 6-digit PIN next.</p>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default ProfileGate;
