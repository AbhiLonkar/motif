# Fonts (playground / site only)

Clash Grotesk by Indian Type Foundry, self-hosted from Fontshare. **Registry components
must never depend on this font.**

Expected files in this folder:

| File                          | Notes                                         |
| ----------------------------- | --------------------------------------------- |
| `ClashGrotesk-Variable.woff2` | Variable font, weight axis 200–700 (required) |
| `LICENSE` / `FFL.txt`         | Fontshare licence shipped with the download   |

`src/styles/globals.css` references `ClashGrotesk-Variable.woff2`. Until the file is present,
the playground falls back to the metric-adjusted Arial face ("Clash Grotesk Fallback") and
`vite build` prints a non-fatal "didn't resolve at build time" notice.

If you only have static weights, replace the single `@font-face` in `globals.css` with one
per weight (`ClashGrotesk-Regular.woff2` → 400, `-Medium` → 500, `-Semibold` → 600, …).
