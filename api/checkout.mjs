// POST /api/checkout (form field "month", e.g. 2027-01): holds a slot and sends the visitor to Stripe.
import { allocations, startCheckout, stripe } from '../lib/booking.mjs';

const site = () => (process.env.SITE_URL || 'https://www.octaviasrevenge.co.uk').replace(/\/$/, '');
const back = (why) => Response.redirect(`${site()}/?booking=${why}#book`, 303);

export async function POST(request) {
  let month = '';
  try { month = String((await request.formData()).get('month') || ''); } catch (e) { /* falls through */ }
  try {
    const result = await startCheckout(stripe(process.env.STRIPE_SECRET_KEY), allocations(), month, site());
    return result.url ? Response.redirect(result.url, 303) : back(result.error);
  } catch (e) {
    console.error('checkout', e.message);
    return back('error');
  }
}

export function GET() {
  return back('error');
}
