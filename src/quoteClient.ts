export type QuoteFormValues = {
  fullName: string;
  phone: string;
  email: string;
  zip: string;
  treatment: string;
  details: string;
};

export type QuoteFormErrors = Partial<Record<keyof QuoteFormValues, string>>;
export const quoteLimits = { fullName: 120, phone: 24, email: 254, zip: 10, treatment: 80, details: 2000 };
const treatments = new Set(['Roller Shades', 'Zebra Shades', 'Lohas Shades', 'Triple Shades', 'Honeycomb Shades', 'Wood Blinds', 'Roman Shades', 'Motorized Shades', 'Blackout Shades', 'Solar / Screen Shades']);
const normalize = (value: string) => value.replace(/\r\n?/g, '\n').trim();
const length = (value: string) => Array.from(value).length;

export function validateQuote(values: QuoteFormValues): QuoteFormErrors {
  const errors: QuoteFormErrors = {};
  for (const field of Object.keys(quoteLimits) as (keyof QuoteFormValues)[]) {
    const value = normalize(values[field]);
    // Reject control characters before including user input in email.
    // eslint-disable-next-line no-control-regex
    const controls = field === 'details' ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u : /[\u0000-\u001F\u007F]/u;
    if (controls.test(value) || /[\uD800-\uDFFF]/u.test(value) || length(value) > quoteLimits[field]) errors[field] = 'Please check the length and characters of this field.';
  }
  if (length(normalize(values.fullName)) < 2) errors.fullName = 'Please enter your full name (2–120 characters).';
  const phone = normalize(values.phone);
  if (!/^[\d+()\- ]{7,24}$/.test(phone) || (phone.match(/\d/g)?.length ?? 0) < 7) errors.phone = 'Please enter a valid phone number (7–24 characters).';
  const email = normalize(values.email);
  if (!/^[A-Za-z0-9_%+-]+(?:\.[A-Za-z0-9_%+-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/.test(email) || email.split('@')[0].length > 64) errors.email = 'Please enter a valid email address.';
  if (!/^\d{5}(?:-\d{4})?$/.test(normalize(values.zip))) errors.zip = 'Please enter a valid ZIP code.';
  if (normalize(values.treatment) && !treatments.has(normalize(values.treatment))) errors.treatment = 'Please select a valid window treatment.';
  return errors;
}

class QuoteDeliveryError extends Error {}
const deliveryError = 'We could not confirm your request. Please try again or contact us directly.';

export function createQuoteClient(fetcher: typeof fetch = fetch, timeoutMs = 30000) {
  let pending = false;
  return async (values: QuoteFormValues, website: string, formStartedAt: number, signal?: AbortSignal): Promise<void> => {
    if (pending) throw new QuoteDeliveryError('Your request is already being sent.');
    pending = true;
    const controller = new AbortController();
    let timedOut = false;
    const cancel = () => controller.abort();
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) cancel();
    const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    try {
      const response = await fetcher('/api/quote.php', {
        method: 'POST',
        mode: 'same-origin',
        credentials: 'same-origin',
        redirect: 'error',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ...values, website, formStartedAt }),
        signal: controller.signal,
      });
      if (response.redirected) throw new QuoteDeliveryError(deliveryError);
      if (response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') throw new QuoteDeliveryError(deliveryError);
      let body: unknown;
      try { body = await response.json(); } catch { throw new QuoteDeliveryError(deliveryError); }
      if (controller.signal.aborted) throw new QuoteDeliveryError(deliveryError);
      if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new QuoteDeliveryError(deliveryError);
      const result = body as { ok?: unknown; error?: unknown };
      if (!response.ok || result.ok !== true) {
        const messages: Record<number, string> = {
          400: 'Please review your details and try again.',
          413: 'Request is too large.',
          422: 'Please review the form fields and try again.',
          429: 'Too many requests. Please try again shortly.',
          502: 'We could not send your request right now. Please try again.',
          503: 'Quote delivery is temporarily unavailable.'
        };
        throw new QuoteDeliveryError(!response.ok ? messages[response.status] || deliveryError : deliveryError);
      }
    } catch (error) {
      if (timedOut) throw new QuoteDeliveryError('Your request timed out and delivery could not be confirmed. Please contact us before submitting again.');
      if (signal?.aborted) throw new QuoteDeliveryError('Your request was cancelled. Delivery could not be confirmed.');
      throw error instanceof QuoteDeliveryError ? error : new QuoteDeliveryError(deliveryError);
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', cancel);
      pending = false;
    }
  };
}
