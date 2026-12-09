# CMU-Africa Student Guild — Design System (Master)

Source of truth for the public site (`/`) and the Guild portal (`/admin`). Generated with the
`ui-ux-pro-max` skill (pattern: Community landing · style: Accessible & Ethical), then given the
Guild's own brand, following the same structure as the AUCA site.

## Direction
Clean, editorial, trustworthy. The people are the content: real photos of the cabinet, few words.

## Colour (Tailwind tokens in `src/index.css` `@theme`)
| Token | Value | Use |
|---|---|---|
| `brand-600` | `#c41230` | CMU red: primary buttons, eyebrows, active states |
| `brand-700` / `800` | `#a30f28` / `#800c20` | Hover, error text |
| `brand-50` / `100` | `#fdf2f4` / `#fbe3e7` | Tinted icon tiles, date chips, focus rings |
| `brand-300` | `#ff8fa0` | Accent text on dark surfaces only |
| `night` | `#0d1117` | Dark surfaces: hero, Ask the Guild, footer, portal sidebar |
| `slate-900` | Tailwind | Body and headings on light |
| `slate-600` | Tailwind | Secondary text (never lighter than slate-500 on white) |
| `slate-50` / `200` | Tailwind | Alternate section background / borders |

## Typography
- Display: **Fraunces**, `font-display`, weight 600. Headings `h1`–`h3`, numbers. The emphasised
  phrase of a hero headline is italic, weight 400, in `brand-300`.
- Body/UI: **Plus Jakarta Sans**, `font-sans`, 400–800. Eyebrows: `.eyebrow` (12px, 700, 0.18em caps).

## Layout
- Container: `.container-site` (max-w-7xl, px-5 / md:px-8 / lg:px-10).
- Section rhythm: `py-24 md:py-32`; alternate white → `slate-50` → white → `night`.
- Radii: cards `rounded-2xl`/`3xl`, photos `rounded-[2rem]`, buttons and pills `rounded-full`.
- Nav: floating bar (`top-3 md:top-4`), transparent on the hero, frosted white once scrolled.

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
