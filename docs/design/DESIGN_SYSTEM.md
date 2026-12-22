# LocalNote — Design System "Ink & Paper"

Status: Phase 1 draft. Waiting for approval.
Date: 2026-12-22.
Tokens: `src/styles/tokens.css`
Live preview: `design/preview/index.html`
Related: `docs/design/COMPONENT_INVENTORY.md`, `docs/design/COMPONENT_STATES.md`

## 1. Identity

The visual idea is **Ink & Paper**: a calm, warm, editorial workspace with the precision of a tool. It feels like a well-made notebook and a professional instrument panel at the same time.

Inspiration, not copied:

- **Obsidian**: information organization, links, a quiet graph.
- **Linear**: precise hierarchy, compact controls, strong focus states.
- **Notion**: workspace flexibility and panel structure.
- **Raycast**: dense, fast command surfaces.

The original identity comes from:

- Warm paper neutrals in light mode and warm ink neutrals in dark mode. Neither is pure gray.
- One brand accent: **Verdigris**, an aged-copper teal. One secondary: **Clay**, a muted terracotta. No purple-blue AI gradient.
- Compact type: 13 px default UI text. No oversized headings.
- Thin borders and dividers do the work. Shadows stay small. Cards have small radii (6–8 px), not pills.
- One icon family with a consistent stroke.
- Accent color appears only where it means something: primary action, selection, focus, source links.

Avoid: gradients, glass panels, glowing effects, decorative blobs, emoji as icons, neon color sets, big rounded "card" grids, giant hero text, random accent colors.

Preview images: `design/preview/preview-light.png`, `design/preview/preview-dark.png`.

## 2. Color system

All colors are semantic tokens in `src/styles/tokens.css`. Components must use tokens, never hex values. Theme switches by `data-theme="light" | "dark"` on the root element. The app resolves "system" to one of the two.

### 2.1 Surfaces and borders

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--ln-color-bg` | `#f5f3ee` | `#121310` | App background, top bar |
| `--ln-color-bg-subtle` | `#efebe4` | `#171815` | Sidebar, status bar, tab strip |
| `--ln-color-surface` | `#ffffff` | `#1b1d19` | Editor, panels, inputs |
| `--ln-color-surface-raised` | `#ffffff` | `#22241f` | Menus, modals, command palette |
| `--ln-color-surface-sunken` | `#faf8f4` | `#0e0f0d` | Inset areas, modal footers |
| `--ln-color-surface-hover` | `#f1eee7` | `#252823` | Hover on rows and ghost controls |
| `--ln-color-surface-active` | `#e7e3da` | `#2e322b` | Pressed rows and controls |
| `--ln-color-surface-selected` | `#e2f1ee` | `#14332e` | Selected row, active nav item |
| `--ln-color-border-subtle` | `#eae6de` | `#22251f` | Inner dividers |
| `--ln-color-border` | `#dfdbd1` | `#2c302a` | Default borders and panel dividers |
| `--ln-color-border-strong` | `#c9c3b6` | `#42473e` | Input hover, active control edges |
| `--ln-color-overlay` | rgba(29,28,25,.32) | rgba(0,0,0,.55) | Modal scrim |

### 2.2 Text

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--ln-color-text` | `#1d1c19` | `#eceae3` | Primary text, titles |
| `--ln-color-text-secondary` | `#565349` | `#aba79c` | Body in UI, labels, icons |
| `--ln-color-text-tertiary` | `#7c776c` | `#837f75` | Meta, hints, placeholders |
| `--ln-color-text-disabled` | `#a8a296` | `#5f5c54` | Disabled text |
| `--ln-color-text-inverse` | `#fbfaf7` | `#121310` | Text on inverse surfaces |
| `--ln-color-text-on-accent` | `#ffffff` | `#f5fffd` | Text on accent, status, danger fills |
| `--ln-color-focus` | `#0b6e63` | `#5fd0c0` | Focus ring |
| `--ln-color-selection-bg` | `#cfe9e3` | `#1f5149` | Text selection |
| `--ln-color-tooltip-bg` / `-text` | `#1d1c19` / `#fbfaf7` | `#eceae3` / `#121310` | Tooltips (inverse) |

### 2.3 Accent (Verdigris) and secondary (Clay)

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--ln-color-accent` | `#0b6e63` | `#0e7f73` | Primary button fill, checked controls |
| `--ln-color-accent-hover` | `#095c53` | `#129488` | Primary hover |
| `--ln-color-accent-active` | `#074c44` | `#0b6b61` | Primary pressed |
| `--ln-color-accent-text` | `#0a6258` | `#5fd0c0` | Accent text, links, active icons |
| `--ln-color-accent-subtle` | `#e2f1ee` | `#12302c` | Selection tint, subtle buttons, halos |
| `--ln-color-accent-subtle-hover` | `#d2e9e4` | `#173c37` | Subtle button hover |
| `--ln-color-accent-border` | `#8ac9bf` | `#1f5b52` | Accent-tinted borders |
| `--ln-color-secondary` | `#a34f30` | `#9e5639` | Clay fill, rare emphasis |
| `--ln-color-secondary-hover` | `#8c4127` | `#8a4930` | Clay hover |
| `--ln-color-secondary-text` | `#95472b` | `#e29a78` | Clay text on surfaces |
| `--ln-color-secondary-subtle` | `#f5e6df` | `#33231c` | Clay badge background |
| `--ln-color-secondary-border` | `#e2b7a5` | `#5c3b2d` | Clay badge border |

Rules: accent is for primary actions, selection, focus and links. Secondary (Clay) marks project tags or a second category, never a competing primary action. Status colors always keep their meaning: success green, warning amber, danger red. They are not decoration.

### 2.4 Status

| Token family | Light solid / text / subtle / border | Dark solid / text / subtle / border |
| --- | --- | --- |
| Success | `#1c7446` / `#186a3f` / `#e1f1e7` / `#9acbaf` | `#1f7a4c` / `#5bc58c` / `#13281c` / `#23593a` |
| Warning | `#9a5b00` / `#8a5200` / `#faeed8` / `#e2c38e` | `#96600c` / `#e0a745` / `#2d2412` / `#5e4a1d` |
| Danger | `#b0362b` / `#a62e24` / `#fae5e2` / `#e3a8a1` | `#c2453a` / `#f08a80` / `#311917` / `#67332e` |

Each family has `-hover` for solid fills.

### 2.5 Contrast notes

- Primary text on app background: > 12:1 in both themes.
- Secondary text on surfaces: > 6:1.
- Accent text on accent-subtle: > 5:1.
- White text on accent, status and danger buttons: >= 4.5:1.
- Focus ring is visible on all surfaces at 2 px + 2 px offset.
- Tertiary text is for meta only, not for body copy or required labels.

## 3. Typography

Font stacks (system only; no network):

- Sans: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`
- Mono: `ui-monospace, "SF Mono", SFMono-Regular, "JetBrains Mono", Menlo, Consolas, monospace`
- Serif (reserved for future reading mode): `"New York", ui-serif, Georgia, "Times New Roman", serif`

### Type scale

| Token | Size | Line | Weight | Tracking | Use |
| --- | --- | --- | --- | --- | --- |
| `--ln-text-2xl` | 32 px | 40 px | 600 | -0.015em | Display: empty states, onboarding |
| `--ln-text-xl` | 24 px | 32 px | 600 | -0.015em | View heading, note title in editor |
| `--ln-text-lg` | 20 px | 28 px | 600 | -0.015em | Section heading, modal hero |
| `--ln-text-md` | 16 px | 24 px | 600 | normal | Panel title, document subheading |
| `--ln-text-base` | 14 px | 22 px | 400 | normal | Editor body, long-form text |
| `--ln-text-sm` | 13 px | 20 px | 400/500 | normal | Default UI: controls, lists, chat |
| `--ln-text-xs` | 12 px | 18 px | 400/500 | normal | Caption, labels, helper text |
| `--ln-text-2xs` | 11 px | 16 px | 600 | +0.06em | Eyebrow labels (uppercase), badges |

Weights: 400 regular, 500 medium (labels, controls, active items), 600 semibold (headings, eyebrow, small labels), 700 bold only in special cases.

Rules:

- One heading per view. Do not jump more than one step in the scale.
- No text below 11 px.
- Meta counters, dates and shortcuts use tabular figures (`font-variant-numeric: tabular-nums`) and mono for shortcuts.
- Line length in the editor: 70–80 characters (max-width around 72ch).

## 4. Spacing

4 px base scale: `--ln-space-1` 4, `-2` 8, `-3` 12, `-4` 16, `-5` 20, `-6` 24, `-8` 32, `-10` 40, `-12` 48, `-16` 64.

| Context | Spacing |
| --- | --- |
| Inline icon to label | 6 px |
| Control inner padding | 10–12 px horizontal |
| Form field gap | 6 px label to input, 4 px input to hint |
| Panel padding | 16–18 px |
| Sidebar horizontal padding | 6–8 px |
| List row height | 26–30 px (dense) |
| Section gap in views | 24–32 px |
| Modal padding | 18 px sides, 16 px top/bottom |

## 5. Radii

`xs` 3, `sm` 4, `md` 6, `lg` 8, `xl` 12, `full` 999.

- Buttons, inputs, badges, chips: `sm`–`md`.
- Panels, menus, popovers: `lg`.
- Modals: `xl`.
- Cards in views: `lg` maximum. No large rounded cards. No pill-shaped containers except switches, avatars and progress bars.
- Nested corners: inner radius = outer radius − padding where visible.

## 6. Shadows and elevation

| Token | Use |
| --- | --- |
| `--ln-shadow-xs` | Secondary buttons, raised chips |
| `--ln-shadow-sm` | Sticky bars, tooltips, small floating elements |
| `--ln-shadow-md` | Dropdown menus, command palette, popovers |
| `--ln-shadow-lg` | Modals, dialogs |

Rules: shadows are soft and low-contrast. Never put a shadow on static panels; use a 1 px border. Elevation always pairs with a border in dark mode. No glow. Focus uses an outline ring, not a shadow.

## 7. Motion

Durations: instant 80 ms, fast 120 ms, normal 180 ms, slow 240 ms.
Easing: standard `cubic-bezier(0.2, 0, 0, 1)`, out `cubic-bezier(0, 0, 0.2, 1)`.

- Hover/active color changes: fast.
- Menus, tooltips, popovers: normal, fade + 2–4 px shift.
- Modals and command palette: normal, fade + 4 px scale from 0.98.
- Streaming AI text: no animation on each token; show a cursor.
- Spinners: 0.7 s linear rotation.
- Always respect `prefers-reduced-motion: reduce`: remove transforms and loops except progress indicators.

## 8. Icons

- One family: **Lucide** (MIT). 24 px grid, 1.75 px stroke, round caps and joins.
- Sizes: 14 px inline with 12 px text, 16 px with 13–14 px text, 20 px for rail and view headers.
- Color follows text: tertiary for decorative, secondary for default, accent-text for active/selected, danger-text for destructive.
- Icon-only buttons: 28 or 32 px square, centered, with `aria-label` and a tooltip.
- Navigation icons: note, projects, task, calendar, graph, whiteboard, audio, memory, AI, settings.
- No mixed icon families. No emoji in product UI.

## 9. Layout and navigation

| Element | Size | Notes |
| --- | --- | --- |
| Activity rail | 48 px wide | Icon buttons 32 px, active item uses selected surface + accent icon |
| Sidebar | 264 px default (collapsible) | Folder tree, lists, filters; bg-subtle |
| Top bar | 40 px | Breadcrumb or view title, quick capture, search trigger, AI toggle |
| Tab strip | 34 px | bg-subtle, active tab uses surface + 2 px accent top bar |
| Main area | flexible | Up to 2 split panes; 1 px border divider |
| Right panel | 360 px default (collapsible) | AI chat, outline, backlinks, properties, context inspector |
| Status bar | 24 px | Vault, index, runtime state; tiny text 10–11 px |

Navigation states:

- Default: text-secondary, transparent.
- Hover: surface-hover, text.
- Active/selected: surface-selected, text, accent icon; optional 2 px accent bar on the left for rail.
- Focus: 2 px ring, inset for rail items.
- Disabled: text-disabled, no pointer.

## 10. Component summary

Full inventory: `docs/design/COMPONENT_INVENTORY.md`.
Full state rules: `docs/design/COMPONENT_STATES.md`.

- **Button**: primary, secondary, ghost, subtle, danger, danger-ghost; sizes sm/md/lg and icon; loading state; button group.
- **Input**: text input, textarea, select, search input with icon and shortcut; label, hint, error; disabled and invalid states.
- **Selection**: checkbox, switch, chips/badges.
- **Dropdown / menu**: item, label, shortcut, separator, destructive item, selected item, disabled item.
- **Tabs**: underline (panels) and segmented (view mode).
- **Modal**: header with title and close, body, footer with cancel/confirm.
- **Tooltip**: inverse surface, one line, optional shortcut.
- **Alert**: neutral, accent, warning, danger; progress bar, skeleton, spinner.
- **Command palette / quick switcher**: search header, grouped items, active row, shortcut footer.
- **Navigation**: rail, sidebar item, tab, breadcrumb, status bar.

## 11. Component state rules (summary)

Every interactive element defines: default, hover, active/pressed, focus-visible, disabled, and loading where it applies. Selected is a separate persistent state for toggles, tabs, nav items and menu items.

- Focus is always visible for keyboard users (`:focus-visible`), never removed.
- Disabled controls do not respond to the pointer and never show a tooltip except a reason tooltip.
- Loading controls keep their size and label, add a spinner, and block repeated clicks.
- Hover changes color only. Do not move, grow or add shadows on hover, except tiny 1 px borders.
- Active press either darkens the fill or scales to 0.98 for solid buttons, never both.
- Error text pairs with an icon or a red border and an `aria-invalid` attribute. Color alone is never the only signal.
- Selected rows use `surface-selected` plus an accent icon or bar.

## 12. Accessibility

- Minimum target: 28×28 px for dense controls, 32×32 px for primary controls.
- Focus ring: 2 px `--ln-color-focus` with 2 px offset (or inset on scroll lists).
- Text contrast: body >= 4.5:1, large headings >= 3:1, UI borders >= 3:1 where they carry meaning.
- Do not use color alone for status: add text and/or icon.
- All icon-only buttons have `aria-label`.
- Dialogs trap focus and close on `Esc`.
- Motion respects `prefers-reduced-motion`.
- Keyboard: every command in the palette has a shortcut or is reachable by tab order.

## 13. Voice and microcopy

- Short, direct labels. Sentence case. No exclamation marks.
- Buttons name the action: "Create project", "Rebuild index", "Keep mine as copy".
- Errors say what happened and what to do next: "Runtime not reachable at 127.0.0.1:11434. Start Ollama and try again."
- Empty states are one line of text plus one action. No mascots or illustrations.
- "Private" always means excluded from AI context. Explain it in one short line where it appears.

## 14. Do and do not

| Do | Do not |
| --- | --- |
| Use tokens for every color, space and radius | Hard-code hex values or pixel values in components |
| Let borders and type hierarchy separate areas | Stack cards inside cards with shadows |
| Use accent for primary actions, selection and focus | Use accent for decoration or multiple competing highlights |
| Keep type compact (13 px UI, 14 px editor) | Use 20 px+ body text or display type inside panels |
| Use monochrome icons with semantic color | Mix icon families or use emoji as icons |
| Use 6–8 px radii on surfaces | Use 20 px+ radius on cards or pill-shaped panels |
| Show clear focus rings | Remove outlines without a replacement |
| Animate small state changes | Add page transitions, parallax or background gradients |

## 15. Theme previews

Open `design/preview/index.html` in a browser (or the preview registered in this chat). Use the Light / Dark toggle in the top-right corner.

Screenshots from this phase:

- Light: `design/preview/preview-light.png`
- Dark: `design/preview/preview-dark.png`

The preview page contains: color swatches with live token values, type specimens, spacing/radius/shadow samples, buttons and states, inputs and selection controls, menus, tooltips, tabs, alerts, modal, command palette, workspace shell schematic and icon gallery.
