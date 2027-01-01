/* Runs before every page, so the prices and quotes are only sent to people who are signed in. */
import { PEOPLE, missing, whoIs } from "./api/_team.js";

export const config = { runtime: "nodejs", matcher: ["/((?!icon-\\d+\\.png$|sw\\.js$|manifest\\.webmanifest$).*)"] };

const ERRORS = {
  wrong: "That password isn't right. Try again.",
  name: "Pick your name.",
  wait: "Too many tries. Wait 15 minutes, then try again.",
  down: "Couldn't reach the quote storage. Try again in a minute.",
};
const shell = body => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#073B4C"><meta name="robots" content="noindex"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Quick Quote">
<link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/icon-192.png"><link rel="apple-touch-icon" href="/icon-180.png"><title>Quick Quote</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:20px;background:#073B4C;color:#12303A;font:16px/1.45 "Avenir Next",Avenir,"Segoe UI",Roboto,system-ui,sans-serif}
main{background:#fff;border-radius:22px;padding:26px 22px;width:100%;max-width:400px}img{display:block;width:76px;height:76px;border-radius:18px;margin:0 auto 12px}h1{font-size:25px;line-height:1.2;margin:0 0 18px;text-align:center}
fieldset{border:0;margin:0 0 18px;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}legend,label.p{display:block;font-weight:600;margin-bottom:8px;padding:0}
.n{position:relative}.n input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}.n span{display:grid;place-items:center;min-height:50px;border:1.5px solid #CFDFE2;border-radius:12px;font-weight:600}
.n input:checked+span{background:#073B4C;border-color:#073B4C;color:#fff}.n input:focus-visible+span{outline:3px solid #F0A53A;outline-offset:2px}
.p input{display:block;width:100%;font:inherit;font-size:17px;min-height:52px;border:1.5px solid #8FB0B6;border-radius:12px;padding:10px 13px;margin-top:8px}button{width:100%;min-height:54px;margin-top:18px;border:0;border-radius:14px;background:#C8431F;color:#fff;font:inherit;font-weight:700;font-size:17px;cursor:pointer}
.e{background:#FFEFCB;color:#6E4300;border-radius:12px;padding:11px 14px;margin:0 0 16px;font-weight:500}li{margin:6px 0}</style></head><body><main><img src="/icon-180.png" alt=""><h1>Quick Quote</h1>${body}</main></body></html>`;
const page = (body, status) => new Response(shell(body), { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

function signIn(url) {
  const error = ERRORS[url.searchParams.get("e")], picked = url.searchParams.get("n");
  return page(`${error ? `<p class="e" role="alert">${error}</p>` : ""}<form method="post" action="/api/login"><fieldset><legend>Who are you?</legend>${PEOPLE.map(n => `<label class="n"><input type="radio" name="name" value="${n}" required${n === picked ? " checked" : ""}><span>${n}</span></label>`).join("")}</fieldset>
<label class="p">Team password<input type="password" name="password" autocomplete="current-password" autocapitalize="none" required></label><button>Sign in</button></form>`, 401);
}

export default function middleware(request) {
  const url = new URL(request.url);
  const go = () => new Response(null, { headers: { "x-middleware-next": "1" } });
  if (url.pathname.startsWith("/api/")) return go();   // each of these checks the sign-in itself
  const need = missing();
  if (need.length) return page(`<p>Almost ready. In Vercel, this project still needs:</p><ul>${need.map(x => `<li>${x}</li>`).join("")}</ul><p>Add it, then redeploy.</p>`, 503);
  return whoIs(request) ? go() : signIn(url);
}
