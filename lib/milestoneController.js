import { computeMetrics, getTrackerState, saveTrackerState } from '@/lib/trackerStore';
import { sendMilestoneWhatsApp } from '@/lib/whatsapp';

/**
 * Persists tracker updates and automatically fires Mr. Vinod's WhatsApp banner
 * the first time Cumulative MT reaches or exceeds Target MT.
 */
export async function applyTrackerUpdateAndCheckMilestone(partialUpdate, actorLabel = 'Dashboard Update') {
  const current = await getTrackerState();
  const now = new Date().toISOString();

  const merged = {
    ...current,
    ...partialUpdate,
    lastUpdatedAt: now,
    lastUpdatedBy: actorLabel,
    logs: [...(current.logs || [])],
  };

  const metrics = computeMetrics(merged);
  merged.logs.push({
    at: now,
    type: 'update',
    message: `${actorLabel}: Cumulative ${metrics.cumulativeMt.toFixed(2)} MT (${metrics.percentage.toFixed(2)}%).`,
  });

  let alertTriggered = false;
  let alertResult = null;

  if (metrics.isMilestoneReached && !merged.milestoneAlertSent) {
    try {
      alertResult = await sendMilestoneWhatsApp({
        cumulativeMt: metrics.cumulativeMt,
        targetMt: metrics.targetMt,
        achievedTime: metrics.latestFilledTime,
        toPhone: merged.vinodPhone,
        subtitle: merged.subtitle,
      });

      alertTriggered = true;
      merged.milestoneAlertSent = true;
      merged.milestoneAlertSentAt = new Date().toISOString();
      merged.milestoneAlertValue = metrics.cumulativeMt;
      merged.milestoneMessageId = alertResult.idMessage || null;
      merged.logs.push({
        at: merged.milestoneAlertSentAt,
        type: 'whatsapp',
        message: `Auto-sent WhatsApp celebration banner (${metrics.cumulativeMt.toFixed(2)} MT) to Mr. Niranjan (${alertResult.recipient}) via ${alertResult.method}.`,
      });
    } catch (err) {
      alertResult = { success: false, error: err.message };
      merged.logs.push({
        at: new Date().toISOString(),
        type: 'error',
        message: `Milestone ${metrics.cumulativeMt.toFixed(2)} MT reached, but WhatsApp send failed: ${err.message}`,
      });
    }
  }

  const saved = await saveTrackerState(merged);
  return {
    state: saved,
    metrics: computeMetrics(saved),
    alertTriggered,
    alertResult,
  };
}
