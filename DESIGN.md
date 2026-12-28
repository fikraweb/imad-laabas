# The Lake / رحلة عبر الضباب

V7 review based on 9fd2b61. The RTL page opens with the actual golden edition. Its forest continues into the full unlettered watercolor behind the page. On wide screens the title occupies open sky opposite the book. On phones the book comes first. Native scrolling reveals the water, then a reading spread, paired editions, author, FAQ and footer. All three supplied covers remain intact.

## Visual system

- Forest ink #102f35, deep forest #122f30, mist #f1f3f0 and seal gold #e2b956. Sampled watercolor sky #c7ebf2 and mist #dff7f6 remain in the actual background image. Gold is reserved for actions, prices and edition details.
- Local Aref Ruqaa for titles, Noto Naskh Arabic for reading, Noto Sans Arabic for controls and the existing italic Latin signature. No tracking on Arabic. Reading leading 1.95. Outer gutter 5vw with a 1450px composition limit.
- Book dimensions follow the supplied 900 × 1401 image. Thickness is 11.8% of width. A 1450ms cubic arrival settles at −25° yaw and −2° roll. Turns use 460ms and start from the painted angle. No idle loop. Reduced motion resolves immediately. Pointer capture follows horizontal motion while native vertical scrolling and pinch zoom stay available.
- Public styling starts in lake.css and loads checkout.css. Legacy styles still support the admin. Catalog, demo conditions, order API and storage are unchanged.

## Reference study and skills

Desktop and phone screenshots informed the book-first sequence and minimal header from Eloise Leclair, restrained reading rhythm and direct edition choices from both Miquel Reina pages, typography hierarchy from Salt & Stone and a continuous illustrated setting from Almost Something. Reference imagery remains outside the site.

- motionsites-web-builder supplied the Folio physical book and shelf-depth ideas. The implementation uses six CSS faces and a grounded shadow. frontend-design and impeccable guided the reading spread, responsive type, artwork masks and screenshot critique. The synopsis title now sits above the mountain mask.
- ui-ux-pro-max local CSV and quick reference guidance informed the single main action, clear payment labels and responsive navigation. Python was unavailable. web-design-guidelines informed keyboard access, visible focus, intrinsic image dimensions and form review.
- emil-design-eng, animate, animation-vocabulary and choreograph informed the single eased arrival. find-animation-opportunities and remove-animations narrowed motion to the book and control responses. animation-performance and fix-layout-shift informed transform-only book motion and reserved image space.
- gestures, interrupt-ui, improve-animations and review-animations informed pointer cancellation, drag interruption, keyboard flipping, reduced motion and touch scroll checks.

## Review

Chrome viewport captures at 1440×900, 1366×768, 1024×768, 768×1024, 390×844, 375×667 and 320×568. CTA visible and no horizontal page overflow at each size. Text-free screenshot sampling under the header, title, byline, tagline and hint gave a minimum 4.7 to 1 ratio against forest ink. This is a targeted check, not a complete accessibility audit.

The local QA run exercised both demo paths with synthetic read-only fields and zero POST requests. A separate in-memory preview verified required fields, quantity two, the original two-copy totals, both orders in admin, tracking and a test receipt upload. No live infrastructure was used.

## V8 local review

Base fc71272. Compared a centered book with the title split across the spread against a right-hand book and a continuous two-line title. The second keeps the Arabic phrase together, preserves a clear route to the CTA and lets the watercolor frame the cover.

The original art supplies the sky and a separate shoreline crop. A small drawn lake mark and an inset rule echo the seal. The title clears from mist over 620ms. The arrival changes pitch and yaw for 1280ms. One pass of light crosses the button. Browser view timelines move the shoreline and book at different rates without capturing scroll. Unsupported browsers keep a static composition. Reduced motion skips these effects. The existing hand-controlled rotation remains independent of scroll.

### Skill inventory and provenance

No matching project or cloud skills were present before installation. The six project-local manifests, references, assets, notices and licenses are pinned in .agents/skills/sources.json, with the upstream Git blob ID for every file. No global installation or third-party installer was run.

- magic-ui from magicuidesign/magicui at 280ec235722a0744c1e2f1d258c9d7b38e90d5e8. Applied the blur-fade and shiny-button principles in native CSS.
- gsap-core, gsap-timeline, gsap-scrolltrigger and gsap-performance from greensock/gsap-skills at aed9cfd3277740755f6bfc1155c7aa645403b760. Applied reduced-motion conditions, overlapping timing, bounded scroll ranges and transform-only scrolling. No GSAP runtime needed.
- playwright from openai/skills at 49f948faa9258a0c61caceaf225e179651397431. Used the real-browser workflow with the existing local playwright-core and Chrome, avoiding the wrapper's unpinned npx download.
- Reused MotionSites for depth, UI UX Pro Max for touch and contrast, frontend-design and Impeccable for composition comparison, Emil for interruptibility, and Vercel web-design-guidelines for keyboard and motion review.

### V8 checks

Seven Chrome sizes from 320×568 to 1440×900. Fixed mobile artwork overflow, low hint contrast and mountain placement. No horizontal overflow. Lowest sampled hero text contrast 4.7 to 1. Local Chrome sample LCP 628ms mobile and 280ms desktop, CLS below 0.002 on both. Short startup tasks reached 95ms. These are local observations, not field measurements.

Both read-only demo paths completed without POSTs at widths 390 and 1366. A separate in-memory preview tested validation, both quantities of two, order review, tracking, receipt upload and admin login at both sizes. No storefront console errors. The signed-out admin initially receives its existing 401 on session detection. All 12 tests passed. The static app has no build script. Hardware phones and non-Chromium browsers remain unverified.

## V10 — Aube

Private worktree based directly on 55377e3d47c71808d12dd42dae4d2ffca8d4218c. The lake extends from the book into a morning mist wash. The supplied cover lettering is rendered as a mask on large screens. A live two-line Ruqaa title fits short phones. The synopsis reads in one column with a mountain transition, and the edition comparison keeps payment and price together. The author section uses the original lake, and the FAQ has a separate editorial heading. All copy and product paths are preserved.

MotionSites and frontend-design informed the watercolor depth and the opening book. Impeccable guided removal of a repeated mobile forest and adjustment of the grounded shadow. UI UX Pro Max and Vercel guidelines informed tap targets, contrast, focus and the checkout checks. Emil informed interruptible flicks. The Magic UI reveal and GSAP core, timeline, ScrollTrigger and performance patterns use native CSS and JS. Arrival lasts 1380ms. Fast flicks settle in 320ms. View timelines run on native scroll with static fallback and reduced motion.

Playwright Chrome checked seven viewport sizes from 320 to 1440, image loading, CTA fit, touch swipe, native scrolling, keyboard navigation and reduced motion. Sampled contrast at hero text positions reached at least 6.3 to 1. Local LCP samples were 864ms mobile and 472ms desktop. Layout shift stayed below 0.002. Startup tasks reached 147ms. Both editions completed in read-only demo at 320, 390 and 1366 without POSTs. Twelve repository tests passed. Local admin entry returned 200. No live services were tested. Offline HTML embeds the catalog and assets and omits administration and tracking. Hardware phones and other browsers remain unverified.

## V10.1 — Éditions

The two covers show unit prices of 85 and 185 DH. Delivery costs 35 DH per order. One of each costs 305 DH, split into 120 COD and 185 by transfer. Historical order snapshots are read as recorded. The preview remains demo-only.

### V10.1 • édition et mouvement
- MotionSites et frontend-design — le livre reste le premier geste. Une seule entrée des deux cartes au fil du défilement natif, sans épinglage.
- GSAP Core, Timeline, ScrollTrigger et Performance — séquence 550/720 ms, décalage de 85 ms uniquement pour les cartes arrivant ensemble, transform et opacité. Implémentation CSS + IntersectionObserver, sans dépendance GSAP.
- Magic UI et Emil — reflet à la demande sur le bouton, pression à 98 %, volet du formulaire en 185 ms. Aucun texte animé séparément.
- UI UX Pro Max, Impeccable et Vercel Web Interface Guidelines — comparaison RTL, une colonne sur téléphone, montant avant les avantages, focus visible et mouvement réduit.
- Playwright — Chrome, gestes tactiles et clavier, panier démo, administration SQLite isolée.
- PDF — face gauche de couv Imaddddd.pdf, sceau découpé du visuel fourni et verso redaa.pdf. Sources conservées hors dépôt.
