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
