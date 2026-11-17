# Fonts

Bundled so that the headset page needs no network for type. All three are under the SIL Open Font License 1.1 (full texts next to the files).
They are the Latin and latin-ext subsets, woff2, from the `@fontsource` packages (fetched from cdn.jsdelivr.net on 2026-11-17).

| Family | Files | Used for | Licence text |
|---|---|---|---|
| Inter 400, 500, 600, 700 | `inter-latin-*-normal.woff2` | running text, both voices | `OFL-inter.txt` |
| Bricolage Grotesque 700, 800 | `bricolage-grotesque-latin-*-normal.woff2` | the product's numbers and headlines | `OFL-bricolage-grotesque.txt` |
| IBM Plex Mono 500, 600 | `ibm-plex-mono-latin-*-normal.woff2` | the world's numbers, the clock, small caps | `OFL-ibm-plex-mono.txt` |

Latin and latin-ext files are bundled (latin-ext holds the Czech letters; fonts.js loads it with a unicode-range). Not in any of the three families: the male and female signs U+2642 and U+2640 (the truth tag of a bird), which fall back to the system font on purpose.
