import { generateMilestoneBannerBuffer } from '@/lib/bannerGenerator';

const DEFAULT_API_URL = 'https://7107.api.greenapi.com';
const DEFAULT_INSTANCE_ID = '710722820078';
const DEFAULT_API_TOKEN = 'f30aaf298ce748678c7faddf6217ba92ef32f6b9634549d49e';
const DEFAULT_SENDER_PHONE = '+94716295330';
const DEFAULT_TARGET_PHONE = '+94777726392'; // Mr. Niranjan

export function getWhatsAppConfig() {
  const apiUrl = (process.env.GREENAPI_URL || DEFAULT_API_URL).replace(/\/+$/, '');
  const idInstance = process.env.GREENAPI_INSTANCE_ID || DEFAULT_INSTANCE_ID;
  const apiToken = process.env.GREENAPI_TOKEN || DEFAULT_API_TOKEN;
  const senderPhone = process.env.GREENAPI_SENDER_PHONE || DEFAULT_SENDER_PHONE;
  const targetPhone = process.env.NIRANJAN_WHATSAPP || DEFAULT_TARGET_PHONE;

  return {
    apiUrl,
    idInstance,
    apiToken,
    senderPhone,
    vinodPhone: targetPhone,
    targetPhone,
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

  const cached = global.__waStateCache;
  if (cached && Date.now() - cached.at < 30000 && cached.data?.isConnected) {
    return cached.data;
  }

  const res = await fetch(`${apiUrl}/waInstance${idInstance}/getStateInstance/${apiToken}`, {
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (cached?.data) return cached.data;
    throw new Error(data.message || `Failed to get GreenAPI state (${res.status})`);
  }

  const state = data.stateInstance || 'unknown';
  const result = {
    configured: true,
    state,
    isConnected: state === 'authorized',
    senderPhone,
    vinodPhone,
  };
  global.__waStateCache = { at: Date.now(), data: result };
  return result;
}

export async function sendTextMessage({ toPhone, message }) {
  const { apiUrl, idInstance, apiToken, isConfigured } = getWhatsAppConfig();
  if (!isConfigured) {
    throw new Error('GreenAPI credentials are not configured.');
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
  const { apiUrl, idInstance, apiToken, isConfigured } = getWhatsAppConfig();
  if (!isConfigured) {
    throw new Error('GreenAPI credentials are not configured.');
  }

  const chatId = formatPhoneToChatId(toPhone);

  // Step 1: Upload PNG binary to GreenAPI storage on the instance's verified apiUrl
  const uploadEndpoint = `${apiUrl}/waInstance${idInstance}/uploadFile/${apiToken}`;
  const uploadRes = await fetch(uploadEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'image/png' },
    body: imageBuffer,
  });

  const uploadData = await uploadRes.json().catch(() => ({}));
  if (!uploadRes.ok || !uploadData?.urlFile) {
    throw new Error(`GreenAPI uploadFile error (${uploadRes.status}): ${JSON.stringify(uploadData)}`);
  }

  // Step 2: Send the uploaded image URL via sendFileByUrl
  const sendEndpoint = `${apiUrl}/waInstance${idInstance}/sendFileByUrl/${apiToken}`;
  const payload = {
    chatId,
    urlFile: uploadData.urlFile,
    fileName: fileName || 'mission-2000mt-achieved.png',
  };
  if (caption) {
    payload.caption = caption;
  }

  const sendRes = await fetch(sendEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const sendData = await sendRes.json().catch(() => ({}));
  if (!sendRes.ok) {
    throw new Error(`GreenAPI sendFileByUrl error (${sendRes.status}): ${JSON.stringify(sendData)}`);
  }

  return {
    idMessage: sendData?.idMessage || null,
    urlFile: uploadData.urlFile,
  };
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
    });
    return {
      success: true,
      method: 'image-only',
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
