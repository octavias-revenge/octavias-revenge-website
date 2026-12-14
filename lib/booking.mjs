// Audit bookings, with Stripe as the record. No database: a slot is "taken" by a paid
// Checkout Session (unless fully refunded) or held by an open one (which Stripe expires after 30 minutes).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const PRICE_PENCE = 75000;
const HOLD_SECONDS = 30 * 60; // Stripe's shortest allowed expiry
const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function monthName(key) {
  return `${NAMES[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`;
}

export function monthKeys(now, count) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: 'numeric' }).formatToParts(now);
  let y = Number(p.find((x) => x.type === 'year').value), m = Number(p.find((x) => x.type === 'month').value);
  return Array.from({ length: count }, () => {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    if (++m > 12) { m = 1; y += 1; }
    return key;
  });
}

// Total slots per month, from content/availability.json (Alexis edits this, through Codex).
export function allocations(read = () => readFileSync(join(process.cwd(), 'content/availability.json'), 'utf8')) {
  const data = JSON.parse(read());
  return (key) => {
    const own = data.months[key];
    const n = own ? own.slots : data.default_slots;
    return Number.isInteger(n) && n > 0 ? n : 0;
  };
}

// ---- Stripe, over plain fetch -------------------------------------------------

function form(params, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(params)) {
    const key = prefix ? `${prefix}[${k}]` : k;
    if (v === undefined || v === null) continue;
    if (typeof v === 'object') form(v, key, out);
    else out.append(key, String(v));
  }
  return out;
}

export function stripe(key, fetchImpl = fetch) {
  if (!key) throw new Error('STRIPE_SECRET_KEY is not set');
  return async (method, path, params) => {
    const url = new URL(`https://api.stripe.com/v1/${path}`);
    const body = params ? form(params) : null;
    if (method === 'GET' && body) url.search = body.toString();
    const res = await fetchImpl(url, {
      method,
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: method === 'GET' ? undefined : body,
      signal: AbortSignal.timeout(10000),
    });
    const json = await res.json();
    if (!res.ok) throw Object.assign(new Error(json.error && json.error.message || 'Stripe error'), { status: res.status });
    return json;
  };
}

// Every audit Checkout Session created in roughly the last 13 months.
export async function auditSessions(call, now = Date.now()) {
  const since = Math.floor(now / 1000) - 400 * 86400;
  const all = [];
  let after;
  for (let page = 0; page < 20; page += 1) {
    const res = await call('GET', 'checkout/sessions', {
      limit: 100, created: { gte: since }, starting_after: after,
      expand: { 0: 'data.payment_intent.latest_charge' },
    });
    for (const s of res.data) if (s.metadata && /^\d{4}-\d{2}$/.test(s.metadata.audit_month || '')) all.push(s);
    if (!res.has_more || !res.data.length) break;
    after = res.data[res.data.length - 1].id;
  }
  return all;
}

// Does this session use up a slot right now?
export function counts(s, nowSec) {
  if (s.status === 'open') return s.expires_at > nowSec;
  if (s.status !== 'complete') return false;
  const pi = s.payment_intent;
  if (pi && typeof pi === 'object') {
    if (pi.status === 'canceled' || pi.status === 'requires_payment_method') return false; // e.g. a delayed payment that failed
    const charge = pi.latest_charge;
    if (charge && typeof charge === 'object' && charge.refunded) return false; // fully refunded: back on sale
  }
  return true;
}

// Sessions holding or using each month's slots, oldest first (the tie-break for the last slot).
export function holders(sessions, nowSec) {
  const by = {};
  for (const s of sessions) {
    if (!counts(s, nowSec)) continue;
    (by[s.metadata.audit_month] ||= []).push(s);
  }
  for (const list of Object.values(by)) list.sort((a, b) => a.created - b.created || (a.id < b.id ? -1 : 1));
  return by;
}

export async function availability(call, total, now = new Date()) {
  const sessions = await auditSessions(call, now.getTime());
  const held = holders(sessions, Math.floor(now.getTime() / 1000));
  const months = {};
  for (const key of monthKeys(now, 12)) {
    const cap = total(key);
    if (cap) months[key] = { slots: Math.max(0, cap - (held[key] || []).length) };
  }
  return { months };
}

// Start a checkout for a month, or say why not. Never sells more than the month's total.
export async function startCheckout(call, total, month, site, now = new Date()) {
  if (!monthKeys(now, 12).includes(month) || !total(month)) return { error: 'closed' };
  const nowSec = Math.floor(now.getTime() / 1000);
  const before = holders(await auditSessions(call, now.getTime()), nowSec)[month] || [];
  if (before.length >= total(month)) return { error: 'full' };

  const session = await call('POST', 'checkout/sessions', {
    mode: 'payment',
    line_items: { 0: { quantity: 1, price_data: { currency: 'gbp', unit_amount: PRICE_PENCE, product_data: { name: `The Ostrich Audit: ${monthName(month)}`, description: 'Independent marketing ROI review. One-off fee.' } } } },
    expires_at: nowSec + HOLD_SECONDS,
    phone_number_collection: { enabled: true },
    custom_fields: {
      0: { key: 'fullname', label: { type: 'custom', custom: 'Your name' }, type: 'text' },
      1: { key: 'businessname', label: { type: 'custom', custom: 'Business name' }, type: 'text' },
    },
    consent_collection: process.env.REQUIRE_TERMS === 'false' ? undefined : { terms_of_service: 'required' },
    metadata: { audit_month: month },
    payment_intent_data: { metadata: { audit_month: month }, description: `The Ostrich Audit: ${monthName(month)}` },
    success_url: `${site}/booked/?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site}/?cancelled={CHECKOUT_SESSION_ID}#book`,
  });

  // Two people may have started checkout for the last slot at the same moment. Count again:
  // whoever is beyond the month's total, by creation order, loses the hold.
  const after = holders(await auditSessions(call, now.getTime()), nowSec)[month] || [];
  const place = after.findIndex((s) => s.id === session.id);
  if (place >= total(month) || (place === -1 && after.length >= total(month))) {
    await call('POST', `checkout/sessions/${session.id}/expire`).catch(() => {});
    return { error: 'full' };
  }
  return { url: session.url };
}

export async function release(call, id) {
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id || '')) return false;
  const s = await call('GET', `checkout/sessions/${id}`);
  if (s.status !== 'open' || !s.metadata || !s.metadata.audit_month) return false;
  await call('POST', `checkout/sessions/${id}/expire`);
  return true;
}

// What the confirmation page may say about a session. Shares no personal details.
export async function bookingStatus(call, id) {
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id || '')) return { status: 'unknown' };
  let s;
  try { s = await call('GET', `checkout/sessions/${id}`); } catch (e) { return { status: e.status === 404 ? 'unknown' : 'error' }; }
  if (!s.metadata || !s.metadata.audit_month) return { status: 'unknown' };
  const month = monthName(s.metadata.audit_month);
  if (s.status === 'complete' && (s.payment_status === 'paid' || s.payment_status === 'no_payment_required')) return { status: 'paid', month };
  if (s.status === 'complete') return { status: 'processing', month };
  return { status: 'unpaid' };
}
