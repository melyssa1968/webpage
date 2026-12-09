import test from 'node:test';
import assert from 'node:assert/strict';
import { createNotifier } from '../api/mozilla-visit.mjs';

test('only authorized Studio visits send an idempotent Mozilla alert to the demo host', async () => {
  const messages = [];
  const notify = createNotifier({
    MOZILLA_DEMO_NOTIFY_SECRET: 'test-secret', RESEND_API_KEY: 'test-mail',
    UNLOCK_VC_NOTIFICATION_FROM: 'demo@example.org', UNLOCK_VC_NOTIFICATION_TO: 'host@example.org',
  }, async (url, options) => {
    messages.push(options);
    return Response.json({ id: 'test' });
  });
  const entry = { id: crypto.randomUUID(), email: 'visitor@example.org' };
  const request = token => new Request('https://racepoint.ai/api/mozilla-visit', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify(entry),
  });
  assert.equal((await notify(request('wrong'))).status, 403);
  assert.equal(messages.length, 0);
  assert.equal((await notify(request('test-secret'))).status, 204);
  const message = JSON.parse(messages[0].body);
  assert.deepEqual(message.to, ['host@example.org']);
  assert.match(message.subject, /Mozilla/);
  assert.ok(message.text.includes(entry.email));
  assert.equal(messages[0].headers['Idempotency-Key'], 'mozilla-demo-' + entry.id);
});

test('Goalkeepers visits use their own alert label, demo link and delivery identifier', async () => {
  const messages = [];
  const notify = createNotifier({
    MOZILLA_DEMO_NOTIFY_SECRET: 'test', RESEND_API_KEY: 'test-mail',
    UNLOCK_VC_NOTIFICATION_FROM: 'demo@example.org', UNLOCK_VC_NOTIFICATION_TO: 'host@example.org',
  }, async (_, init) => { messages.push(init); return Response.json({ id: 'test' }); });
  const entry = { demo: 'goalkeepers', id: crypto.randomUUID(), email: 'visitor@example.org' };
  const request = data => new Request('https://racepoint.ai/api/mozilla-visit', {
    method: 'POST', headers: { Authorization: 'Bearer test' }, body: JSON.stringify(data),
  });
  assert.equal((await notify(request({ ...entry, demo: 'unknown' }))).status, 400);
  assert.equal((await notify(request(entry))).status, 204);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].headers['Idempotency-Key'], 'goalkeepers-demo-' + entry.id);
  const message = JSON.parse(messages[0].body);
  assert.equal(message.subject, 'Goalkeepers demo visit');
  assert.ok(message.text.includes('https://bloomenginedemos.racepoint.ai/demos/goalkeepers/'));
});
