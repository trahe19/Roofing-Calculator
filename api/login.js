import { PEOPLE, DAYS, missing, rightPassword, makeSession, fromHere, redis } from "./_team.js";

const back = (to, cookies = []) => {
  const headers = new Headers({ Location: to, "Cache-Control": "no-store" });
  cookies.forEach(c => headers.append("Set-Cookie", c));
  return new Response(null, { status: 303, headers });
};

export async function POST(request) {
  if (missing().length) return back("/");
  if (!fromHere(request)) return back("/");
  const form = new URLSearchParams(await request.text()), name = form.get("name") || "";
  if (!PEOPLE.includes(name)) return back("/?e=name");
  const n = `&n=${name}`, ip = request.headers.get("x-real-ip") || "unknown", key = `qq:tries:${ip}`;
  let tries;
  try { [tries] = await redis(["INCR", key], ["EXPIRE", key, 900, "NX"]); } catch (e) { console.error(e); return back("/?e=down" + n); }
  if (tries > 15) return back("/?e=wait" + n);
  if (!rightPassword(form.get("password"))) return back("/?e=wrong" + n);
  await redis(["DEL", key]).catch(() => {});
  const rest = `Path=/; Max-Age=${DAYS * 86400}; Secure; SameSite=Lax`;
  return back("/", [`qq_session=${makeSession(name)}; HttpOnly; ${rest}`, `qq_name=${name}; ${rest}`]);
}
