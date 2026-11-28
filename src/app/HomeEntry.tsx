import { useEffect } from 'react';
import { useWellMindStore } from '@/stores/wellmindStore';
import { useActiveProfile, useProfileStore } from '@/stores/profileStore';
import Home from '@/features/home/Home';
import Onboarding from '@/pages/Onboarding';
import PinSetup from '@/features/security/PinSetup';

/**
 * "/" route. The profile is already unlocked here (see RootNavigator). First-run steps:
 * optional PIN setup → onboarding → home.
 */
const HomeEntry = () => {
  const profile = useActiveProfile();
  const updateProfile = useProfileStore((s) => s.updateProfile);
  const user = useWellMindStore((state) => state.user);
  const setUser = useWellMindStore((state) => state.setUser);

  // Keep the wellness profile copy in sync with the local profile record.
  useEffect(() => {
    if (!profile || !profile.onboardingCompleted) return;
    if (user?.id === profile.id && user?.name === profile.name && user?.avatar === profile.avatar) return;
    setUser({
      id: profile.id,
      name: profile.name,
      avatar: profile.avatar,
      notificationsEnabled: user?.notificationsEnabled ?? true,
      onboardingCompleted: true,
      streak: user?.streak ?? 0,
    });
  }, [profile, setUser, user]);

  if (!profile) return null;

  if (!profile.pin && !profile.pinPromptSeen) {
    const done = () => updateProfile({ pinPromptSeen: true });
    return <PinSetup onComplete={done} onSkip={done} />;
  }

  if (!profile.onboardingCompleted) return <Onboarding />;

  return <Home />;
};

export default HomeEntry;
