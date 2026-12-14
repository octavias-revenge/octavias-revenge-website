// POST /api/release {"session_id": "cs_..."}: someone cancelled at Stripe, so free their slot now rather than in 30 minutes.
import { release, stripe } from '../lib/booking.mjs';

export async function POST(request) {
  try {
    const { session_id: id } = await request.json();
    return Response.json({ released: await release(stripe(process.env.STRIPE_SECRET_KEY), id) });
  } catch (e) {
    return Response.json({ released: false }, { status: 400 });
  }
}
