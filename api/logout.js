import { fromHere } from "./_team.js";

export async function POST(request) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (fromHere(request)) for (const c of ["qq_session", "qq_name"]) headers.append("Set-Cookie", `${c}=; Path=/; Max-Age=0; Secure; SameSite=Lax`);
  return new Response(null, { status: 204, headers });
}
