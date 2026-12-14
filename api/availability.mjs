// GET /api/availability: audit slots left per month, for the page.
import { allocations, availability, stripe } from '../lib/booking.mjs';

export async function GET() {
  try {
    const data = await availability(stripe(process.env.STRIPE_SECRET_KEY), allocations());
    return Response.json(data, { headers: { 'Cache-Control': 'public, max-age=15, s-maxage=15' } });
  } catch (e) {
    console.error('availability', e.message);
    return Response.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
