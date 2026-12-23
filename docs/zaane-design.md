# Zaane website design guide

How the Zaane main site (zaane.co) looks, taken from the homepage. Every new or rebuilt page follows this so the site feels like one piece. Not to be confused with ZARN, the product, whose pages at /products/zarn keep their own look.

## The idea

Rounded panels stacked down the page, alternating near-black and soft light, with one strong red. Big, tight, confident headlines; small, quiet supporting text. Plenty of space. Nothing busy.

## Layout

- **Panels.** Each section is a rounded panel (`.studio-panel`), 28px corners, inside `.studio-sections` (12px side gutter, 32px gap between panels, max width 1920px).
- **Panel padding.** Sides `clamp(32px, 4vw, 64px)`, top and bottom `clamp(48px, 6.2vw, 96px)`.
- **Alternate.** Dark panel (`.dark-panel`, #080808, white text), then light panel (`.light-panel`, #f8f8f8), and so on. Warm off-white #f4f3ef for soft fills (FAQ rows, chips).
- **Split rows.** A small label on the left (about a quarter of the width), the big statement on the right. Used for "Who we are", "Benefits".
- **Centred titles** for showcase sections ("Featured work", "Services", "Frequently Asked Questions").
- **Full width.** Panels stretch edge to edge; no narrow centred column with empty sides.

## Colour

| Use | Value |
|---|---|
| Accent (buttons, dots, highlights) | #f10c45 |
| Dark panels | #080808 |
| Text on light | #0a0a0d |
| Light panels | #f8f8f8 |
| Soft fill | #f4f3ef |
| Muted text and the faded second half of headlines | #909090 / #63636d |
| Borders | #e2e2e7 on light, white at low opacity on dark |

Solid fills only for buttons and badges, no see-through tints.

## Type

- **Font.** Geist (sans) everywhere, Geist Mono only for small numbers and labels like "001" or "1-2 WEEKS".
- **Section headlines.** `clamp(36px, 4.2vw, 66px)`, weight 500, line height 1.08, letter spacing -0.052em.
- **Hero headline.** Up to about 104px, same tight spacing.
- **Two-tone headlines.** The first part solid, the end faded grey: "We help ambitious teams… to turn ideas *into working products.*" This is a signature; use it on big statements.
- **Body.** 14 to 16px, muted, short lines.

## Labels and small parts

- **Eyebrow.** A small label above a section: red dot with a soft glow + text ("Benefits", "Let's make it happen"), or an outlined red pill ("Who we are").
- **Numbered lists.** "001 Discovery … 1-2 WEEKS", thin dividers between rows, the open row shows its text.
- **Cards.** White cards on dark panels, 16 to 20px corners, small icon + bold label + one line.
- **Chips.** Rounded pills (999px) for categories and tags.
- **Buttons.** Pill shaped. Red solid for the main action ("Let's Build It", "Talk to us ↗"), black or outline for the second. Arrow icons ↗ or →.
- **FAQ.** Rows in soft fill, a round + button on the right; the open row turns white with a red × button.
- **Testimonials.** Quote cards, one red highlighted card among white ones, a portrait photo in the middle.
- **Forms.** On dark panels: labels above, underline-only inputs, a red pill submit, a privacy checkbox.

## Motion

Gentle reveal as sections scroll in (`ScrollReveal`), smooth scrolling (Lenis), a soft blur strip at the bottom of the screen (`EdgeBlur`). Nothing bouncy.

## Header and footer

- Header: zaane.co logo left, a dark glass pill of links in the middle (About, Services, Work, Journal, ZARN), a red "Start a project" button right.
- Footer: two dark rounded panels, the logo with "Stay in touch!" on the left, link columns (Explore, Company, Support) with a large faint Z mark on the right.

## Writing

Short, plain and confident. No em-dashes. No made-up numbers or testimonials.
