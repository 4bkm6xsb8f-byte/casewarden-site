# Early access intake

`early-access.js` is the endpoint the form on <https://casewardenapp.com/> posts to. It tries two
things and reports success if either worked: it adds the person to the Resend audience, and it mails
the details to the inbox, so a request survives a bad key or an audience that has been emptied.

The inbox copy is the path that actually matters. The contacts call posts without an audience id, so
Resend may refuse it; that is tolerated by design, and the mail says on its own face whether the
audience accepted the person. Treat a request as recorded when the mail arrives, not before.

The mail is styled by `email-template.js` and sends HTML with a plain-text alternative. Run
`node preview-emails.mjs` to render every message to `preview/` and look at it in a browser —
appearance is the one thing reading the code cannot tell you.

Resend now keeps one audience per account, so the contacts endpoint is flat and takes no audience id.
There is nothing to configure for it beyond the key.

Re-checked against Resend's API reference on 23 December 2026, because Resend has since renamed
Audiences to Segments and that could have moved the endpoint. It has not: `POST
https://api.resend.com/contacts` is still flat, `email` is still the only required field, and segments
are an optional array in the body. **No change needed here.** Recorded so the question is not
reopened from the rename alone.

Note the key permission this requires. The Worker calls `/contacts` as well as `/emails`, and a Resend
**Sending access** key cannot touch contacts -- it can only send. So the key has to be **Full access**,
which can create, delete and update anything on the account. That is a real cost and there is no
narrower option for what this does; it is the reason the key lives in Worker secrets and nowhere else.

## Why a Worker on workers.dev rather than a route on the domain

The apex `casewardenapp.com` is **DNS only** in Cloudflare, not proxied. It has to be: a proxied record
stops GitHub from issuing the certificate for the Pages site. Cloudflare only runs a Worker route on
traffic it proxies, so a route on `casewardenapp.com/api/*` would never fire. The Worker therefore lives
on its own `workers.dev` address and the form posts across origins, which is why the Worker allows
exactly one origin rather than `*`.

## Deploying

    npm i -g wrangler        # once
    wrangler login           # once, opens a browser
    cd worker
    wrangler deploy

Then set the three secrets. These are never committed and never pass through anyone else's hands:

    wrangler secret put RESEND_API_KEY        # a Resend key with contacts + sending rights
    wrangler secret put NOTIFY_TO             # hello@casewardenapp.com
    wrangler secret put NOTIFY_FROM           # a verified sender on casewardenapp.com

`wrangler deploy` prints the address it published to. Put that address in `index.html` as
`ENDPOINT` in the form script.

## Checking it

    curl -i -X POST <your worker address> \
      -H 'Origin: https://casewardenapp.com' -H 'Content-Type: application/json' \
      -d '{"name":"Test Person","email":"you@example.com","state":"Wisconsin","size":"Just me","beta":true}'

A 200 with `{"ok":true}` means the person reached the audience, the inbox, or both. A 502 means
neither, and the page falls back to opening the request in the visitor's own mail client.

## What it will not do

No analytics, no third parties, no logging of what people type. The honeypot answers 200 rather
than an error so a bot learns nothing from the difference.

## Tests

    cd worker && npm test

Eleven checks against the Worker's own `fetch`, with Resend stubbed: the preflight, a refused
method, a refused origin, a bad address, the honeypot calling nothing, the happy path reaching both
Resend endpoints with a lowercased address and a reply-to, a one-word name, header-forging
characters being stripped, the audience being down but the inbox still recording it, both being
down reporting a failure, and an oversized body. No network, no key, nothing to set up.
