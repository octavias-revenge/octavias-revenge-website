// Run: node --test "tests/*.test.js"     The first block is the acceptance table from Alexis's brief.
const test = require('node:test');
const assert = require('node:assert');
const c = require('../src/assets/calculator.js');

const cases = [
  // monthly, %, annual saving, net after fee, payback
  [1500, 10, '£1,800', '£1,050', '5 months'],
  [500, 10, '£600', '£150 short of recovering the audit fee in year one', '15 months'],
  [1000, 0, '£0', '£750 short of recovering the audit fee in year one', 'No payback under this scenario'],
  [0, 10, '£0', '£750 short of recovering the audit fee in year one', 'No payback under this scenario'],
];
for (const [m, r, saving, net, payback] of cases) {
  test(`brief: £${m} at ${r}%`, () => {
    const x = c.calculate(m, r);
    assert.equal(c.money(x.saving), saving);
    assert.equal(c.netText(x.net), net);
    assert.equal(c.paybackText(x.payback), payback);
  });
}
test('brief: example display', () => {
  const x = c.calculate(1500, 10);
  assert.equal(c.money(x.annual), '£18,000');
  assert.equal(c.money(x.after), '£16,200');
});
test('accepted and rejected input', () => {
  for (const [t, v] of [['1,500', 1500], ['£2 000', 2000], ['0', 0], ['1000000', 1000000], ['99.50', 99.5]]) assert.equal(c.parseSpend(t), v);
  for (const t of ['', '-5', 'abc', '1000001', 'Infinity', '1e9', '1.2.3']) assert.equal(c.parseSpend(t), null, t);
  for (const [t, v] of [['0', 0], ['30', 30], ['12%', 12]]) assert.equal(c.parseCut(t), v);
  for (const t of ['', '31', '-1', '2.5', 'x']) assert.equal(c.parseCut(t), null, t);
});
test('pence, singulars and the 12-month edge', () => {
  assert.equal(c.money(1234.5), '£1,234.50');
  assert.equal(c.paybackText(1), '1 month');
  assert.equal(c.paybackText(1.5), '1.5 months');
  assert.equal(c.paybackText(12.03), '12.1 months');
  assert.equal(c.paybackText(0.0025), 'Less than 0.1 months');
});
