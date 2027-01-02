import { PEOPLE, DAYS, missing, rightPassword, makeSession, fromHere, db } from "./_team.js";

const back = (to, cookies = []) => {
  const headers = new Headers({ Location: to, "Cache-Control": "no-store" });
  cookies.forEach(c => headers.append("Set-Cookie", c));
  return new Response(null, { status: 303, headers });
};

/* Counts tries while Supabase can't, so people can still open the prices during an outage. */
const local = new Map();
async function countTries(ip) {
  try { return (await db("rpc/quick_quote_try", { method: "POST", body: { who: ip } })).data; }
  catch (e) {
    console.error(e);
    const now = Date.now(), t = local.get(ip);
    if (local.size > 5000) local.clear();
    const n = t && t.until > now ? t.n + 1 : 1;
    local.set(ip, { n, until: n > 1 ? t.until : now + 900000 });
    return n;
  }
}

export async function POST(request) {
  if (missing().length) return back("/");
  if (!fromHere(request)) return back("/");
  const form = new URLSearchParams(await request.text()), name = form.get("name") || "";
  if (!PEOPLE.includes(name)) return back("/?e=name");
  const n = `&n=${name}`, ip = request.headers.get("x-real-ip") || "unknown";
  if (await countTries(ip) > 15) return back("/?e=wait" + n);
  if (!rightPassword(form.get("password"))) return back("/?e=wrong" + n);
  local.delete(ip);
  await db(`quick_quote_tries?ip=eq.${encodeURIComponent(ip)}`, { method: "DELETE" }).catch(() => {});
  const rest = `Path=/; Max-Age=${DAYS * 86400}; Secure; SameSite=Lax`;
  return back("/", [`qq_session=${makeSession(name)}; HttpOnly; ${rest}`, `qq_name=${name}; ${rest}`]);
}
