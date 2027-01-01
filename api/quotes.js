/* Quotes, one list per person. Everyone can read every list and change only their own. */
import { PEOPLE, whoIs, fromHere, redis, reply } from "./_team.js";

const key = name => `qq:quotes:${name}`;
const live = list => list.map(s => JSON.parse(s)).filter(q => !q.gone);
const okId = id => typeof id === "string" && /^[a-z0-9]{1,32}$/i.test(id);
const time = t => Math.min(Number(t) || 0, Date.now() + 60000);   // a phone with a wrong clock can't win forever
const pack = q => ({ id: q.id, job: String(q.job || "").slice(0, 300), notes: String(q.notes || "").slice(0, 5000), margin: q.margin, show: q.show, m: q.m, items: Array.isArray(q.items) ? q.items.slice(0, 100) : [], at: time(q.at) });

export async function GET(request) {
  const me = whoIs(request);
  if (!me) return reply({ error: "signin" }, 401);
  try {
    const lists = await redis(...PEOPLE.map(n => ["HVALS", key(n)]));
    return reply({ me, people: PEOPLE.map((name, i) => ({ name, quotes: live(lists[i]) })) });
  } catch (e) { console.error(e); return reply({ error: "storage" }, 502); }
}

export async function POST(request) {
  const me = whoIs(request);
  if (!me) return reply({ error: "signin" }, 401);
  if (!fromHere(request)) return reply({ error: "origin" }, 403);
  let body;
  try { body = await request.json(); } catch (e) { return reply({ error: "json" }, 400); }
  // A page opened as one person must not save into another person's list after someone switched.
  if (body?.as !== me) return reply({ error: "switched", me }, 409);
  const changes = [
    ...(Array.isArray(body.set) ? body.set : []).filter(q => okId(q?.id)).map(pack),
    ...(Array.isArray(body.del) ? body.del : []).filter(q => okId(q?.id)).map(q => ({ id: q.id, at: time(q.at), gone: 1 })),
  ].slice(0, 200).filter(q => JSON.stringify(q).length < 60000);
  try {
    if (changes.length) {
      const [old] = await redis(["HMGET", key(me), ...changes.map(q => q.id)]);
      const newer = changes.filter((q, i) => !old[i] || JSON.parse(old[i]).at <= q.at);   // the latest edit wins
      if (newer.length) await redis(["HSET", key(me), ...newer.flatMap(q => [q.id, JSON.stringify(q)])]);
    }
    const [mine] = await redis(["HVALS", key(me)]);
    return reply({ me, mine: live(mine), gone: mine.map(s => JSON.parse(s)).filter(q => q.gone).map(q => q.id) });
  } catch (e) { console.error(e); return reply({ error: "storage" }, 502); }
}
