# DESIGN.md — Spanhound

## Direction

**Forensic dossier, not dashboard.** The product reads like a case file assembled by a careful
analyst: warm paper, hard ink rules, typed evidence tags, one oxide-red stamp. The console inverts
to a dark evidence table so the trace itself glows. No gradients, no glassmorphism, no purple.

Reference points: a 1970s technical report, a court exhibit binder, a ship's log. Not a SaaS
template.

## Palette

| token | value | use |
| --- | --- | --- |
| `--paper` | `#F1EDE2` | page background |
| `--paper-2` | `#E8E2D3` | cards, table stripes |
| `--ink` | `#15140F` | text, rules |
| `--ink-60` | `#555246` | secondary text |
| `--rule` | `#CFC7B4` | hairlines |
| `--signal` | `#BD3820` | one accent: stamps, evidence pins, focus |
| `--signal-soft` | `#F0D9D2` | tint for error rows |
| `--moss` | `#2E4A3B` | success, secondary accent |
| `--amber` | `#D9A441` | warnings |
| `--console` | `#14140F` | console background |
| `--console-2` | `#1D1C16` | console panels |
| `--console-ink` | `#EDE7D8` | console text |
| `--console-rule` | `#35322A` | console hairlines |

Contrast: `--ink` on `--paper` is 15.8:1; `--ink-60` on `--paper` is 5.9:1; `--console-ink` on
`--console` is 13.4:1; `--signal` on `--paper` is 4.79:1. Body text never sits on `--signal`.

## Type

- **Display:** Fraunces (variable serif, `opsz` high). Headlines, finding titles, big numbers.
- **UI/body:** Space Grotesk. Navigation, labels, prose.
- **Data:** IBM Plex Mono. Span IDs, token counts, code, evidence tags, table numerals.

Scale (rem): 0.75 / 0.875 / 1 / 1.125 / 1.375 / 1.75 / 2.25 / 3 / 4 / 5.5. Display uses tight
tracking (-0.02em); mono uses +0.02em.

## Space

4px base: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. Section rhythm is 96px desktop, 64px mobile.
Content max-width 1180px, prose max-width 68ch.

## Rules and texture

1px `--rule` hairlines everywhere; sections are separated by rules, not shadows. A faint SVG grain
(3% opacity) over the paper. Cards are flat with a 1px border and a 2px offset ink shadow on hover
only.

## Motion

- Principle: **evidence is placed, not floated**. Elements enter with a short settle:
  `cubic-bezier(.2,.7,.2,1)`, 260ms, no bounce.
- Waterfall bars grow from left in sequence, 24ms stagger.
- Findings get "pinned": scale from 0.98 to 1 with opacity.
- Numbers count up once, only on first view.
- `prefers-reduced-motion`: all transitions collapse to 1ms, no stagger, no count-up.

## Signature element

**The annotated waterfall.** A paper-grid timeline of spans as horizontal bars, with rotated
mono "evidence tags" (red) pinned to the pathological spans, connected by a thin leader line to a
finding. It appears in the hero (animated), in the console (interactive), and in the video.

## Components

- **Evidence tag:** rotated -2deg, 1px signal border, paper background, mono 11px uppercase,
  `padding: 2px 6px`.
- **Stamp:** 2px signal border, uppercase mono, rotated -6deg, used once per section at most.
- **Metric block:** mono label above, Fraunces numeral 3rem, small caption.
- **Finding card:** rank numeral in a square, title in Fraunces, severity as 5 ticks, evidence list
  in mono, fix in a moss-ruled box.
- **Buttons:** rectangular, 1px ink border, paper fill; primary is ink fill with paper text. No
  rounded pills, no gradients.

## Layouts

- Landing: asymmetric 7/5 hero (text left, waterfall card right), rules between sections.
- Docs: 240px sticky index left, 68ch prose, mono code blocks on `--console`.
- Console: 240px run rail, centre waterfall, 380px evidence panel below 1200px collapses to a
  drawer; mobile 375px stacks with a sticky tab bar.

## Voice

Short declarative sentences. Numbers over adjectives. No "seamlessly", "revolutionize", "supercharge".
The product speaks like a lab report: "3 identical lookup_order calls. 1,412 tokens re-sent."
