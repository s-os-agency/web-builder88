/**
 * Skills are reusable instructions the AI follows while building. Built-in
 * skills ship with Builder88; makers write their own on the Skills page and can
 * share them with the community. Project refs: "builtin:<key>" or a skill id.
 */
export type SkillDef = {
  key: string;
  title: string;
  description: string;
  instructions: string;
  /** Shown as the author line; built-ins without one are "By Builder88". */
  collection?: string;
};

const CATALOG = "Full-Stack Engineering Catalog";

export const BUILTIN_SKILLS: SkillDef[] = [
  {
    key: "motionsites-studio",
    title: "MotionSites studio",
    description: "Turn a MotionSites-style motion design into a finished website for your business, ready to download.",
    instructions: "Act as an AI-run web studio. Start from a MotionSites-style design language: bold hero with layered motion, scroll-triggered reveals (IntersectionObserver), smooth staggered transitions, animated gradients or marquee strips, and tactile hover/press states, all respecting prefers-reduced-motion. Customize it fully for the user's business: use their name, offer, real sections they describe (services, pricing, testimonials they supply, contact), their colors and fonts; never leave lorem ipsum or fake reviews — ask in the reply for any missing real details. Ship one clean, self-contained, well-commented HTML file with semantic sections, responsive layout from 375px up, accessible contrast and keyboard focus, and fast load (no heavy libraries, CSS transforms/opacity only for animation). Keep the code tidy so the owner can download it and host it anywhere.",
  },
  {
    key: "accessibility",
    title: "Accessibility pro",
    description: "WCAG AA contrast, keyboard use, labels and screen-reader support.",
    instructions: "Meet WCAG 2.2 AA: 4.5:1 text contrast, visible focus rings, full keyboard navigation, semantic landmarks, labelled form fields with inline errors, aria-live for async updates, alt text for images and reduced-motion support.",
  },
  {
    key: "arabic-rtl",
    title: "Arabic & RTL ready",
    description: "Right-to-left layouts with Arabic-first typography.",
    instructions: "Build the interface in Arabic by default with dir=\"rtl\" on <html>, mirror layouts with logical CSS properties (margin-inline, padding-inline, inset-inline), load an Arabic-friendly font such as IBM Plex Sans Arabic or Tajawal, format numbers, dates and currency with Intl for ar locales, and add an English toggle that switches dir to ltr.",
  },
  {
    key: "mobile-first",
    title: "Mobile-first polish",
    description: "Thumb-friendly layouts that feel native on phones.",
    instructions: "Design for 375px first: 44px touch targets, bottom navigation or sticky primary actions, no horizontal scrolling, safe-area insets, fluid type with clamp(), and layouts that scale up gracefully to tablet and desktop.",
  },
  {
    key: "seo",
    title: "SEO & sharing",
    description: "Great titles, meta tags and social previews.",
    instructions: "Add a descriptive <title>, meta description, Open Graph and Twitter tags, a single h1 per view, semantic headings, descriptive link text and structured data (JSON-LD) where it fits the content.",
  },
  {
    key: "dashboards",
    title: "Dashboard design",
    description: "Data-dense admin layouts with KPIs, tables and filters.",
    instructions: "Use a sidebar or top-nav shell, KPI cards with trends, sortable/filterable tables with pagination, search, empty and loading skeleton states, and clear visual hierarchy. Numbers are right-aligned and tabular.",
  },
  {
    key: "forms",
    title: "Bulletproof forms",
    description: "Validation, helpful errors and multi-step flows.",
    instructions: "Validate on blur and submit, show inline errors next to fields, keep user input on errors, disable submit while sending, confirm success clearly, support multi-step progress for long forms and use the right input types and autocomplete attributes.",
  },
  {
    key: "commerce",
    title: "Storefront & merchant admin",
    description: "Shop with search, filters, cart drawer and checkout — plus a merchant dashboard.",
    collection: CATALOG,
    instructions: `Build a complete store in this order:
1. Lock the data shapes first, at the top of the script, and use them everywhere: Product { id, name, description, price, currency, category, images, variants, stock }, CartItem { productId, variant, qty }, Order { id, items, subtotal, shipping, tax, total, currency, customer, paymentMethod, status, createdAt }.
2. Customer storefront: header with real-time search, category and price filters, a responsive product grid, a product detail view with variant selectors and stock badges, and a slide-out cart drawer with quantity controls and a live subtotal.
3. Checkout: a clear form (name, email, phone, address), order summary with shipping and tax lines, then an order confirmation screen with the order number.
4. Merchant management: only provide private, device-local management for a personal tool. Never put inventory/order writes or customer records behind a pretend "Admin" tab in a public app; secure generated-app visitor roles are not available.
5. Money: store every amount as an integer in minor units (cents; fils for AED, so 100 AED = 10000) and format with Intl.NumberFormat. Never use floating-point math for totals.
6. Public Cloud records are readable by app visitors: never store customer contact details, addresses or private orders there. Collect non-sensitive order requests only if the owner has configured a real enabled integration to receive them. Emit Builder88.emit("order", nonSensitiveOrderSummary) after a successful order request; do not report fulfillment or payment as complete.
7. Payments: Builder88 apps can't charge cards. NEVER render a demo card option or ask for/store card numbers. Only offer pay-on-delivery or bank transfer when the maker supplies actual fulfillment instructions; otherwise explain that checkout needs a real payment/fulfillment service and omit the checkout control.
8. Add Open Graph title and description tags for sharing.`,
  },
  {
    key: "brand-voice",
    title: "Friendly copywriting",
    description: "Warm, clear microcopy and helpful empty states.",
    instructions: "Write short, warm, human copy. Buttons say exactly what happens. Empty states explain what to do next with one clear action. Error messages say what went wrong and how to fix it, never blame the user.",
  },
  {
    key: "onboarding",
    title: "Delightful onboarding",
    description: "First-run tours and checklists connected to real actions.",
    instructions: "Add a first-run experience: a short welcome, a 3-step checklist connected to real actions, and contextual tips that can be dismissed. Start user data empty; never populate fake customers, orders or analytics. Mark checklist items complete only after the underlying action succeeds.",
  },
  {
    key: "dark-mode",
    title: "Light & dark themes",
    description: "A theme toggle with carefully tuned palettes.",
    instructions: "Define colors as CSS variables, ship tuned light and dark palettes, respect prefers-color-scheme, and add a theme toggle that remembers the choice.",
  },
  {
    key: "design-engineer",
    title: "Design engineer",
    description: "Token-based design system, a committed visual direction and zero generic AI look.",
    collection: CATALOG,
    instructions: `Work like a senior design engineer:
- Start with a token system: define every color, radius, shadow, spacing step and font as CSS custom properties in :root and use only those tokens in the rest of the CSS.
- Pick ONE design direction and commit to it: Swiss/editorial (strict grid, big type, restraint), Bold/brutalist (heavy type, hard edges, high contrast) or Soft/organic (rounded shapes, warm palette, gentle depth). State the choice in an HTML comment at the top.
- Calibrate five dials for the product and keep them consistent: density (airy ↔ compact), contrast (soft ↔ stark), motion (still ↔ lively), ornament (plain ↔ decorative), type scale (calm ↔ dramatic).
- No generic AI look: no purple-to-blue gradients on white, no default Inter/Poppins, no emoji as icons, no centered-everything hero with three identical feature cards, no lorem ipsum.
- Use a real type pairing from Google Fonts, an 8px spacing scale, consistent radii and purposeful shadows. Every interactive element has hover, focus-visible, active and disabled states.
- Charts and data visuals use the app's own tokens (Chart.js or D3 via CDN when needed).`,
  },
  {
    key: "game-studio",
    title: "Browser game studio",
    description: "Playable 2D/3D browser games with a strong hook, scoring and replayability.",
    collection: CATALOG,
    instructions: `Build a polished, playable browser game:
- Engine: plain <canvas> 2D for arcade/puzzle games; Babylon.js (https://cdn.babylonjs.com/babylon.js) for 3D. Use a requestAnimationFrame loop with a fixed-timestep update (e.g. 60 updates/s) separate from rendering, and pause when the tab is hidden.
- Keep game state in one object and game rules in pure functions (update(state, input, dt)), separate from drawing.
- The 30-second hook: real action within 15 seconds, a first reward within 60 seconds, and a complete micro-loop (play → reward → upgrade/retry) within 3 minutes.
- Screens: title, how-to-play, game, pause, game over with score, best score and "Play again". Keyboard AND touch controls (on-screen buttons on mobile), sound effects with a mute toggle (Web Audio, no external files needed).
- Deliver the actual playable game, not an autopilot demo or visual mockup; every start, pause and retry control must work.
- Retention: save best score and progress in localStorage, add a daily challenge with a seeded level and a streak counter. When the Cloud database plugin is on, add a global leaderboard with Builder88.db.
- Strong game feel: screen shake, particles, easing, juicy feedback on hits and wins, and difficulty that ramps up smoothly.`,
  },
  {
    key: "self-testing",
    title: "Test-driven logic",
    description: "Core rules written test-first, with a built-in self-test you can run anytime.",
    collection: CATALOG,
    instructions: `Follow the test-first rule for the app's business logic:
- Put every rule that matters (prices, totals, discounts, dates, validation, scoring, permissions) in small pure functions at the top of the script, separate from the UI.
- Write a self-test suite next to them: a list of { name, run } cases that assert concrete inputs and outputs, including edge cases (empty input, zero, negative, very large values, invalid dates).
- Run the suite automatically when the URL contains ?selftest and show a small results panel (passed / failed with the expected vs. actual value). On any failure also call console.error("Self-test failed: <name>") so Builder88's /fix can see it.
- Never change a rule without updating its tests in the same build. Keep the suite fast (under 50 ms).`,
  },
  {
    key: "slide-decks",
    title: "Presentation decks",
    description: "1920×1080 HTML slide decks with keyboard navigation and presenter notes.",
    collection: CATALOG,
    instructions: `Build the content as a presentation deck:
- Each slide is a fixed 1920×1080 stage scaled to fit the window (letterboxed, preserving the aspect ratio), so layouts never reflow.
- Navigate with arrow keys, space, swipe and on-screen buttons; show the slide number and a progress bar; support #slide-3 deep links and full-screen (F key).
- Strong slide design: one idea per slide, large type, consistent grid and margins, real charts (Chart.js) instead of bullet lists where data is involved.
- Presenter notes per slide, shown in a toggleable panel (N key). Print stylesheet so the deck exports to PDF one slide per page.`,
  },
  {
    key: "secure-by-default",
    title: "Secure by default",
    description: "Safe handling of user input, no secrets in code and careful data exposure.",
    collection: CATALOG,
    instructions: `Build the app securely:
- Never insert user-provided text with innerHTML; use textContent or escape it first. If rich text is required, sanitize with DOMPurify.
- Never put API keys, passwords or tokens in the app's code — the app is public. Use Builder88 plugins for integrations instead.
- Validate and limit every input (type, length, format) before saving or sending it, and show clear inline errors.
- No eval(), new Function() or inline event handlers built from user data. Open external links with rel="noopener noreferrer".
- Remember that Cloud database records are visible to everyone using the app: never store passwords, payment details or private documents there, and show only the fields each screen needs.`,
  },
  {
    key: "immersive-portal",
    title: "Immersive world portal",
    description: "Scroll-driven world experiences with depth, a diegetic HUD and strict speed and accessibility rules.",
    instructions: `Build a browser-delivered, scroll-narrative PORTAL that makes the visitor feel physically inside a world — not a brochure with a hero and sections. Before the code, write the 7 deliverables as a short HTML comment at the top of the document: 1 World thesis (one sentence), 2 Scroll screenplay (acts mapped to progress 0.00→1.00 with camera move, pacing and the one line of copy), 3 Diegetic UI kit, 4 Rendering plan, 5 Performance budget, 6 Accessibility fallback, 7 Ship-gate checklist.

IMMERSION STACK — all five layers; every element belongs to the fiction:
1. Threshold: the first 3 seconds say "you are leaving the web": fade from black into a moving field with a brief system-boot / calibration loader that never blocks more than ~1.5 s.
2. Space: persistent depth from ONE fixed full-screen <canvas> behind the DOM. Use Three.js as an ES module (<script type="importmap"> mapping "three" to https://unpkg.com/three@0.170.0/build/three.module.js) for starfields, planets and point clouds whose point size and alpha follow depth (fake depth-of-field); use a 2D canvas starfield with z-sorted blur when 3D isn't needed. Add CSS perspective/translateZ layers for foreground parallax.
3. Motion — scroll is the engine: map scroll to one normalized progress 0→1, smoothed with a requestAnimationFrame lerp (current += (target − current) × 0.08) or Lenis (https://unpkg.com/lenis@1/dist/lenis.min.js). Drive camera position, lighting, focal plane and composition from that progress (GSAP ScrollTrigger with scrub: true is fine). Never fire key moments on viewport entry alone. Alternate slow lore zones with fast spectacle zones.
4. Narrative: acts Problem → World → Cast/Artifact → Call. Open in media res, one idea and ONE sentence per scene, reveal the artifact before explaining it, never dump lore.
5. Surface: diegetic UI — translucent HUD-glass panels (backdrop-filter blur + tinted scrim), telemetry labels, a live "PROGRESS 0.00" readout, chapter navigation as an orbital / compass instrument, a reticle cursor on desktop, and ONE accent flare colour used only for interactive feedback. No hamburger menu, generic cards or corporate footer — hold the fiction to the last pixel.

LOOK: one dominant mood hue with multi-stop radial atmospheric gradients; a wide or technical display face for signage (e.g. Unbounded, Syncopate, Chakra Petch) paired with a highly legible body face. Avoid the overused neon/synthwave look unless asked.

DESTINATION: progress 1.0 lands on a threshold door with an in-world action ("Enter the Expanse", "Initialize link") that does something real — open a trailer, join a waitlist (saved with Builder88.db when the Cloud database plugin is on, plus Builder88.emit("waitlist", data)), or start an interactive terminal.

PERFORMANCE: text and the threshold paint without waiting for 3D (LCP ≤ 2 s desktop, ≤ 3 s mobile); ≤ 16 ms of work per frame inside ONE requestAnimationFrame loop; cap devicePixelRatio at 2; keep particles around 5,000 or fewer on mobile; generate textures procedurally instead of downloading heavy assets; pause rendering on document.visibilitychange and when the canvas is off-screen (IntersectionObserver).

ACCESSIBILITY: all copy lives in semantic DOM reading order (a heading per act) and is readable without the effects; respect prefers-reduced-motion AND add a visible HUD "Motion on/off" toggle that swaps scrubbed motion for a calm static scene; WCAG AA contrast via scrims; full keyboard traversal (Tab, arrow keys, 1–5 chapter hotkeys) and no scroll-jacking — keep native scrolling and the scrollbar.

SHIP GATE — all must pass: threshold under 2 s; five layers present; every scroll segment changes the scene; diegetic navigation; progress HUD; working final threshold action; reduced-motion toggle; keyboard reachable; render loop pauses when hidden; mobile layout holds.

Use this for launches, games, product worlds and brand universes; for checkout-first or text-dense content, keep the world as a short threshold and move the main task up front.`,
  },
];

export function builtinSkill(key: string): SkillDef | undefined {
  return BUILTIN_SKILLS.find((s) => s.key === key);
}

export const BUILTIN_PREFIX = "builtin:";

export function skillRefLabel(ref: string): string {
  return ref.startsWith(BUILTIN_PREFIX) ? (builtinSkill(ref.slice(BUILTIN_PREFIX.length))?.title ?? ref) : ref;
}

/** Turns a free title into a skill command name, e.g. "Brand Voice!" → "brand-voice". */
export function skillNameFromTitle(title: string): string {
  const n = title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return n.length >= 2 ? n : `skill-${Math.random().toString(36).slice(2, 6)}`;
}
