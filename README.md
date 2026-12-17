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

`index.html` is the whole site. Type sizes come from the ten-step scale declared at the top
of its `<style>` block — six text steps and four display steps. Nothing should use a size
that is not on that scale.

## Screenshots

`img/` holds four product screenshots captured from the real app. Regenerate them when the
interface changes: three Mac views at 624x390 and one phone view at 506x1100.

**The three Mac captures are stale.** `mac-timeline.jpg`, `mac-report.jpg` and `mac-billing.jpg`
were taken under the Affiant name and still show it in the sidebar and window title. `phone.jpg`
was recaptured on 17 December 2026 and is correct. Recapturing the Mac three needs the app driven
with the screen unlocked, because it cannot open its encrypted store while the Keychain is sealed.

`img/social-card.png` is not a screenshot and is not captured: it is drawn by
`Scripts/make-social-card.swift` in the app repository. It is what link previews show, and it is
drawn rather than captured precisely so it cannot go stale behind a rename the way the three above
did.

## verify/

`verify/index.html` is a copy. The original lives in the app repository at
`Docs/verifier/index.html`, next to the code that writes the hashes it checks. Edit it there and
copy it across; a change made here would be silently overwritten by the next copy.
