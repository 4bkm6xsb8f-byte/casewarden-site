import worker from "./early-access.js";

const ENV = { RESEND_API_KEY:"k",
              NOTIFY_TO:"hello@casewardenapp.com", NOTIFY_FROM:"CaseWarden <hello@casewardenapp.com>" };
const ORIGIN = "https://casewardenapp.com";
let calls = [];
function stubFetch({audience=true, mail=true, replyOnlyFails=false}={}) {
  let mails = 0;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    const isContacts = String(url).endsWith("/contacts");
    if (isContacts) return new Response(audience ? "{}" : '{"err":1}', { status: audience ? 200 : 422 });
    mails += 1;
    // The second /emails call is the reply to the visitor; the first is the inbox copy.
    const okay = replyOnlyFails ? mails === 1 : mail;
    return new Response(okay ? "{}" : '{"err":1}', { status: okay ? 200 : 422 });
  };
}
const post = (body, origin=ORIGIN, method="POST") =>
  new Request("https://w.example/", { method, headers:{ Origin:origin, "Content-Type":"application/json" },
                                      body: method==="POST" ? JSON.stringify(body) : undefined });

let pass=0, fail=0;
async function t(name, fn){ calls=[]; try{ await fn(); console.log("  PASS", name); pass++; }
  catch(e){ console.log("  FAIL", name, "->", e.message); fail++; } }
const eq=(a,b,m)=>{ if(a!==b) throw new Error(`${m}: ${a} !== ${b}`); };

stubFetch();
await t("OPTIONS preflight is allowed", async()=>{
  const r = await worker.fetch(post(null, ORIGIN, "OPTIONS"), ENV);
  eq(r.status,204,"status");
  eq(r.headers.get("Access-Control-Allow-Origin"), ORIGIN, "origin header");
});
await t("GET is refused", async()=>{ eq((await worker.fetch(post(null,ORIGIN,"GET"),ENV)).status,405,"status"); });
await t("another origin is refused", async()=>{
  eq((await worker.fetch(post({name:"A",email:"a@b.co"},"https://evil.example"),ENV)).status,403,"status"); });
await t("missing email is refused", async()=>{
  eq((await worker.fetch(post({name:"A",email:"nope"}),ENV)).status,400,"status"); });
await t("honeypot answers 200 and calls nothing", async()=>{
  const r = await worker.fetch(post({name:"A",email:"a@b.co",company:"bot"}),ENV);
  eq(r.status,200,"status"); eq(calls.length,0,"calls made");
});
await t("happy path reaches audience and inbox", async()=>{
  const r = await worker.fetch(post({name:"Dana Reyes",email:"DANA@Example.COM ",state:"Wisconsin",
                                     size:"Just me",now:"spreadsheets",beta:true}),ENV);
  eq(r.status,200,"status"); eq(calls.length,3,"audience, inbox copy, reply to the visitor");
  eq(calls[0].url,"https://api.resend.com/contacts","contacts url");
  eq(calls[0].body.email,"dana@example.com","email lowercased and trimmed");
  eq(calls[0].body.first_name,"Dana","first name");
  eq(calls[0].body.last_name,"Reyes","last name");
  eq(calls[1].url,"https://api.resend.com/emails","mail url");
  eq(calls[1].body.reply_to,"dana@example.com","reply-to is the requester");
  if(!calls[1].body.text.includes("Wisconsin")) throw new Error("state missing from the copy");
  if(!/Added to the audience\s+Yes/.test(calls[1].body.text)) throw new Error("audience note missing");
  if(!calls[1].body.html) throw new Error("no html part");
  if(!calls[1].body.html.includes("Wisconsin")) throw new Error("state missing from the html part");
});
await t("one name only still works", async()=>{
  await worker.fetch(post({name:"Cher",email:"c@d.co"}),ENV);
  eq(calls[0].body.first_name,"Cher","first"); eq(calls[0].body.last_name,"","last");
});
await t("control characters are stripped", async()=>{
  await worker.fetch(post({name:"A\nBcc: x@y.z",email:"a@b.co"}),ENV);
  if(calls[0].body.first_name.includes("\n")) throw new Error("newline survived");
});
await t("html in a visitor's answers cannot become markup in the inbox", async()=>{
  await worker.fetch(post({name:'<img src=x onerror=alert(1)>', email:"a@b.co", state:'"><b>WI'}),ENV);
  const html = calls[1].body.html;
  if(html.includes("<img src=x")) throw new Error("name rendered as live markup");
  if(html.includes('"><b>WI')) throw new Error("state broke out of its cell");
  if(!html.includes("&lt;img src=x")) throw new Error("name should survive, escaped");
  // The text part is inert by definition, so the raw string is correct there.
  if(!calls[1].body.text.includes("<img src=x")) throw new Error("text part should be untouched");
});
await t("the person who asked gets a reply, and it claims nothing", async()=>{
  await worker.fetch(post({name:"Dana Reyes",email:"dana@example.com",state:"Wisconsin"}),ENV);
  const reply = calls[2];
  eq(reply.url,"https://api.resend.com/emails","reply url");
  eq(reply.body.to[0],"dana@example.com","addressed to the person who asked");
  eq(reply.body.reply_to,ENV.NOTIFY_TO,"their reply reaches a person");
  if(!reply.body.html) throw new Error("no html part");
  // The text part wraps at 72 columns, so a phrase can straddle a newline. Collapse whitespace
  // before looking for one, or the assertion is about line breaks rather than about wording.
  const flat = reply.body.text.replace(/\s+/g, " ");
  if(!flat.includes("not on the App Store yet")) throw new Error("must say it is unreleased");
  // "download" was forbidden here while nothing had shipped. The Mac app is now signed, notarized
  // and downloadable from the site, so saying so is the accurate thing rather than the overclaim —
  // the rule has been narrowed, not dropped. Buying is still forbidden: checkout is not armed, and
  // a reply that implied otherwise would be selling something nobody can complete.
  for(const claim of ["buy","purchase","unsubscribe"]){
    if(reply.body.text.toLowerCase().includes(claim)) throw new Error(`reply claims "${claim}"`);
  }
});
await t("a blind copy goes on every send when one is configured", async()=>{
  await worker.fetch(post({name:"A",email:"a@b.co"}),{...ENV, NOTIFY_BCC:"copy@example.com"});
  for(const c of calls.filter(c=>c.url.endsWith("/emails"))){
    if(!c.body.bcc || c.body.bcc[0]!=="copy@example.com") throw new Error("a send went out without the copy");
  }
});
await t("and no bcc field appears when none is configured", async()=>{
  await worker.fetch(post({name:"A",email:"a@b.co"}),ENV);
  for(const c of calls.filter(c=>c.url.endsWith("/emails"))){
    if("bcc" in c.body) throw new Error("bcc sent with no address configured");
  }
});
stubFetch({replyOnlyFails:true});
await t("a failed reply does not tell the visitor their request failed", async()=>{
  // The signup reached the inbox. Reporting failure here would invite them to send it twice.
  const r = await worker.fetch(post({name:"A",email:"a@b.co"}),ENV);
  eq(r.status,200,"status");
  eq(JSON.parse(await r.text()).ok,true,"ok");
});
stubFetch();
stubFetch({audience:false, mail:true});
await t("audience down still records via the inbox", async()=>{
  const r = await worker.fetch(post({name:"A",email:"a@b.co"}),ENV);
  eq(r.status,200,"status");
  if(!/Added to the audience\s+No/.test(calls[1].body.text)) throw new Error("should say no");
});
stubFetch({audience:false, mail:false});
await t("both down is reported as a failure", async()=>{
  eq((await worker.fetch(post({name:"A",email:"a@b.co"}),ENV)).status,502,"status"); });
await t("oversized body is refused", async()=>{
  eq((await worker.fetch(post({name:"A",email:"a@b.co",now:"x".repeat(5000)}),ENV)).status,413,"status"); });

console.log(`\n  ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
