import { WifiOff } from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { CrisisSupport } from '@/features/support/CrisisSupport';

/**
 * Support tab of the offline edition.
 *
 * The online counselor features (anonymous chat, voice/video calls and appointment booking)
 * depended on the retired Render/MongoDB backend and are disabled. This screen says so plainly
 * and points to crisis lines and in-person help instead of pretending a counselor is reachable.
 */
export const OfflineCounselorNotice = () => (
  <section
    aria-labelledby="offline-counselor-title"
    className="rounded-3xl border border-sage-200 bg-white p-4 shadow-soft"
  >
    <div className="flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sage-50 text-sage-700">
        <WifiOff className="h-5 w-5" />
      </span>
      <div>
        <h2 id="offline-counselor-title" className="text-sm font-bold text-foreground">
          Counselor chat is not available in the offline edition
        </h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
          Online counselor messaging, voice and video calls, and appointment booking have been switched off because
          this version of WellMind runs without a server. Nothing you write in WellMind is sent to a counselor.
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
          To talk to someone, contact your campus counselling centre in person, or use the 24-hour lines below.
        </p>
      </div>
    </div>
  </section>
);

const SupportPage = () => (
  <>
    <CrisisSupport notice={<OfflineCounselorNotice />} />
    <BottomNav />
  </>
);

export default SupportPage;
