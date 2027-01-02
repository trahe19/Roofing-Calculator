/* Shared by the password gate and the quote storage. No secrets live in this file:
   APP_PASSWORD, SUPABASE_URL and SUPABASE_SECRET_KEY are environment variables in Vercel. */
import { createHmac, createHash, timingSafeEqual } from "node:crypto";

export const PEOPLE = ["Tyler", "Will", "Johnathan", "Jordan", "Brent"];
export const DAYS = 180;   // how long a phone stays signed in

const password = () => (process.env.APP_PASSWORD || "").trim();
const url = () => (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
const key = () => (process.env.SUPABASE_SECRET_KEY || "").trim();
/* A public key can't open the closed tables, so say so early instead of failing later. */
function publicKey(k) {
  if (k.startsWith("sb_publishable_")) return true;
  try { return JSON.parse(Buffer.from(k.split(".")[1], "base64url")).role === "anon"; } catch (e) { return false; }
}
export const missing = () => [
  !password() && "APP_PASSWORD, the team password",
  !url() ? "SUPABASE_URL, the Project URL from Supabase" : !/^https?:\/\/[^/\s]+$/.test(url()) && "a correct SUPABASE_URL. It should look like a web address that starts with https:// and ends in .supabase.co",
  !key() ? "SUPABASE_SECRET_KEY, the secret key from Supabase" : publicKey(key()) && "the secret key in SUPABASE_SECRET_KEY. The one there now is the public key",
].filter(Boolean);

const hash = s => createHash("sha256").update(s).digest();
const same = (a, b) => timingSafeEqual(hash(a), hash(b));
export const rightPassword = typed => !!password() && same(String(typed || "").trim(), password());

/* The sign-in cookie is signed, so it can't be made up. Changing the password signs everyone out. */
const sign = s => createHmac("sha256", `${password()}|${key()}`).update(s).digest("base64url");
export function makeSession(name) {
  const body = `${name}.${Date.now() + DAYS * 864e5}`;
  return `${body}.${sign(body)}`;
}
export function whoIs(request) {
  if (missing().length) return null;
  const c = /(?:^|;\s*)qq_session=([^;]+)/.exec(request.headers.get("cookie") || "");
  if (!c) return null;
  const [name, until, sig] = c[1].split(".");
  if (!sig || !PEOPLE.includes(name) || !(Number(until) > Date.now())) return null;
  return same(sig, sign(`${name}.${until}`)) ? name : null;
}
export const fromHere = request => !["cross-site", "same-site"].includes(request.headers.get("sec-fetch-site"));

/* Talks to Supabase. "setup" means the key or the tables need fixing, "down" means it isn't answering. */
export async function db(path, { method = "GET", body, prefer } = {}) {
  const k = key(), headers = { apikey: k, "Content-Type": "application/json", "User-Agent": "quick-quote-server" };
  if (k.startsWith("ey")) headers.Authorization = `Bearer ${k}`;   // the older style of key needs both
  if (prefer) headers.Prefer = prefer;
  let r, text;
  try {
    r = await fetch(`${url()}/rest/v1/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(8000) });
    text = await r.text();
  } catch (e) { throw Object.assign(new Error(`Supabase didn't answer: ${e.message}`), { kind: "down" }); }
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) {}
  if (!r.ok) throw Object.assign(new Error(`Supabase answered ${r.status} ${data?.code || ""} ${data?.message || ""}`), { kind: [401, 403].includes(r.status) || /^(PGRST20[0-5]|42501|42P01)$/.test(data?.code) ? "setup" : "down" });
  return { data, total: Number((r.headers.get("content-range") || "").split("/")[1]) };
}
/* Supabase sends at most 1,000 rows at a time, so keep asking until every row is here. */
export async function rows(query) {
  const out = [];
  for (;;) {
    const { data, total } = await db(`${query}&limit=1000&offset=${out.length}`, { prefer: "count=exact" });
    out.push(...data);
    if (!data.length || !(out.length < total)) return out;
  }
}
export const reply = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
