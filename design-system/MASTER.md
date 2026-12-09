# CMU-Africa Student Guild — Design System (Master)

Source of truth for the public site (`/`) and the Guild portal (`/admin`). Started with the
`ui-ux-pro-max` skill (pattern: Community landing · style: Accessible & Ethical), then given the
Guild's own brand, following the same structure as the AUCA site.

## Direction
CMU-Africa look, kept clean: white and paper backgrounds, Carnegie red, CMU's typefaces, and the
Carnegie tartan used only as thin ribbons and one accent block. The people are the content.

## Colour (Tailwind tokens in `src/index.css` `@theme`)
| Token | Value | Use |
|---|---|---|
| `brand-600` | `#c41230` | Carnegie red: buttons, eyebrows, headline accent, stats, Ask the Guild band |
| `brand-700` / `800` | `#a30f28` / `#800c20` | Hover, error text |
| `brand-50` / `100` | `#fdf2f4` / `#fbe3e7` | Icon tiles, date chips, focus rings |
| `paper` | `#f7f6f3` | Hero and alternate section background |
| `steel` | `#e0e0e0` | Borders and dividers (CMU Steel Gray) |
| `iron` | `#6d6e71` | Captions and small labels (CMU Iron Gray) |
| `night` | `#231f20` | Footer and portal sidebar (charcoal) |
| `neutral-*` | Tailwind | Text and UI greys (warm, not blue) |

## Tartan
`.tartan` (`public/tartan.svg`, Carnegie sett). Use as a ribbon (`h-1.5`/`h-2`) on the header,
under the hero, above the footer, on the portal sidebar and sign-in card; and once as the offset
block behind the hero photo. Never behind text.

## Typography
- Display: **Source Serif 4**, `font-display`, weight 600 (CMU's serif).
- Body/UI: **Open Sans**, `font-sans`, 400–800 (CMU's sans). Eyebrows: `.eyebrow`.

## Layout
- Container: `.container-site` (max-w-7xl, px-5 / md:px-8 / lg:px-10).
- Order: paper hero → white → paper → white → paper → red Ask band → charcoal footer.
- Radii stay modest: buttons `rounded-md`, cards `rounded-lg`/`xl`.
- Header: full-width white bar, tartan ribbon on top, active link underlined in red.

## Components
- Buttons: `.btn` + `.btn-red` | `.btn-dark` | `.btn-outline` | `.btn-outline-light`, `.btn-sm`.
- Forms: `.field-label` + `.field` (focus: brand border + `ring-brand-100`).
- Icons: `src/Icon.jsx`, Lucide paths, 24×24, stroke 1.8. No emoji icons.
- Portal: component classes in `src/admin/admin.css`, written with `@apply` on the same tokens.

## Motion
- `Reveal` fades blocks up once (0.7s, `ease-out-expo`), staggered 70ms; off with
  `prefers-reduced-motion`. Hovers change colour only (photo zoom is inside its frame).

## Checklist (from the skill)
Contrast ≥ 4.5:1 · visible focus · 44px touch targets · labels on every input · alt text on photos ·
`cursor-pointer` on clickables · no horizontal scroll at 375px.
