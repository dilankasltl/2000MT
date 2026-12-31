import MissionDashboard from '@/components/MissionDashboard';
import { computeMetrics, getTrackerState } from '@/lib/trackerStore';
import { getWhatsAppState } from '@/lib/whatsapp';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const state = await getTrackerState();
  const metrics = computeMetrics(state);

  let whatsapp = {
    configured: false,
    state: 'unknown',
    isConnected: false,
    senderPhone: '+94716295330',
    vinodPhone: state.vinodPhone,
  };

  try {
    whatsapp = await getWhatsAppState();
  } catch (err) {
    whatsapp = {
      ...whatsapp,
      configured: true,
      state: 'error',
      error: err.message,
    };
  }

  return (
    <MissionDashboard
      initialData={{
        state,
        metrics,
        whatsapp,
      }}
    />
  );
}
