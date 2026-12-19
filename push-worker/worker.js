// Daily Planner push sender: a tiny Cloudflare Worker. No dependencies, no build step.
// The app tells it WHEN to notify (a list of times + messages). A cron trigger wakes this Worker
// every 10 minutes and it sends any notification that has become due, using standard Web Push.
//
// Secrets (set in the Cloudflare dashboard): VAPID_PUBLIC, VAPID_PRIVATE.  Binding: KV namespace "PLANNER".
// Optional variable: CONTACT (an email, shown to the push service; default is a placeholder).

const enc = new TextEncoder();
const b64u = {
  enc: (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0)),
};
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; a.forEach((x) => { o.set(x, p); p += x.length; }); return o; };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'content-type': 'application/json' } });

// ---------- VAPID (identifies this server to Apple/Google/Mozilla push services) ----------
async function vapidHeader(env, endpoint) {
  const pub = b64u.dec(env.VAPID_PUBLIC);
  const key = await crypto.subtle.importKey('jwk', {
    kty: 'EC', crv: 'P-256', x: b64u.enc(pub.slice(1, 33)), y: b64u.enc(pub.slice(33, 65)), d: env.VAPID_PRIVATE,
  }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64u.enc(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u.enc(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:' + (env.CONTACT || 'planner@example.com'),
  })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head + '.' + body));
  return 'vapid t=' + head + '.' + body + '.' + b64u.enc(sig) + ', k=' + env.VAPID_PUBLIC;
}

// ---------- Payload encryption (RFC 8291, aes128gcm) ----------
async function hkdf(salt, ikm, info, bytes) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, bytes * 8));
}
async function encrypt(sub, text) {
  const uaPub = b64u.dec(sub.keys.p256dh), auth = b64u.dec(sub.keys.auth);
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(auth, secret, cat(enc.encode('WebPush: info\0'), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, cat(enc.encode(text), new Uint8Array([2])));
  return cat(salt, new Uint8Array([0, 0, 0x10, 0]), new Uint8Array([65]), asPub, new Uint8Array(data));
}
// Returns 'ok', 'gone' (subscription dead: delete it) or 'fail'.
async function push(env, sub, payload) {
  try {
    const res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: { 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '3600', urgency: 'normal', authorization: await vapidHeader(env, sub.endpoint) },
      body: await encrypt(sub, JSON.stringify(payload)),
    });
    if (res.status === 404 || res.status === 410) return 'gone';
    return res.ok ? 'ok' : 'fail';
  } catch (e) { return 'fail'; }
}

// ---------- Helpers ----------
const sha = async (s) => b64u.enc(await crypto.subtle.digest('SHA-256', enc.encode(s))).slice(0, 24);
const rid = () => b64u.enc(crypto.getRandomValues(new Uint8Array(18)));
// Local time in the phone's own time zone (sent by the app), so quiet hours follow the person, not the server.
// Falls back to Winnipeg (Central time, with daylight saving) when the phone sent nothing usable.
const DEFAULT_TZ = 'America/Winnipeg';
const okTz = (tz) => { if (typeof tz !== 'string' || !tz || tz === 'UTC' || tz === 'Etc/Unknown') return false; try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch (e) { return false; } };
const fmt = (tz) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
function local(ms, tz) {
  const p = fmt(okTz(tz) ? tz : DEFAULT_TZ).formatToParts(new Date(ms));
  const g = (t) => p.find((x) => x.type === t).value;
  return { day: g('year') + '-' + g('month') + '-' + g('day'), min: +g('hour') * 60 + +g('minute') };
}
const inQuiet = (set, l) => {
  if (!set.quietOn) return false;
  const a = set.quietStart, b = set.quietEnd; // minutes after midnight
  return a > b ? (l.min >= a || l.min < b) : (l.min >= a && l.min < b);
};
const DEF = { quietOn: true, quietStart: 22 * 60 + 30, quietEnd: 7 * 60, cap: 4, tz: DEFAULT_TZ };
const clean = (s) => { const o = { ...DEF, ...Object.fromEntries(Object.entries(s || {}).filter(([k]) => k in DEF)) }; if (!okTz(o.tz)) o.tz = DEFAULT_TZ; return o; };
async function auth(env, body) {
  if (!body || !body.id || !body.token) return null;
  const rec = await env.PLANNER.get('s:' + body.id, 'json');
  return rec && rec.token === body.token ? rec : null;
}

// ---------- HTTP endpoints (called by the app) ----------
async function handle(req, env) {
  const url = new URL(req.url), path = url.pathname;
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (path === '/' ) return json({ ok: true, name: 'daily-planner-push' });
  if (path === '/vapid') return json({ key: env.VAPID_PUBLIC });
  if (req.method !== 'POST') return json({ error: 'not found' }, 404);
  let body; try { body = await req.json(); } catch (e) { return json({ error: 'bad json' }, 400); }

  if (path === '/subscribe') {
    const sub = body.subscription;
    if (!sub || !sub.endpoint || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) return json({ error: 'bad subscription' }, 400);
    const id = await sha(sub.endpoint);
    const old = await env.PLANNER.get('s:' + id, 'json');
    const rec = { id, token: old ? old.token : rid(), sub, settings: clean(body.settings), items: old ? old.items : [], sent: old ? old.sent : {}, count: old ? old.count : { day: '', n: 0 } };
    await env.PLANNER.put('s:' + id, JSON.stringify(rec));
    return json({ id, token: rec.token });
  }
  const rec = await auth(env, body);
  if (!rec) return json({ error: 'unknown subscription' }, 401);

  if (path === '/sync') {
    // items: [{k: unique key, t: send time (ms), title, body}] -- the app decides what and when.
    // u = stop trying after this time, e = 1 for the morning/evening summaries (they ignore the daily cap).
    const items = (Array.isArray(body.items) ? body.items : []).slice(0, 150)
      .filter((i) => i && i.k && Number.isFinite(i.t)).map((i) => ({ k: String(i.k).slice(0, 80), t: i.t, u: Number.isFinite(i.u) ? i.u : 0, e: i.e ? 1 : 0, title: String(i.title || 'Daily Planner').slice(0, 80), body: String(i.body || '').slice(0, 240) }));
    const settings = clean(body.settings);
    // Skip the KV write when nothing changed (the app re-syncs every time it comes to the front; free plan allows 1,000 writes a day).
    if (JSON.stringify(items) !== JSON.stringify(rec.items) || JSON.stringify(settings) !== JSON.stringify(rec.settings)) {
      const fresh = (await env.PLANNER.get('s:' + rec.id, 'json')) || rec; // keep whatever the cron just recorded as sent
      fresh.items = items; fresh.settings = settings;
      await env.PLANNER.put('s:' + rec.id, JSON.stringify(fresh));
      rec.sent = fresh.sent;
    }
    // sent: what was already delivered, so the app does not show the same reminder again.
    return json({ ok: true, items: items.length, sent: Object.keys(rec.sent || {}) });
  }
  if (path === '/unsubscribe') { await env.PLANNER.delete('s:' + rec.id); return json({ ok: true }); }
  if (path === '/test') {
    const r = await push(env, rec.sub, { title: 'Daily Planner', body: 'Push works. This came from your own server.', tag: 'test' });
    if (r === 'gone') await env.PLANNER.delete('s:' + rec.id);
    return json({ result: r });
  }
  return json({ error: 'not found' }, 404);
}

// ---------- Cron: send whatever has come due ----------
const GRACE = 12 * 3600000; // a notification held back by quiet hours may still go out up to 12 h late
async function sendDue(env) {
  const now = Date.now();
  let cursor, keys = [];
  do { const l = await env.PLANNER.list({ prefix: 's:', cursor }); keys.push(...l.keys); cursor = l.list_complete ? null : l.cursor; } while (cursor);
  for (const { name } of keys) {
    const rec = await env.PLANNER.get(name, 'json');
    if (!rec) continue;
    const set = rec.settings, l = local(now, set.tz);
    let dirty = false;
    if (rec.count.day !== l.day) { rec.count = { day: l.day, n: 0 }; dirty = true; }
    // Forget old bookkeeping.
    const keep = rec.items.filter((i) => now - i.t < GRACE * 2);
    if (keep.length !== rec.items.length) { rec.items = keep; dirty = true; }
    for (const k of Object.keys(rec.sent)) if (now - rec.sent[k] > 3 * 86400000) { delete rec.sent[k]; dirty = true; }
    // Anything that fell in quiet hours, or ran past its own "give up" time, is dropped for good (never a stale reminder).
    for (const i of rec.items) {
      if (rec.sent[i.k] || i.t > now) continue;
      if ((i.u && now > i.u) || inQuiet(set, local(i.t, set.tz))) { rec.sent[i.k] = now; dirty = true; }
    }
    const due = rec.items.filter((i) => i.t <= now && !rec.sent[i.k]);
    let dead = false;
    if (due.length && !inQuiet(set, l)) {
      // Anything that is too old is dropped; the rest goes out oldest first, until the daily cap.
      const fresh = due.filter((i) => now - i.t <= GRACE).sort((a, b) => a.t - b.t);
      due.filter((i) => now - i.t > GRACE).forEach((i) => { rec.sent[i.k] = now; });
      let list = fresh;
      if (list.filter((i) => !i.e).length > 2) { // several at once: one combined notification
        const k = 'combo|' + now;
        const plain = list.filter((i) => !i.e);
        plain.forEach((i) => { rec.sent[i.k] = now; });
        list = list.filter((i) => i.e).concat([{ k, title: plain.length + ' reminders', body: plain.slice(0, 4).map((i) => i.title).join('\n') }]);
      }
      for (const i of list) {
        rec.sent[i.k] = now; dirty = true;
        if (rec.count.n >= set.cap && !i.e) continue; // summaries ignore the cap
        const r = await push(env, rec.sub, { title: i.title, body: i.body, tag: i.k, url: './#today' });
        if (r === 'gone') { dead = true; break; }
        if (r === 'ok') rec.count.n++;
        else delete rec.sent[i.k]; // try again next run
      }
    } else if (due.length) {
      // Quiet hours: items that fell inside quiet time are skipped for good once the window is over by more than GRACE (handled above).
    }
    if (dead) await env.PLANNER.delete(name);
    else if (dirty) {
      // The app may have synced while we were sending: re-read, and write back only what the cron owns (sent and count).
      const cur = (await env.PLANNER.get(name, 'json')) || rec;
      cur.sent = Object.assign(cur.sent || {}, rec.sent); cur.count = rec.count;
      for (const k of Object.keys(cur.sent)) if (now - cur.sent[k] > 3 * 86400000) delete cur.sent[k];
      await env.PLANNER.put(name, JSON.stringify(cur));
    }
  }
}

export default {
  fetch: (req, env) => handle(req, env).catch((e) => json({ error: String(e && e.message || e) }, 500)),
  scheduled: (evt, env, ctx) => ctx.waitUntil(sendDue(env)),
};
