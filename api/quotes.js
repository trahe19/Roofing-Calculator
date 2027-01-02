/* Quotes, one list per person. Everyone can read every list and change only their own. */
import { PEOPLE, whoIs, fromHere, db, rows, reply } from "./_team.js";

const okId = id => typeof id === "string" && /^[a-z0-9]{1,32}$/i.test(id);
const time = t => Math.round(Math.min(Number(t) || 0, Date.now() + 60000));   // a phone with a wrong clock can't win forever
const pack = q => ({ id: q.id, job: String(q.job || "").slice(0, 300), notes: String(q.notes || "").slice(0, 5000), margin: q.margin, show: q.show, m: q.m, items: Array.isArray(q.items) ? q.items.slice(0, 100) : [], at: time(q.at) });
const failed = e => { console.error(e); return reply({ error: e.kind === "setup" ? "setup" : "down" }, 502); };

export async function GET(request) {
  const me = whoIs(request);
  if (!me) return reply({ error: "signin" }, 401);
  try {
    const all = await rows("quick_quote_quotes?select=person,data&gone=is.false&order=person,id");
    return reply({ me, people: PEOPLE.map(name => ({ name, quotes: all.filter(r => r.person === name).map(r => r.data) })) });
  } catch (e) { return failed(e); }
}

export async function POST(request) {
  const me = whoIs(request);
  if (!me) return reply({ error: "signin" }, 401);
  if (!fromHere(request)) return reply({ error: "origin" }, 403);
  let body;
  try { body = await request.json(); } catch (e) { return reply({ error: "json" }, 400); }
  // A page opened as one person must not save into another person's list after someone switched.
  if (body?.as !== me) return reply({ error: "switched", me }, 409);
  const list = x => (Array.isArray(x) ? x : []).filter(q => okId(q?.id)).slice(0, 100), changes = new Map();
  for (const q of list(body.set).map(pack)) if (JSON.stringify(q).length < 60000) changes.set(q.id, { person: me, id: q.id, at: q.at, gone: false, data: q });
  for (const q of list(body.del)) changes.set(q.id, { person: me, id: q.id, at: time(q.at), gone: true, data: null });
  try {
    // A rule in the table keeps the row it has when that one is newer.
    if (changes.size) await db("quick_quote_quotes?on_conflict=person,id", { method: "POST", body: [...changes.values()], prefer: "resolution=merge-duplicates,return=minimal" });
    const mine = await rows(`quick_quote_quotes?select=id,gone,data&person=eq.${me}&order=id`);
    return reply({ me, mine: mine.filter(r => !r.gone).map(r => r.data), gone: mine.filter(r => r.gone).map(r => r.id) });
  } catch (e) { return failed(e); }
}
