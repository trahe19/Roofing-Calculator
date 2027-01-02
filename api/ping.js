/* Runs on the schedule in vercel.json. Free Supabase projects pause after a quiet week, and a few small reads a day keep this one awake. */
import { missing, db, reply } from "./_team.js";

export async function GET() {
  if (missing().length) return reply({ ok: false }, 503);
  try { await db("quick_quote_quotes?select=id&limit=1"); return reply({ ok: true }); }
  catch (e) { console.error(e); return reply({ ok: false }, 502); }
}
