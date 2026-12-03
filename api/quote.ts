import type { IncomingMessage, ServerResponse } from 'node:http';

type QuotePayload = {
  fullName?: unknown;
  phone?: unknown;
  email?: unknown;
  zip?: unknown;
  treatment?: unknown;
  details?: unknown;
  website?: unknown;
  formStartedAt?: unknown;
};

type VercelRequest = IncomingMessage & { body?: QuotePayload | string };
type VercelResponse = ServerResponse & {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => void;
};

const RECIPIENT = 'info@passblinds.com';
const ALLOWED_TREATMENTS = new Set([
  'Roller Shades',
  'Zebra Shades',
  'Lohas Shades',
  'Triple Shades',
  'Honeycomb Shades',
  'Wood Blinds',
  'Roman Shades',
  'Motorized Shades',
  'Blackout Shades',
  'Solar / Screen Shades',
]);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^[\d+()\-\s]{7,24}$/;
const zipPattern = /^\d{5}(?:-\d{4})?$/;
const attempts = new Map<string, { startedAt: number; count: number }>();

const text = (value: unknown, maxLength: number) => typeof value === 'string' ? value.trim().slice(0, maxLength) : '';

const escapeHtml = (value: string) => value
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#039;');

const sendJson = (response: VercelResponse, status: number, body: unknown) => {
  response.status(status).json(body);
};

const readRequestBody = async (request: VercelRequest): Promise<QuotePayload> => {
  if (request.body && typeof request.body === 'object') return request.body;
  if (typeof request.body === 'string') {
    try { return JSON.parse(request.body) as QuotePayload; } catch { return {}; }
  }
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as QuotePayload;
  } catch {
    return {};
  }
};

export default async function handler(request: VercelRequest, response: VercelResponse) {
  const configuredOrigin = process.env.QUOTE_ALLOWED_ORIGIN;
  const requestOrigin = typeof request.headers.origin === 'string' ? request.headers.origin : '';
  if (configuredOrigin) {
    response.setHeader('Access-Control-Allow-Origin', configuredOrigin);
    response.setHeader('Vary', 'Origin');
  }
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  response.setHeader('Content-Type', 'application/json');

  if (request.method === 'OPTIONS') return sendJson(response, 204, {});
  if (request.method !== 'POST') return sendJson(response, 405, { error: 'Method not allowed.' });
  if (configuredOrigin && requestOrigin && requestOrigin !== configuredOrigin) return sendJson(response, 403, { error: 'Origin not allowed.' });

  const ip = String(request.headers['x-forwarded-for'] || request.socket.remoteAddress || 'unknown').split(',')[0].trim();
  const now = Date.now();
  const previous = attempts.get(ip);
  if (previous && now - previous.startedAt < 60_000 && previous.count >= 5) {
    return sendJson(response, 429, { error: 'Too many requests. Please try again shortly.' });
  }
  if (!previous || now - previous.startedAt >= 60_000) attempts.set(ip, { startedAt: now, count: 1 });
  else previous.count += 1;

  const payload = await readRequestBody(request);
  if (text(payload.website, 100)) return sendJson(response, 400, { error: 'Unable to process this request.' });
  const formStartedAt = typeof payload.formStartedAt === 'number' ? payload.formStartedAt : Number(payload.formStartedAt);
  if (!Number.isFinite(formStartedAt) || now - formStartedAt < 900) return sendJson(response, 400, { error: 'Please take a moment to review the form before submitting.' });

  const fullName = text(payload.fullName, 120);
  const phone = text(payload.phone, 40);
  const email = text(payload.email, 254).toLowerCase();
  const zip = text(payload.zip, 10);
  const treatment = text(payload.treatment, 80);
  const details = text(payload.details, 2000);
  if (!fullName || fullName.length < 2) return sendJson(response, 422, { error: 'Please provide your full name.' });
  if (!phonePattern.test(phone)) return sendJson(response, 422, { error: 'Please provide a valid phone number.' });
  if (!emailPattern.test(email)) return sendJson(response, 422, { error: 'Please provide a valid email address.' });
  if (!zipPattern.test(zip)) return sendJson(response, 422, { error: 'Please provide a valid ZIP code.' });
  if (treatment && !ALLOWED_TREATMENTS.has(treatment)) return sendJson(response, 422, { error: 'Please select a valid window treatment.' });

  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.QUOTE_FROM_EMAIL;
  if (!apiKey || !fromEmail) return sendJson(response, 503, { error: 'Quote delivery is not configured yet. No request was sent.' });

  const subject = `New PassBlinds quote request from ${fullName.replace(/[\r\n\t]+/g, ' ')}`;
  const html = `
    <h2>New PassBlinds quote request</h2>
    <p><strong>Full name:</strong> ${escapeHtml(fullName)}</p>
    <p><strong>Phone:</strong> ${escapeHtml(phone)}</p>
    <p><strong>Email:</strong> ${escapeHtml(email)}</p>
    <p><strong>ZIP code:</strong> ${escapeHtml(zip)}</p>
    <p><strong>Window treatment:</strong> ${escapeHtml(treatment || 'Not specified')}</p>
    <p><strong>Additional details:</strong></p>
    <p>${escapeHtml(details || 'None provided').replaceAll('\n', '<br />')}</p>
  `;
  const plainText = [
    'New PassBlinds quote request',
    `Full name: ${fullName}`,
    `Phone: ${phone}`,
    `Email: ${email}`,
    `ZIP code: ${zip}`,
    `Window treatment: ${treatment || 'Not specified'}`,
    `Additional details: ${details || 'None provided'}`,
  ].join('\n');

  try {
    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: fromEmail, to: [RECIPIENT], reply_to: email, subject, html, text: plainText }),
    });
    if (!resendResponse.ok) {
      console.error('Resend rejected quote request', resendResponse.status, await resendResponse.text());
      return sendJson(response, 502, { error: 'We could not send your request right now. Please try again.' });
    }
    return sendJson(response, 200, { ok: true });
  } catch (error) {
    console.error('Quote delivery request failed', error);
    return sendJson(response, 502, { error: 'We could not send your request right now. Please try again.' });
  }
}
