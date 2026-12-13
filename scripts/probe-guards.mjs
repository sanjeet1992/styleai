const B="https://styleai-web.sanjeet-prasad1cpr.workers.dev";
for (const p of ["/account","/wishlist","/admin"]) {
  const r = await fetch(B+p,{redirect:"manual"}); const t = await r.text();
  console.log(p, r.status, r.headers.get("location"), "| has login link:", /\/login\?next=/.test(t), "| refresh meta:", /http-equiv="refresh"/i.test(t), "| NEXT_REDIRECT:", t.includes("NEXT_REDIRECT"), "| leaks account:", /Hello,|Privacy and data|Staff role|Overview/.test(t));
  const i = t.indexOf("login"); console.log("   …", t.slice(Math.max(0,i-200), i+120).replace(/\s+/g," "));
}
