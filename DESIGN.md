# V4 design direction

The novel's own watercolour, not generic e-commerce chrome, defines the visual identity. The title is vector art extracted only from the user-provided PDF title glyphs (no font redistribution); the actual front and back remain unchanged. Palette: lake #173b3c, shadow #0e292c, mist #e8efe9, paper #f7f8f3, gold #d8c08c. Use the original title as the one distinctive graphic, Arabic body typography for reading, and the exact English wordmark for the site identity. Navigation right / wordmark left. One hero CTA; one interactive 3D book; no duplicate synopsis or decorative scroll arrow. Product editions share a structural grid but contrast through paper vs lake and a real gold-seal detail. Admin is a restrained product UI, with concise navigation, accurate totals, status filters, and clear empty states.

Research references: Suntup Imajica edition page (https://suntup.press/imajica/) for distinguishing edition benefits; Design Grid single-book pre-order project (https://designgrid.com.au/portfolio/author-website-book-pre-order-platform-melbourne/) for cover-first hierarchy; frontend-design skill (https://github.com/anthropics/skills/tree/main/skills/frontend-design) for restrained, brief-specific typography; Emil design animation and review skills (https://github.com/emilkowalski/skills/tree/main/skills/animate, https://github.com/emilkowalski/skills/tree/main/skills/review-animations) for direct drag, interruptible transforms and reduced motion. No outside artwork or copied layout.

## Review completed

- Header checked at 1440, 390 and 320 px: wordmark left, navigation right, no header purchase button or overflowing content.
- Gesture-driven rotation uses composited transforms, reads the rendered angle on interruption, snaps on keyboard and switches immediately with reduced motion. Vertical touch scrolling remains available; no standalone flip/zoom buttons.
- Exact PDF glyph outline checked visually against the front cover. No external font from the PDF is distributed.
- Reviewed normal and signed edition cards, price and total calculation, disabled live purchase until seller configuration, admin credentials, status navigation, receipt privacy and local-only checkout. All server and browser smoke checks passed.

## V4.1 client feedback

The header now uses a custom lake/mountain/open-book emblem and a two-line lowercase English wordmark. FAQ and a compact tracking control are purposeful additions to the right-hand navigation. The photographed golden seal is on the actual cover, not a floating decoration; the gold cover is a perspective-corrected crop of the owner's own photo. The two editions now use their respective provided cover artwork, including the same image when a buyer switches editions in checkout. No original printed text or seal was altered. The synopsis is fully visible as regular Arabic body text beneath the heading «ملخص الرواية», without a bold spoiler heading or disclosure control.

## V4.2 edition presentation

References: [Immortal Dark](https://tigestgirma.com/book/immortal-dark/) for artwork-led author experience; [Outlander](https://suntup.press/outlander/) for clearly differentiated editions; [Tress of the Emerald Sea](https://www.dragonsteelbooks.com/collections/book-which-include-free-ebooks/products/tress-of-the-emerald-sea-premium-hardcover) for a visible price and genuine product photos; [Salt & Stone](https://www.framer.com/marketplace/templates/salt-stone/) for the focused single-book launch structure. The design retains the approved hero, title, logo and full synopsis. The edition area pairs large original cover artwork with immediate price and payment method. On narrow screens compact split cards reduce unnecessary scrolling. A native dialog allows inspection of the exact original cover and photograph of both books. No signature or packaging photography has been invented; the client can provide real detail photographs later.
