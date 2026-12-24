# LocalNote — Design System (`DESIGN-SYSTEM.md`)

LocalNote follows the **Ink & Paper / Apple Native** design language: calm, utilitarian, high-craft desktop typography with zero visual clutter.

## 1. Layout & Navigation
- **Left Rail (`--ln-rail-width: 88px`):** Fixed width using `var(--ln-rail-width)` (never hardcoded). 5 core views (`Home ⌘1`, `Notes ⌘2`, `Study ⌘3`, `Calendar ⌘4`, `Goals ⌘5`) plus bottom `Search ⌘K` and `Settings ⌘,`.
- **Rail Buttons:** `72×54px`, `10px` radius, `20px` icons, `11.5px` labels (`600` weight when active).
- **Sub-Navigation:** Grouped screens (`Tasks & Calendar | AI Planner`, `Goals | Attendance & Time | Lab & Systems`, `Settings | AI Lab | Context Inspector`) share a clean `.view-subnav` tab bar.

## 2. Color Tokens (`src/styles/tokens.css`)
- **Light Surfaces:** Background `#f5f3ee`, Subtle `#efebe4`, Surface `#ffffff`, Sunken `#faf8f4`.
- **Borders:** Subtle `#eae6de`, Default `#dfdbd1`, Strong `#c9c3b6`.
- **Text:** Primary `#1d1c19`, Secondary `#565349`, Tertiary `#7c776c`.
- **Semantic:** Accent teal (`--ln-color-accent`), Warning amber, Danger red.
- Dark mode adapts automatically via `data-theme="dark"`.

## 3. Radii & Controls (8pt / Apple Native Scale)
- `--ln-radius-xs: 4px`, `--ln-radius-sm: 6px`, `--ln-radius-md: 10px`, `--ln-radius-lg: 12px`, `--ln-radius-xl: 16px`.
- Controls: `--ln-control-sm: 36px`, `--ln-control-md: 44px` (Apple HIG target), `--ln-control-lg: 48px`.
- **Never use CSS `zoom`** on `<html>` (breaks `100vh`/`100vw` math in macOS WKWebView). Scale via `font-size` instead.

## 4. Typography & Readability
- UI copy uses system sans-serif for maximum clarity.
- Monospace (`--ln-font-mono`) is reserved for dates, times, shortcuts (`⌘K`), IP addresses, and metrics.
- Tables use generous `12px 16px` cell padding.
- AI responses render through `<Card>` (`@openuidev/react-ui`) + `normalizeAiMarkdown()` + `<MarkdownPreview />`.

## 5. Accessibility & Interaction
- Keyboard shortcuts: `⌘1`–`⌘5` for views, `⌘K` search, `⌘,` settings.
- Visible focus indicators on all interactive controls.
- Consistent light/dark contrast across every screen.
