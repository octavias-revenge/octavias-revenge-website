// Run: node --test "tests/*.test.js"
const test = require('node:test');
const assert = require('node:assert');
const a = require('../src/assets/availability.js');
const data = { default_slots: 4, months: { '2026-12': { slots: 1 }, '2027-01': { slots: 3 } } };
const show = (v) => v.cards.map((c) => `${c.name}: ${a.slotText(c.slots)}`);

test('December 2026: the numbers Alexis asked for', () => {
  const v = a.view(data, new Date('2026-12-08T12:00Z'), true);
  assert.deepEqual(show(v), ['December: 1 slot remaining', 'January: 3 slots remaining']);
  assert.equal(`${v.headline.name} availability: ${a.slotText(v.headline.slots, 'audit slot')}`, 'January availability: 3 audit slots remaining');
});
test('rolls forward by itself, in UK time', () => {
  assert.deepEqual(show(a.view(data, new Date('2027-01-15T12:00Z'), true)), ['January: 3 slots remaining', 'February: 4 slots remaining']);
  assert.equal(a.monthKeys(new Date('2027-06-30T23:30Z'), 1)[0], '2027-07');
});
test('a full month points to the next one', () => {
  const v = a.view({ default_slots: 4, months: { '2026-12': { slots: 0 }, '2027-01': { slots: 0 } } }, new Date('2026-12-08'), true);
  assert.deepEqual(show(v), ['December: Fully booked', 'January: Fully booked', 'February: 4 slots remaining']);
  assert.equal(v.next.name, 'February');
  assert.equal(v.headline.name, 'February');
});
test('a full month never points backwards when something later is open', () => {
  const v = a.view({ default_slots: 4, months: { '2026-12': { slots: 1 }, '2027-01': { slots: 0 } } }, new Date('2026-12-08'), true);
  assert.deepEqual(show(v), ['December: 1 slot remaining', 'January: Fully booked', 'February: 4 slots remaining']);
  assert.equal(v.cards[1].next.name, 'February');
  assert.equal(v.headline.name, 'February');
});
test('live answers are checked before they are shown', () => {
  const ok = { months: { '2026-12': { slots: 0, url: '' }, '2027-01': { slots: 2, url: 'https://buy.stripe.com/x' } } };
  assert.equal(a.check(ok), ok);
  for (const bad of [null, {}, { months: null }, { months: { x: { slots: 1 } } }, { months: { '2027-01': { slots: -1 } } }, { months: { '2027-01': { slots: 1.5, url: 'https://a' } } }, ]) assert.throws(() => a.check(bad));
});
test('nothing available', () => {
  const v = a.view({ default_slots: null, months: { '2026-12': { slots: 0 } } }, new Date('2026-12-08'));
  assert.equal(v.next, null);
  assert.equal(v.headline, null);
});

