> **This site is not published.** GitHub Pages was disabled on 17 December 2026 while the product
> name is unsettled: `affiantapp.com` and the `github.io` address both return 404. Nothing here was
> deleted and the DNS is untouched. To put it back: re-enable Pages on `main` at `/` with the CNAME
> `affiantapp.com`, and confirm the certificate issues before announcing anything.

# Affiant — marketing site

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
