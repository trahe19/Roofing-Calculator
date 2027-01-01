/* Shared by the password gate and the quote storage. No secrets live in this file:
   APP_PASSWORD and the storage keys are environment variables in Vercel. */
import { createHmac, createHash, timingSafeEqual } from "node:crypto";

export const PEOPLE = ["Tyler", "Will", "Johnathan", "Jordan", "Brent"];
export const DAYS = 180;   // how long a phone stays signed in

const password = () => (process.env.APP_PASSWORD || "").trim();
const url = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const token = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
export const missing = () => [!password() && "the APP_PASSWORD variable", !(url() && token()) && "the Upstash for Redis storage"].filter(Boolean);

const hash = s => createHash("sha256").update(s).digest();
const same = (a, b) => timingSafeEqual(hash(a), hash(b));
export const rightPassword = typed => !!password() && same(String(typed || "").trim(), password());

/* The sign-in cookie is signed, so it can't be made up. Changing the password signs everyone out. */
const sign = s => createHmac("sha256", `${password()}|${token()}`).update(s).digest("base64url");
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

export async function redis(...commands) {
  const r = await fetch(`${url().replace(/\/$/, "")}/pipeline`, {
    method: "POST", cache: "no-store",
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
  });
  if (!r.ok) throw new Error(`Storage answered ${r.status}`);
  return (await r.json()).map(x => { if (x.error) throw new Error(x.error); return x.result; });
}
export const reply = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
