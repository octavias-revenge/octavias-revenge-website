// Run: node --test "tests/*.test.*"
// A fake Stripe that keeps Checkout Sessions in memory, so the booking rules can be tested without a real account.
import test from 'node:test';
import assert from 'node:assert';
import { availability, bookingStatus, release, startCheckout } from '../lib/booking.mjs';

const NOW = new Date('2026-12-12T12:00:00Z');
const nowSec = Math.floor(NOW / 1000);
const total = (key) => ({ '2026-12': 1, '2027-01': 3 })[key] ?? 4;

function fakeStripe() {
  const sessions = [];
  let n = 0, clock = nowSec;
  const call = async (method, path, params) => {
    if (method === 'GET' && path === 'checkout/sessions') {
      return { data: [...sessions].sort((a, b) => b.created - a.created), has_more: false };
    }
    if (method === 'POST' && path === 'checkout/sessions') {
      const s = { id: `cs_test_${++n}`, created: clock, status: 'open', payment_status: 'unpaid', expires_at: params.expires_at,
        metadata: params.metadata, url: `https://checkout.stripe.com/c/pay/cs_test_${n}`, payment_intent: null };
      sessions.push(s);
      return s;
    }
    let m = path.match(/^checkout\/sessions\/(cs_test_\d+)(\/expire)?$/);
    if (m) {
      const s = sessions.find((x) => x.id === m[1]);
      if (!s) throw Object.assign(new Error('No such session'), { status: 404 });
      if (m[2]) s.status = 'expired';
      return s;
    }
    throw new Error('unexpected call ' + method + ' ' + path);
  };
  const pay = (id, extra = {}) => Object.assign(sessions.find((s) => s.id === id), {
    status: 'complete', payment_status: 'paid', payment_intent: { status: 'succeeded', latest_charge: { refunded: false } }, ...extra });
  return { call, sessions, pay, tick: (s) => { clock += s; } };
}
const left = async (st, month) => (await availability(st.call, total, NOW)).months[month].slots;

test('shows Alexis’s numbers with no bookings', async () => {
  const st = fakeStripe();
  const a = await availability(st.call, total, NOW);
  assert.equal(a.months['2026-12'].slots, 1);
  assert.equal(a.months['2027-01'].slots, 3);
  assert.equal(a.months['2027-02'].slots, 4);
});

test('a checkout holds the slot, a payment keeps it, the month sells out', async () => {
  const st = fakeStripe();
  const r = await startCheckout(st.call, total, '2026-12', 'https://x', NOW);
  assert.match(r.url, /^https:\/\/checkout\.stripe\.com/);
  assert.equal(await left(st, '2026-12'), 0, 'held while paying');
  assert.deepEqual(await startCheckout(st.call, total, '2026-12', 'https://x', NOW), { error: 'full' });
  st.pay(st.sessions[0].id);
  assert.equal(await left(st, '2026-12'), 0, 'kept after payment');
  assert.deepEqual(await bookingStatus(st.call, st.sessions[0].id), { status: 'paid', month: 'December 2026' });
});

test('an abandoned checkout releases its slot when Stripe expires it, or at once if cancelled', async () => {
  const st = fakeStripe();
  await startCheckout(st.call, total, '2026-12', 'https://x', NOW);
  st.sessions[0].expires_at = nowSec - 1; // 30 minutes later
  assert.equal(await left(st, '2026-12'), 1);
  const st2 = fakeStripe();
  await startCheckout(st2.call, total, '2026-12', 'https://x', NOW);
  assert.equal(await release(st2.call, st2.sessions[0].id), true);
  assert.equal(await left(st2, '2026-12'), 1);
  assert.equal(await release(st2.call, 'not-a-session'), false);
});

test('two people racing for the last slot: only the first keeps it', async () => {
  const st = fakeStripe();
  // Both pass the first count before either session exists.
  const [a, b] = await Promise.all([
    startCheckout(st.call, total, '2026-12', 'https://x', NOW),
    startCheckout(st.call, total, '2026-12', 'https://x', NOW),
  ]);
  const won = [a, b].filter((r) => r.url).length;
  assert.equal(won, 1, JSON.stringify([a, b]));
  assert.equal(st.sessions.filter((s) => s.status === 'open').length, 1, 'the loser’s hold was cancelled');
  assert.equal(await left(st, '2026-12'), 0);
});

test('a full refund puts the slot back on sale, a partial one doesn’t', async () => {
  const st = fakeStripe();
  await startCheckout(st.call, total, '2027-01', 'https://x', NOW);
  await startCheckout(st.call, total, '2027-01', 'https://x', NOW);
  st.pay(st.sessions[0].id, { payment_intent: { status: 'succeeded', latest_charge: { refunded: true } } });
  st.pay(st.sessions[1].id, { payment_intent: { status: 'succeeded', latest_charge: { refunded: false, amount_refunded: 10000 } } });
  assert.equal(await left(st, '2027-01'), 2);
});

test('a delayed payment holds the slot until it fails', async () => {
  const st = fakeStripe();
  await startCheckout(st.call, total, '2026-12', 'https://x', NOW);
  st.pay(st.sessions[0].id, { payment_status: 'unpaid', payment_intent: { status: 'processing' } });
  assert.equal(await left(st, '2026-12'), 0);
  assert.deepEqual(await bookingStatus(st.call, st.sessions[0].id), { status: 'processing', month: 'December 2026' });
  st.sessions[0].payment_intent.status = 'requires_payment_method';
  assert.equal(await left(st, '2026-12'), 1);
});

test('the confirmation page never says “booked” without a paid session', async () => {
  const st = fakeStripe();
  assert.deepEqual(await bookingStatus(st.call, 'cs_test_999'), { status: 'unknown' });
  assert.deepEqual(await bookingStatus(st.call, '../../etc'), { status: 'unknown' });
  await startCheckout(st.call, total, '2027-01', 'https://x', NOW);
  assert.deepEqual(await bookingStatus(st.call, st.sessions[0].id), { status: 'unpaid' });
  // Sessions from Alexis's other Stripe sales are ignored
  st.sessions.push({ id: 'cs_test_77', created: nowSec, status: 'complete', payment_status: 'paid', metadata: {} });
  assert.deepEqual(await bookingStatus(st.call, 'cs_test_77'), { status: 'unknown' });
  assert.equal(await left(st, '2027-01'), 2);
});

test('months that are closed or out of range can’t be booked', async () => {
  const st = fakeStripe();
  assert.deepEqual(await startCheckout(st.call, () => 0, '2027-03', 'https://x', NOW), { error: 'closed' });
  assert.deepEqual(await startCheckout(st.call, total, '2026-11', 'https://x', NOW), { error: 'closed' });
  assert.deepEqual(await startCheckout(st.call, total, 'rubbish', 'https://x', NOW), { error: 'closed' });
  assert.equal(st.sessions.length, 0);
});
