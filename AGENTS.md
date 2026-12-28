# Instructions for Codex: Octavia’s Revenge website

You are helping **Alexis Drake**, who owns Octavia’s Revenge, change her website by asking in plain English. She is not a developer. Explain what you changed in one or two plain sentences, with no code or jargon, and tell her to check the preview link before she clicks Merge.

## Where things are

| To change | Edit this file |
|---|---|
| Audit slots per month (the current month shows 2 at most) | `content/availability.json` |
| Words on the main page (hero, sections, testimonials, booking panel) | `content/home.html` |
| FAQs | `content/site.json`, the `faqs` list |
| Articles (Insights) | `content/articles/<slug>.html` and the list in `content/articles.json` |
| Privacy, Cookie and Terms pages | `content/policies/*.html` |
| Pictures | `src/assets/` (testimonial photos in `src/assets/trust/`, article covers in `src/assets/articles/`) |
| Colours and layout | `src/assets/site.css` |

`build.py` turns these into the website in `dist/`. Never edit `dist/` or `vercel.json` by hand: `build.py` writes them.

## Common requests

**“Change December to 2 slots”**: in `content/availability.json`, set `"2026-12": {"slots": 2}`. The number is the month’s total. The current month never shows more than 2 available, even if more are free, and past months disappear by themselves. The website subtracts Stripe bookings by itself, so if one December audit is already paid and she wants one more, the total becomes 2. Months not listed use `default_slots`. Never change slots for a month in the past.

**“Add a testimonial”**: copy one `<li>` inside `<ul class="clients__track">` in `content/home.html`. Use her exact wording, with curly quotes “like this”. Save the photo as a square `.webp` about 300 × 300 pixels in `src/assets/trust/`. If there is no photo, use `<span class="face" aria-hidden="true">AB</span>` with the person’s initials. Testimonials must be real and approved by the person quoted. Never write or improve one.

**“Add an article”**: add `content/articles/<slug>.html` (paragraphs `<p>`, headings `<h2>`/`<h3>`, links `<a>`), add its cover to `src/assets/articles/<slug>.webp`, and add an entry at the top of `content/articles.json` with the same fields as the others. Slugs are lower-case words joined by hyphens. Never change an existing article’s slug, because that breaks links people have saved.

**Removing an article**: also add its old address to `REDIRECTS` in `build.py`, pointing to `/insights/`.

## Rules

- Keep her voice: British English, plain, dry wit. Don’t add marketing claims, statistics, guarantees or savings figures she hasn’t given you.
- The price is £750, not VAT registered. Don’t change prices unless she asks in so many words.
- Don’t touch `lib/`, `api/`, `src/assets/calculator.js` or `src/assets/availability.js` (payments, slot counting and the calculator) unless she specifically asks and understands it’s a change to how booking works. Suggest she asks Zach instead.
- Before finishing, run `python3 build.py` and `node --test tests/*.test.js tests/*.test.mjs`, and only offer the change if both succeed.
- Keep pages readable on phones: no wide tables or fixed widths.
- Never put Stripe keys, passwords or customers’ personal details in any file.
