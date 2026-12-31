import { generateMilestoneBannerBuffer } from '@/lib/bannerGenerator';

export function getWhatsAppConfig() {
  const apiUrl = (process.env.GREENAPI_URL || 'https://7107.api.greenapi.com').replace(/\/+$/, '');
  const mediaUrl = (process.env.GREENAPI_MEDIA_URL || 'https://7107.media.greenapi.com').replace(/\/+$/, '');
  const idInstance = process.env.GREENAPI_INSTANCE_ID || '';
  const apiToken = process.env.GREENAPI_TOKEN || '';
  const senderPhone = process.env.GREENAPI_SENDER_PHONE || '+94716295330';
  const vinodPhone = process.env.VINOD_WHATSAPP || '+919003874004';

  return {
    apiUrl,
    mediaUrl,
    idInstance,
    apiToken,
    senderPhone,
    vinodPhone,
    isConfigured: Boolean(idInstance && apiToken),
  };
}

export function formatPhoneToChatId(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) throw new Error('Invalid phone number for WhatsApp.');
  return `${digits}@c.us`;
}

export async function getWhatsAppState() {
  const { apiUrl, idInstance, apiToken, isConfigured, senderPhone, vinodPhone } = getWhatsAppConfig();
  if (!isConfigured) {
    return {
      configured: false,
      state: 'unconfigured',
      isConnected: false,
      senderPhone,
      vinodPhone,
    };
  }

  const res = await fetch(`${apiUrl}/waInstance${idInstance}/getStateInstance/${apiToken}`, {
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Failed to get GreenAPI state (${res.status})`);
  }

  const state = data.stateInstance || 'unknown';
  return {
    configured: true,
    state,
    isConnected: state === 'authorized',
    senderPhone,
    vinodPhone,
  };
}

export async function sendTextMessage({ toPhone, message }) {
  const { apiUrl, idInstance, apiToken, isConfigured } = getWhatsAppConfig();
  if (!isConfigured) {
    throw new Error('GreenAPI credentials (GREENAPI_INSTANCE_ID / GREENAPI_TOKEN) are not configured.');
  }

  const chatId = formatPhoneToChatId(toPhone);
  const endpoint = `${apiUrl}/waInstance${idInstance}/sendMessage/${apiToken}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chatId, message }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`GreenAPI sendMessage error (${res.status}): ${JSON.stringify(data)}`);
  }
  return data;
}

export async function sendImageByUpload({ toPhone, imageBuffer, fileName, caption }) {
  const { mediaUrl, idInstance, apiToken, isConfigured } = getWhatsAppConfig();
  if (!isConfigured) {
    throw new Error('GreenAPI credentials (GREENAPI_INSTANCE_ID / GREENAPI_TOKEN) are not configured.');
  }

  const chatId = formatPhoneToChatId(toPhone);
  const endpoint = `${mediaUrl}/waInstance${idInstance}/sendFileByUpload/${apiToken}`;

  const formData = new FormData();
  formData.append('chatId', chatId);
  formData.append('fileName', fileName || 'mission-2000mt-achieved.png');
  if (caption) {
    formData.append('caption', caption);
  }
  formData.append('file', new Blob([imageBuffer], { type: 'image/png' }), fileName || 'mission-2000mt-achieved.png');

  const res = await fetch(endpoint, {
    method: 'POST',
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`GreenAPI sendFileByUpload error (${res.status}): ${JSON.stringify(data)}`);
  }
  return data;
}

export async function sendMilestoneWhatsApp({
  cumulativeMt,
  targetMt = 2000,
  achievedTime = '31.12.2026',
  toPhone,
  subtitle = 'Four Plants. One Team. One Historic Milestone.',
}) {
  const config = getWhatsAppConfig();
  const recipient = toPhone || config.vinodPhone;

  const numMt = Number(cumulativeMt) || 2000;
  const target = Number(targetMt) > 0 ? Number(targetMt) : 2000;
  const pct = ((numMt / target) * 100).toFixed(2);
  const formattedMt = numMt.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const caption = [
    '🏆 *WE MADE HISTORY!* 🏆',
    '',
    `*${formattedMt} MT*  |  *${pct}% ACHIEVED*`,
    `🎯 *Target:* ${target.toLocaleString('en-US')} MT`,
    `🕒 *Milestone Reached:* ${achievedTime} (31 Dec 2026)`,
    '',
    '*CONGRATULATIONS! YOU MADE THIS POSSIBLE!*',
    `_${subtitle}_`,
  ].join('\n');

  const bannerBuffer = await generateMilestoneBannerBuffer({
    cumulativeMt: numMt,
    targetMt: target,
    subtitle,
  });

  try {
    const result = await sendImageByUpload({
      toPhone: recipient,
      imageBuffer: bannerBuffer,
      fileName: `SUN-TWS-2000MT-${formattedMt.replace(/,/g, '')}.png`,
      caption,
    });
    return {
      success: true,
      method: 'image+caption',
      recipient,
      idMessage: result?.idMessage || null,
      urlFile: result?.urlFile || null,
    };
  } catch (uploadErr) {
    console.error('Image upload failed, falling back to text message:', uploadErr.message);
    const textResult = await sendTextMessage({
      toPhone: recipient,
      message: caption,
    });
    return {
      success: true,
      method: 'text-fallback',
      recipient,
      idMessage: textResult?.idMessage || null,
      warning: uploadErr.message,
    };
  }
}
