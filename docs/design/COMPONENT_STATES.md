# LocalNote — Component State Specifications

Status: Phase 1 draft. Waiting for approval.
Date: 2026-12-22.
Tokens: `src/styles/tokens.css`

## 1. State definitions (apply to all interactive components)

| State | Meaning | Visual rule | Trigger |
| --- | --- | --- | --- |
| Default | Resting state | Component tokens | — |
| Hover | Pointer is over the control | Background or border change only; no movement | `:hover` on devices with hover |
| Active / pressed | Pointer is down | Solid buttons: darker fill (active token) and scale 0.98. Rows: surface-active. | `:active` |
| Focus-visible | Keyboard focus | Outline 2 px `--ln-color-focus`, offset 2 px. Inset for full-width rows in scroll containers. | `:focus-visible` |
| Selected | Persistent chosen state (tab, toggle, menu item, nav) | `surface-selected` background + accent icon or 2 px accent bar/underline | `aria-selected`, `aria-pressed`, `aria-current` |
| Disabled | Not available | 45% opacity, no pointer events, no hover change | `disabled`, `aria-disabled` |
| Loading | Work in progress | Spinner replaces or joins a fixed-size slot; label stays; pointer blocked | `aria-busy="true"` |
| Invalid | Value rejected | Danger border + error message + `aria-invalid="true"`; focus halo uses danger-subtle | validation |
| Read-only | Value visible, not editable | Same as default, no focus halo, text stays full contrast | `readonly` |

General rules:

1. Never remove focus rings. Use `:focus-visible` so mouse clicks do not show rings.
2. Color is never the only signal. Add text, icon or border.
3. No layout shift between states. Loading keeps exact width and height.
4. Hover does not change size, position or shadow (except 1 px border color).
5. Transitions: fast (120 ms) for color, background and border.
6. Disabled controls do not show tooltips except an explanation tooltip on a wrapper.
7. Under `prefers-reduced-motion: reduce`, remove scale transforms, spinners still indicate progress with a static label or non-moving indicator.

## 2. Buttons

| State | Primary | Secondary | Ghost | Subtle | Danger |
| --- | --- | --- | --- | --- | --- |
| Default | bg `accent`, text `text-on-accent` | bg `surface`, border `border`, text `text`, shadow-xs | transparent, text `text-secondary` | bg `accent-subtle`, text `accent-text` | bg `danger`, text white |
| Hover | bg `accent-hover` | bg `surface-hover`, border `border-strong` | bg `surface-hover`, text `text` | bg `accent-subtle-hover` | bg `danger-hover` |
| Active | bg `accent-active`, scale 0.98 | bg `surface-active`, scale 0.98 | bg `surface-active`, scale 0.98 | bg `accent-subtle-hover`, scale 0.98 | bg `danger-hover`, scale 0.98 |
| Focus | 2 px `focus` ring, 2 px offset | same | same | same | same |
| Disabled | 45% opacity | 45% opacity | 45% opacity | 45% opacity | 45% opacity |
| Loading | spinner 14 px + label, `aria-busy` | same | same | same | same |
| Danger ghost | transparent, text `danger-text`; hover bg `danger-subtle` | | | | |

Sizes: sm 28 px (12 px text, 4 px radius), md 32 px (13 px text, 6 px radius), lg 36 px (14 px text). Icon buttons: square 28 or 32 px, 16 px icon.

## 3. Inputs

| State | Background | Border | Text | Extra |
| --- | --- | --- | --- | --- |
| Default | `surface` | `border` | `text` | placeholder `text-tertiary` |
| Hover | `surface` | `border-strong` | `text` | — |
| Focus | `surface` | `accent` | `text` | 3 px halo `accent-subtle`; no outline |
| Invalid | `surface` | `danger` | `text` | error text in `danger-text`, `aria-invalid` |
| Invalid + focus | `surface` | `danger` | `text` | 3 px halo `danger-subtle` |
| Disabled | `surface-hover` | `border` | `text-disabled` | no pointer |
| Read-only | `surface-sunken` | `border-subtle` | `text-secondary` | no focus halo |

Textarea: same states, min height 84 px, 8×10 px padding.
Select: same as input, native dropdown, chevron 16 px `text-tertiary`, right padding 30 px.
Search input: prefix icon 16 px `text-tertiary` at 9 px, left padding 30 px, optional kbd at right.

Labels: 12 px, weight 500, `text-secondary`, 6 px above input.
Hint: 11 px, `text-tertiary`, 4 px below input.
Error: 11 px, `danger-text`, with the same 4 px gap. Hint is replaced by error, not stacked.

## 4. Checkbox and switch

| State | Checkbox | Switch |
| --- | --- | --- |
| Default off | 16 px, border `border-strong`, radius 4, bg `surface` | 32×18 track `border-strong`, knob 14 `surface` at left |
| Hover | border `accent` | filter brightness 1.05 on track |
| On | bg `accent`, border `accent`, check in `text-on-accent` | track `accent`, knob moves right 14 px |
| Focus | 2 px ring + 2 px offset | 2 px ring + 2 px offset |
| Disabled | 45% opacity | 45% opacity |
| Loading | not used | not used |

Label gap 8 px, 13 px text.

## 5. Dropdown menu

| Part | Default | Hover / keyboard active | Selected (current value) | Disabled |
| --- | --- | --- | --- | --- |
| Menu container | `surface-raised`, 1 px `border`, `radius-lg`, `shadow-md`, 4 px padding, width 248 px | — | — | — |
| Group label | 11 px semibold uppercase, `text-tertiary`, padding 6/8 | — | — | — |
| Item | 30 px, 8 px padding, 13 px `text`, transparent | bg `surface-hover` | bg `surface-selected`, accent icon | `text-disabled`, no pointer |
| Icon | 16 px `text-tertiary` | `text-secondary` | `accent-text` | `text-disabled` |
| Shortcut | 10 px mono `text-tertiary`, right aligned | same | same | same |
| Separator | 1 px `border-subtle`, margin 4 px | — | — | — |
| Danger item | text + icon `danger-text` | bg `danger-subtle` | — | `text-disabled` |

Open/close: fade + 2 px shift, 180 ms. First item focused on keyboard open. Arrow keys move, Enter selects, Esc closes.

## 6. Tabs

Underline tabs (panels):

| State | Text | Indicator | Background |
| --- | --- | --- | --- |
| Default | `text-secondary` | none | transparent |
| Hover | `text` | none | `surface-hover` |
| Selected | `text`, medium | 2 px `accent` bar at bottom, inset 8 px from sides | transparent |
| Focus | — | — | 2 px focus ring |
| Disabled | `text-disabled` | none | transparent |

Height 34 px, padding 10 px, gap 2 px. Badge inside a tab is 17 px high.

Segmented control: container `surface-sunken`, 1 px `border`, radius 6, 2 px padding; selected segment bg `surface`, shadow-xs, text `text`; others `text-secondary`.

Tab strip (workspace): bg `bg-subtle`, 34 px height, active tab bg `surface` with 2 px accent bar at the top, inactive tabs `text-tertiary`.

## 7. Tooltip

- Container: `tooltip-bg`, `tooltip-text`, 5×8 px padding, radius 6, `shadow-sm`, 12 px text, one line, max 240 px.
- Appears after 400 ms hover or on keyboard focus; hides on leave, blur or Esc.
- Position: above the trigger by default, 6 px gap. Flip if it would clip the window.
- Never contains buttons, links or multi-line text.

## 8. Modal

| Part | Rule |
| --- | --- |
| Scrim | `overlay`, fixed, covers window, click outside closes only if no unsaved form data |
| Container | max width 440 px, `surface-raised`, 1 px `border`, radius 12, `shadow-lg` |
| Header | 16–18 px padding, title 14 px semibold, description 13 px `text-secondary` |
| Close button | ghost icon button sm, top-right |
| Body | 4–18 px padding, forms use the standard field stack |
| Footer | 12–18 px padding, border-top `border-subtle`, bg `surface-sunken`, buttons right aligned with 8 px gap |

Behavior: focus moves to the first field or primary button, focus is trapped, Esc closes, focus returns to the trigger. Enter submits only when focus is inside a form field and the primary action is safe.

## 9. Alert, toast, progress

Alerts:

| Tone | Background | Border | Icon |
| --- | --- | --- | --- |
| Neutral | `surface` | `border` | `text-tertiary` |
| Accent | `accent-subtle` | `accent-border` | `accent-text` |
| Warning | `warning-subtle` | `warning-border` | `warning-text` |
| Danger | `danger-subtle` | `danger-border` | `danger-text` |

Title 13 px medium `text`; body 12 px `text-secondary`. Padding 10×12 px, gap 10 px, radius 6 px. Alert text is never truncated.

Toast: `surface-raised`, `border`, `shadow-md`, radius 8, auto-dismiss 4 s for info, manual close for errors, max 3 visible, bottom right.

Progress: track `surface-active`, fill `accent`, 4 px height, radius full. Indeterminate mode animates a 40% bar slowly.

Skeleton: 10 px lines, radius 4, shimmer over 1.4 s using surface-hover / surface-active. Static block under reduced motion.

## 10. Navigation items

| Component | Default | Hover | Selected / active | Focus |
| --- | --- | --- | --- | --- |
| Rail button | icon `text-tertiary`, transparent | bg `surface-hover`, icon `text-secondary` | bg `surface-selected`, icon `accent-text` | 2 px inset ring |
| Sidebar row | text `text-secondary`, 26 px height | bg `surface-hover`, text `text` | bg `surface-selected`, text `text`, accent icon | 2 px inset ring |
| Tab (workspace) | bg `bg-subtle`, text `text-tertiary` | bg `surface-hover`, text `text-secondary` | bg `surface`, text `text`, 2 px accent top bar | 2 px ring |
| Palette row | transparent, text `text` | bg `surface-hover` | bg `surface-selected`, accent icon | same as hover |
| Breadcrumb | text `text-tertiary`; last item `text` | previous items underline | — | 2 px ring |

Dirty indicator on tabs: 6 px dot `text-tertiary`, or save spinner while saving.

## 11. Chat and source references

| Element | Rule |
| --- | --- |
| User message | bg `accent-subtle`, border `accent-border`, radius 8, 13 px `text` |
| Assistant message | no bubble; 13–14 px text on `surface`, max width 72ch |
| Streaming cursor | 2×14 px block in `accent-text`, blinks 1 s; no token animation |
| Source chip | 22 px in chat, 24 px elsewhere, 12 px text, icon 13 px `accent-text`; hover `surface-hover` |
| "No sources used" note | 11 px `text-tertiary` below the message |
| Memory approval card | `surface-raised`, 1 px `border`, radius 8, padding 10; Approve primary sm, Edit secondary sm, Reject ghost sm |
| Error (runtime off) | Alert danger with runtime URL and one action: Open AI settings or Retry |

## 12. Acceptance checklist for components

Each component built in later phases must pass:

- [ ] All colors, spacing, radii, type sizes and shadows come from tokens.
- [ ] Hover, active, focus-visible, disabled and loading states exist where they apply.
- [ ] Selected state uses `aria-selected`, `aria-pressed` or `aria-current` as correct.
- [ ] Keyboard focus is visible on light and dark themes.
- [ ] Contrast follows section 12 of the design system doc.
- [ ] Component works in both themes with no hard-coded colors.
- [ ] Text does not truncate critical labels; long titles use ellipsis with a tooltip or full value on focus.
- [ ] Reduced motion is respected.
