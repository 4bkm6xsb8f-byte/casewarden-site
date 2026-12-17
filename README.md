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

## verify/

`verify/index.html` is a copy. The original lives in the app repository at
`Docs/verifier/index.html`, next to the code that writes the hashes it checks. Edit it there and
copy it across; a change made here would be silently overwritten by the next copy.
