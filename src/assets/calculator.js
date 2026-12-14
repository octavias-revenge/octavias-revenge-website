// The Ostrich Savings Calculator: the sums, kept apart from the page so they can be tested.
// Nothing typed in is stored or sent anywhere.
(function (root) {
  const FEE = 750;

  function money(n) {
    const pence = Math.round(n * 100) / 100;
    return new Intl.NumberFormat('en-GB', {
      style: 'currency', currency: 'GBP',
      minimumFractionDigits: Number.isInteger(pence) ? 0 : 2, maximumFractionDigits: 2,
    }).format(pence);
  }

  // Returns a number, or null when the text isn't a valid amount.
  function parseSpend(text) {
    const t = String(text).replace(/[£,\s]/g, '');
    if (!/^(\d+\.?\d*|\.\d+)$/.test(t)) return null;
    const n = Number(t);
    return Number.isFinite(n) && n >= 0 && n <= 1000000 ? n : null;
  }

  function parseCut(text) {
    const t = String(text).replace(/[%\s]/g, '');
    if (!/^\d+$/.test(t)) return null;
    const n = Number(t);
    return n <= 30 ? n : null;
  }

  function calculate(monthly, percent) {
    const annual = monthly * 12;
    const monthlySaving = (monthly * percent) / 100;
    const saving = monthlySaving * 12;
    return {
      annual, saving, after: annual - saving, net: saving - FEE,
      payback: monthlySaving > 0 ? FEE / monthlySaving : null,
    };
  }

  function netText(net) {
    return net < 0 ? money(-net) + ' short of recovering the audit fee in year one' : money(net);
  }

  function paybackText(months) {
    if (months === null) return 'No payback under this scenario';
    let m = Math.round(months * 10) / 10;
    if (months > 12 && m <= 12) m = 12.1; // never round down into looking like first-year recovery
    if (m < 0.1) return 'Less than 0.1 months';
    return m.toLocaleString('en-GB') + (m === 1 ? ' month' : ' months');
  }

  const api = { money, parseSpend, parseCut, calculate, netText, paybackText };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OstrichCalc = api;
})(typeof window === 'object' ? window : globalThis);
