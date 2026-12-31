import worker from "./early-access.js";

const ENV = { RESEND_API_KEY:"k",
              NOTIFY_TO:"hello@casewardenapp.com", NOTIFY_FROM:"CaseWarden <hello@casewardenapp.com>" };
const ORIGIN = "https://casewardenapp.com";
let calls = [];
function stubFetch({audience=true, mail=true}={}) {
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    const okay = String(url).endsWith("/contacts") ? audience : mail;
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
  eq(r.status,200,"status"); eq(calls.length,2,"two calls");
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
