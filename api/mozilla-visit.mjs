import { timingSafeEqual } from 'node:crypto';

const demos = new Map([
  ['connective-impact', { label: 'Opportunity Collaboration OC2027', path: 'ocimpact' }],
  ['mozilla', { label: 'Mozilla Foundation', path: 'mozilla-foundation' }],
  ['goalkeepers', { label: 'Goalkeepers', path: 'goalkeepers' }],
]);
const reply = status => new Response(null, { status, headers: { 'Cache-Control': 'private, no-store' } });

export function createNotifier(env = process.env, send = fetch) {
  return async function notify(request) {
    if (request.method !== 'POST') return reply(405);
    if (!env.MOZILLA_DEMO_NOTIFY_SECRET) return reply(503);
    const expected = Buffer.from('Bearer ' + env.MOZILLA_DEMO_NOTIFY_SECRET);
    const supplied = Buffer.from(request.headers.get('Authorization') || '');
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return reply(403);
    if (!env.RESEND_API_KEY || !env.UNLOCK_VC_NOTIFICATION_TO || !env.UNLOCK_VC_NOTIFICATION_FROM) return reply(503);

    const entry = await request.json().catch(() => null);
    if (typeof entry?.email !== 'string' || entry.email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entry.email) ||
        !/^[a-f0-9-]{36}$/.test(entry.id)) return reply(400);
    const slug = entry.demo ?? 'mozilla';
    const demo = demos.get(slug);
    if (!demo) return reply(400);
    const demoUrl = 'https://bloomenginedemos.racepoint.ai/demos/' + demo.path + '/';
    try {
      const result = await send('https://api.resend.com/emails', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: 'Bearer ' + env.RESEND_API_KEY,
          'Content-Type': 'application/json',
          'Idempotency-Key': slug + '-demo-' + entry.id,
        },
        body: JSON.stringify({
          from: env.UNLOCK_VC_NOTIFICATION_FROM,
          to: [env.UNLOCK_VC_NOTIFICATION_TO],
          subject: demo.label + ' demo visit',
          text: `A visitor entered the ${demo.label} demo with the email address ${entry.email}.\n\n${demoUrl}\n\nThe visitor supplied this address.`,
        }),
      });
      return reply(result.ok && (await result.json()).id ? 204 : 503);
    } catch {
      return reply(503);
    }
  };
}

export default { fetch: createNotifier() };
