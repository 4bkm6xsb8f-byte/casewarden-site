> **Renamed.** This site was Affiant until 17 December 2026, when a trademark knockout found a
> prior application and the product became CaseWarden. It is live again at
> <https://casewardenapp.com/> over HTTPS, with `www` and `http` redirecting to it. The old
> domain, `affiantapp.com`, still resolves and is not served from here.
>
> Every record on this zone is **DNS only**, deliberately. Proxying the apex through Cloudflare
> stops GitHub from issuing a certificate; that cost an hour to diagnose under the old name.
>
> The name has had knockout screening only, not a clearance opinion — see
> `Docs/name-screen-2026-12-17.md` in the app repository, which records what is still open.

# CaseWarden — marketing site

One self-contained page. No build step, no dependencies, no third-party requests at load:
the typeface is self-hosted in `fonts/` with its OFL licence alongside, the favicon is an
inline data URI, and the only script is inline and talks to nothing.

Served by GitHub Pages from `main`.

## Editing

`index.html` is the whole site. Type sizes come from the six-step scale declared at the top
of its `<style>` block — six text steps and four display steps. Nothing should use a size
that is not on that scale.

## Screenshots

`img/` holds four product screenshots captured from the real app, all recaptured on 18 December
2026 under the CaseWarden name. They are stored at twice their display size so they stay sharp on
a retina screen: three Mac views at 1248x780 for a 624px slot, and one phone view at 1012x2200 for
a 506px slot.

To regenerate them, run the Mac app against a throwaway store and a throwaway Keychain service:

    open -n dist/CaseWarden.app \
      --env CASEWARDEN_STORE_DIR=/tmp/cw-shots \
      --env CASEWARDEN_KEYCHAIN_SERVICE=studio.fhdevelopment.casewarden.shots \
      --env CASEWARDEN_NO_LOCK=1 --env CASEWARDEN_SEED_DEMO=1 \
      --env CASEWARDEN_OPEN_FIRST_CASE=1 --env CASEWARDEN_SECTION=timeline

The separate Keychain service is the part that is not obvious. With the default service the app
hangs at launch with no window and an empty store whenever a real store already exists on the
machine: it is blocked reading a Keychain item whose access control belongs to a differently-signed
build, and nothing is printed. Point it at an unused service name and it starts clean. The phone
view comes from `xcrun simctl io <udid> screenshot` with the status bar overridden to 9:41.

To recapture all three at once, `zsh scripts/recapture-screenshots.sh`. It builds a debug app —
the demo seed is compiled out of release — launches it against a throwaway store once per section,
and asks you to click the window. Run it after any wording change that appears in the app's
chrome, because `scripts/check-copy.mjs` reads text and a claim rendered into a JPEG is invisible
to it. That is exactly how "Case files you can stand behind" stayed published for twelve days
after it was retired everywhere else.

`img/email-lockup.png` is not a screenshot either: it is drawn by `scripts/make-email-lockup.swift`
from the favicon's path data and the app's own gradient, and is what the house email template puts
at the top of every message.

`img/social-card.jpg` is not a screenshot and is not captured: it is drawn by
`Scripts/make-social-card.swift` in the app repository. It is what link previews show, and it is
drawn rather than captured precisely so it cannot go stale behind a rename the way the Mac three
did.

## The verifier exists in three places

`verify/index.html` here is a **copy**. The original is
`Sources/CaseWardenCore/Resources/verify.html` in the app repository, where it is compiled into the
app and shipped inside every export package. There is also a copy at `Docs/verifier/index.html` in
that repository, and a test there (`testShippedVerifierMatchesTheOneInDocs`) compares those two.

Nothing compares either of them to **this** copy, because it lives in a different repository. That is
how it drifted: on 24 December the app's verifier gained a step for checking a time anchor, both
copies in the app repository moved together, and this one did not — so for a day the published
verifier could not check a package the app had just learned to produce.

When the app's verifier changes, copy it here in the same sitting:

    cp ../CaseWarden/Sources/CaseWardenCore/Resources/verify.html verify/index.html

and check that the page's script still parses before committing:

    node --check <(python3 -c "import re,sys; print(re.search(r'<script>(.*)</script>', open('verify/index.html').read(), re.S).group(1))")
