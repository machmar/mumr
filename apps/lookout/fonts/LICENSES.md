# Fonts

Bundled so that the headset page needs no network for type. All three are under the SIL Open Font License 1.1 (full texts next to the files).
They are the Latin subsets, woff2, from the `@fontsource` packages (fetched from cdn.jsdelivr.net on 2026-11-17).

| Family | Files | Used for | Licence text |
|---|---|---|---|
| Inter 400, 500, 600, 700 | `inter-latin-*-normal.woff2` | running text, both voices | `OFL-inter.txt` |
| Bricolage Grotesque 700, 800 | `bricolage-grotesque-latin-*-normal.woff2` | the product's numbers and headlines | `OFL-bricolage-grotesque.txt` |
| IBM Plex Mono 500, 600 | `ibm-plex-mono-latin-*-normal.woff2` | the world's numbers, the clock, small caps | `OFL-ibm-plex-mono.txt` |

Not in the Latin subset: the male and female signs (they fall back to the system font) and the Czech letters with carons and acutes (latin-ext).
Add `*-latin-ext-*` files when the EN/CZ switch comes (phase 3).
