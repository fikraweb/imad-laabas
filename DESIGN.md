# V4 design direction

The novel's own watercolour, not generic e-commerce chrome, defines the visual identity. The title is vector art extracted only from the user-provided PDF title glyphs (no font redistribution); the actual front and back remain unchanged. Palette: lake #173b3c, shadow #0e292c, mist #e8efe9, paper #f7f8f3, gold #d8c08c. Use the original title as the one distinctive graphic, Arabic body typography for reading, and the exact English wordmark for the site identity. Navigation right / wordmark left. One hero CTA; one interactive 3D book; no duplicate synopsis or decorative scroll arrow. Product editions share a structural grid but contrast through paper vs lake and a real gold-seal detail. Admin is a restrained product UI, with concise navigation, accurate totals, status filters, and clear empty states.

Research references: Suntup Imajica edition page (https://suntup.press/imajica/) for distinguishing edition benefits; Design Grid single-book pre-order project (https://designgrid.com.au/portfolio/author-website-book-pre-order-platform-melbourne/) for cover-first hierarchy; frontend-design skill (https://github.com/anthropics/skills/tree/main/skills/frontend-design) for restrained, brief-specific typography; Emil design animation and review skills (https://github.com/emilkowalski/skills/tree/main/skills/animate, https://github.com/emilkowalski/skills/tree/main/skills/review-animations) for direct drag, interruptible transforms and reduced motion. No outside artwork or copied layout.

## Review completed

- Header checked at 1440, 390 and 320 px: wordmark left, navigation right, no header purchase button or overflowing content.
- Gesture-driven rotation uses composited transforms, reads the rendered angle on interruption, snaps on keyboard and switches immediately with reduced motion. Vertical touch scrolling remains available; no standalone flip/zoom buttons.
- Exact PDF glyph outline checked visually against the front cover. No external font from the PDF is distributed.
- Reviewed normal and signed edition cards, price and total calculation, disabled live purchase until seller configuration, admin credentials, status navigation, receipt privacy and local-only checkout. All server and browser smoke checks passed.
