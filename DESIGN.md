# Imad Laabas — Watercolour editorial

## Design intent
One novel, two editions. The supplied artwork and real gold-seal book are the visual identity, not a stock backdrop. Design mode: reading, persuasion and literary experience; administration is an operational surface.

## System
- Paper #edf0e7, mist #dbe8e2, evergreen #173c3c, leaf #315c52, gold #b99b52; gold is reserved for the primary invitation and special edition.
- Noto Naskh Arabic for display and long-form reading; Noto Sans Arabic for navigation, prices, labels and forms. The exact English wordmark is preserved.
- Hero: full-width misty artwork, one real 3D book and a restrained title. On mobile, book first, reading and order CTA below. No fake badges, reviews, decorative controls or autoplay.
- Story: continuous original summary, paired with original watercolor landscape. Product editions: photographs of the actual book, clear pricing and different payment paths. FAQ, author, and footer use the same quiet palette.
- Interaction: native scroll and dialogs, direct drag with reversible book rotation, keyboard alternatives, a single entrance, reduced-motion support, visible focus and 44px functional targets. No scroll hijacking.
- Admin: same palette, dense and clear data, no decorative motion. Payment and order behavior preserved; actual sales remain disabled pending the owner's confirmed settings.

## Applied design guidance
MotionSites (real assets, physical 3D and look-and-fix review), Frontend Design (editorial hierarchy), UI/UX Pro Max (responsive and accessible interface), Impeccable (craft floor and restraint), Emil design/animation skills (interruptibility, gestures, timing, performance and subtractive review), Vercel Web Interface Guidelines (semantic controls, state, keyboard and form review). React-specific skills are not applied to a lightweight static HTML/JS project.

## V6.1 — author signature refinement
- Cormorant Garamond was the first result from UI/UX Pro Max's offline `editorial literary refined serif` typography search. It is reserved for the exact lowercase English wordmark; Arabic retains its self-hosted Noto families. The two wordmark WOFFs are locally subset and licensed.
- The generic generated design system was not adopted wholesale: the novel's original landscape defines its palette. The compatible guidance is minimal chrome, spacious hierarchy and one primary interaction, instead of a generic e-commerce nav.
- The gold-line `il` monogram is an original vector, inspired by author initials; no claim that it is the author's actual handwritten signature.
- Desktop and mobile use logo and name left, menu right. The same signature appears inside the native menu, footer, and admin. Scroll progress remains subtle; sticky nav respects actual header height. Maintain keyboard access, visible focus, RTL alignment, reduced-motion alternatives and large tap targets.

## V6.2 — checkout experience
Applied UI/UX Pro Max offline searches for multi-step form checkout and inline validation; the focused results recommend progress indicators, associated labels, inline and focusable error summaries, and preservation of entered values. The implemented Arabic RTL checkout has three steps: edition and quantity, delivery details, and review/confirmation. It preserves the existing data contract, calculates the displayed total, and the backend rejects a stale reviewed total rather than charging a changed amount. Accessible focus and native dialog controls; restrained motion; responsive summary and visible payment path.

The price values are explicitly provisional. The production public preview is read-only synthetic delivery data and local-only success (no order request is sent). Genuine orders remain disabled at the API until the owner saves final prices, delivery and bank details and activates the store. The local preview can still place demo orders in a separate database through the complete checkout and display them in the admin panel. No real customer data or bank details are introduced.
