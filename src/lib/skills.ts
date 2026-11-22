/**
 * Skills are reusable instructions the AI follows while building. Built-in
 * skills ship with Build88; makers write their own on the Skills page and can
 * share them with the community. Project refs: "builtin:<key>" or a skill id.
 */
export type SkillDef = { key: string; title: string; description: string; instructions: string };

export const BUILTIN_SKILLS: SkillDef[] = [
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
    title: "Storefront",
    description: "Product grids, cart, checkout flow and order summary.",
    instructions: "Include product listing with filters, product detail, a persistent cart with quantity controls, a clear checkout form with order summary, taxes/shipping lines and an order confirmation screen. Prices are formatted with Intl.NumberFormat.",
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
    description: "First-run tours, checklists and sample data.",
    instructions: "Add a first-run experience: a short welcome, a 3-step checklist of key actions, realistic sample data the user can clear, and contextual tips that can be dismissed.",
  },
  {
    key: "dark-mode",
    title: "Light & dark themes",
    description: "A theme toggle with carefully tuned palettes.",
    instructions: "Define colors as CSS variables, ship tuned light and dark palettes, respect prefers-color-scheme, and add a theme toggle that remembers the choice.",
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
