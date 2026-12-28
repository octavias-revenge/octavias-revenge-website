// Which months to show, and how many audit slots are left. Kept apart from the page so it can be tested.
(function (root) {
  const SHOW_THIS_MONTH = 2; // the current month never advertises more than this, even when more are free
  const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function monthKeys(now, count) {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: 'numeric' }).formatToParts(now);
    let y = Number(p.find((x) => x.type === 'year').value), m = Number(p.find((x) => x.type === 'month').value);
    return Array.from({ length: count }, () => {
      const key = `${y}-${String(m).padStart(2, '0')}`;
      if (++m > 12) { m = 1; y += 1; }
      return key;
    });
  }

  function slotText(n, noun) {
    return n > 0 ? `${n} ${noun || 'slot'}${n === 1 ? '' : 's'} available` : 'Fully booked';
  }

  // data: { default_slots: number|null, months: { "2027-01": { slots, url } } }
  function view(data, now, demo = false) {
    const offered = monthKeys(now, 12).map((key, i) => {
      const own = data.months[key];
      const slots = own ? own.slots : demo ? data.default_slots : null;
      if (slots === null || slots === undefined) return null;
      return { key, name: NAMES[Number(key.slice(5)) - 1], year: key.slice(0, 4), slots: Math.max(0, i === 0 ? Math.min(slots, SHOW_THIS_MONTH) : slots), url: (own && own.url) || '', position: i };
    }).filter(Boolean);
    const cards = offered.filter((m) => m.position < 2);
    const open = offered.filter((m) => m.slots > 0);
    const after = (key) => open.find((m) => m.key > key) || null;
    // A full month with nothing open after it on show brings in the next open month.
    for (const card of [...cards]) {
      const later = after(card.key);
      if (!card.slots && later && !cards.includes(later)) cards.push(later);
    }
    const next = open[0] || null;
    cards.forEach((c) => { c.next = c.slots ? null : after(c.key); });
    // The line under the hero button leads with the following month, then whatever is open after it.
    const following = offered.find((m) => m.position === 1);
    const headline = following ? (following.slots > 0 ? following : after(following.key)) : next;
    return { cards, next, headline };
  }

  // Checks a live answer before showing it: a wrong number is worse than none.
  function check(data) {
    if (!data || typeof data.months !== 'object' || data.months === null || Array.isArray(data.months)) throw new Error('bad availability');
    for (const [key, m] of Object.entries(data.months)) {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key) || !m || !Number.isInteger(m.slots) || m.slots < 0) throw new Error('bad month');
    }
    return data;
  }

  const api = { view, slotText, monthKeys, check };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OstrichSlots = api;
})(typeof window === 'object' ? window : globalThis);
