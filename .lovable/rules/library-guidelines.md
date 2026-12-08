# Builder88 — Guidelines

## Components

The design system exports these components — import them from `@ws-qi95b3kyor1f2ntymfky/6b82c6d1-a786-4aaa-9e43-fa078d75df2b` and compose them before building anything from scratch:

`ActivityPanel`, `AppTopBar`, `AutomationsPanel`, `BridgeError`, `Button`, `ChatMessage`, `Composer`, `ConnectorIcon`, `Constants`, `DataPanel`, `ExtensionsPanel`, `FilesPanel`, `GoalCard`, `Input`, `IntegrationError`, `IntegrationsPanel`, `Label`, `LogoMark`, `Logo`, `PluginIcon`, `Progress`, `PromptBox`, `SiteFooter`, `SiteHeader`, `StartModeSelector`, `StylePanel`, `Switch`, `TabsContent`, `TabsList`, `TabsTrigger`, `Tabs`, `TemplateCard`, `Textarea`

Per-component details (import stanzas, props, variants, examples) live in `.lovable/rules/libraries/{slug}/components.md` — on disk, not auto-loaded. Read that file or the component source when the name alone isn't enough.

## Theme Files

The design system's theme is delivered through the following files. The author's original source files carry the full wiring the design system needs — variable declarations, framework-specific directives, provider objects, etc. — and are the canonical import target.

- `@ws-qi95b3kyor1f2ntymfky/6b82c6d1-a786-4aaa-9e43-fa078d75df2b/lib/themes` (source — preferred import)
- `@ws-qi95b3kyor1f2ntymfky/6b82c6d1-a786-4aaa-9e43-fa078d75df2b/styles.css` (source — preferred import)
- `@ws-qi95b3kyor1f2ntymfky/6b82c6d1-a786-4aaa-9e43-fa078d75df2b/dist/tokens.css` (auto-generated flat list of CSS custom properties — a raw-values fallback only; does NOT carry framework-specific wiring that the source files above provide)

