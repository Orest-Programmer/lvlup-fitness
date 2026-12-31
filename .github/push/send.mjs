// LVL UP phone reminders. Runs from .github/workflows/remind.yml.
// The secret LVLUP_PUSH is the code copied from the app (Програма → Нагадування на телефон).
// The phone builds the text itself from its own data; here we only decide what is due now.
import * as webpush from 'web-push';
const raw = (process.env.LVLUP_PUSH || '').trim();
if (!raw) { console.log('LVLUP_PUSH secret is not set yet: nothing to send.'); process.exit(0); }
let c;
try { c = JSON.parse(Buffer.from(raw, 'base64').toString('utf8')); }
catch { console.error('LVLUP_PUSH is not a code from the app. Copy it again in the app.'); process.exit(1); }
webpush.setVapidDetails(/^https:|^mailto:/.test(c.subj || '') ? c.subj : 'https://github.com', c.pub, c.priv);
const tz = c.tz || 'Europe/Kyiv';
const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23', weekday: 'short' })
  .formatToParts(new Date()).map(p => [p.type, p.value]));
const hour = +parts.hour, dow = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(parts.weekday);
const r = c.r || {}, kinds = [];
const manual = (process.env.KIND || '').trim();
if (manual) kinds.push(manual);
else {
  if (r.train != null && hour === r.train && (c.days || []).includes(dow)) kinds.push('train');
  if (r.food != null && hour === r.food) kinds.push('food');
  if (r.weigh != null && hour === r.weigh && dow === 0) kinds.push('weigh');
}
if (!kinds.length) { console.log(`${tz}: ${hour}:xx, weekday ${dow}. Nothing due this hour.`); process.exit(0); }
for (const k of kinds) {
  try {
    const res = await webpush.sendNotification(c.sub, JSON.stringify({ k }), { TTL: 3 * 3600, urgency: 'normal' });
    console.log(`sent "${k}": HTTP ${res.statusCode}`);
  } catch (e) {
    console.error(`failed "${k}": HTTP ${e.statusCode || '?'} ${e.body || e.message || ''}`);
    if (e.statusCode === 404 || e.statusCode === 410) console.error('The phone subscription has expired. In the app turn reminders on again and update the LVLUP_PUSH secret.');
    process.exitCode = 1;
  }
}
