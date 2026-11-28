import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useAppPermissions, type PermissionType } from "@/hooks/useAppPermissions";
import { PermissionRequestModal } from "@/components/PermissionRequestModal";
import Community from "@/features/community/Community";
import Volunteering from "@/features/community/Volunteering";
import Programs from "@/features/community/Programs";
import Resources from "@/features/community/Resources";
import Events from "@/features/community/Events";
import Mentorship from "@/features/community/Mentorship";
import SelfAssessment from "@/features/assessments/SelfAssessment";
import WellnessPlan from "@/features/wellness-plan/WellnessPlan";
import HomeEntry from "@/app/HomeEntry";
import Insights from "@/features/insights/Insights";
import Mindfulness from "@/features/mindfulness/Mindfulness";
import MindBuddy from "@/features/mindbuddy/MindBuddy";
import AchievementsPage from "@/features/achievements/AchievementsPage";
import Profile from "@/features/profile/Profile";
import SupportPage from "@/features/support/SupportPage";
import EmotionDashboard from "@/features/mindbuddy/chat/EmotionDashboard";
import NotFound from "@/pages/NotFound";
import ProfileGate from "@/pages/ProfileGate";
import { useProfileStore } from "@/stores/profileStore";
import { startNotificationScheduler } from "@/services/notifications/notificationScheduler";
import { useAutoLock } from "@/app/useAutoLock";
import { useAndroidBackButton } from "@/app/useAndroidBackButton";

const AppRoutes = () => {
  useAndroidBackButton();
  return (
    <Routes>
      <Route path="/" element={<HomeEntry />} />
      <Route path="/emotion-dashboard" element={<EmotionDashboard />} />
      <Route path="/insights" element={<Insights />} />
      <Route path="/mindfulness" element={<Mindfulness />} />
      <Route path="/mindbuddy" element={<MindBuddy />} />
      <Route path="/achievements" element={<AchievementsPage />} />
      <Route path="/support" element={<SupportPage />} />
      <Route path="/community" element={<Community />} />
      <Route path="/volunteering" element={<Volunteering />} />
      <Route path="/programs" element={<Programs />} />
      <Route path="/resources" element={<Resources />} />
      <Route path="/events" element={<Events />} />
      <Route path="/mentorship" element={<Mentorship />} />
      <Route path="/self-assessment" element={<SelfAssessment />} />
      <Route path="/wellness-plan" element={<WellnessPlan />} />
      <Route path="/profile" element={<Profile />} />
      {/* Former online counselor route. */}
      <Route path="/counselor" element={<Navigate to="/support" replace />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

/**
 * Every route sits behind the local profile gate, so no screen (including deep links) can be
 * opened without selecting a profile and entering its PIN.
 */
const RootNavigator = () => {
  const activeProfileId = useProfileStore((state) => state.activeProfileId);
  useAutoLock();

  useEffect(() => {
    if (activeProfileId) startNotificationScheduler();
  }, [activeProfileId]);

  if (!activeProfileId) return <ProfileGate />;
  return <AppRoutes />;
};

const App = () => {
  const { isFirstLaunch, requestPermissions, dismiss } = useAppPermissions();
  const [showPermissionModal, setShowPermissionModal] = useState(isFirstLaunch);

  useEffect(() => {
    setShowPermissionModal(isFirstLaunch);
  }, [isFirstLaunch]);

  const handleRequestPermissions = async (types: PermissionType[]) => {
    await requestPermissions(types);
    setShowPermissionModal(false);
  };

  return (
    <TooltipProvider>
      <Sonner position="top-center" />
      <PermissionRequestModal
        isOpen={showPermissionModal}
        onRequestPermissions={handleRequestPermissions}
        onClose={() => {
          dismiss();
          setShowPermissionModal(false);
        }}
      />
      <BrowserRouter>
        <RootNavigator />
      </BrowserRouter>
    </TooltipProvider>
  );
};

export default App;
