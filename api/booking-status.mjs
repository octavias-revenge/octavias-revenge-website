// GET /api/booking-status?session_id=cs_...: lets the confirmation page check the payment really went through.
import { bookingStatus, stripe } from '../lib/booking.mjs';

export async function GET(request) {
  const id = new URL(request.url).searchParams.get('session_id');
  try {
    return Response.json(await bookingStatus(stripe(process.env.STRIPE_SECRET_KEY), id), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('booking-status', e.message);
    return Response.json({ status: 'error' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
