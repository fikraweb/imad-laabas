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

The local QA run exercised both demo paths with synthetic read-only fields and zero POST requests. A separate in-memory preview verified required fields, quantity two, totals of 598 and 698 DH, both orders in admin, tracking and a test receipt upload. No live infrastructure was used.
