---
name: "QuadMart Campus Design System"
description: "Dark-first, precision-engineered campus marketplace design system for peer-to-peer student trading, verified .edu listings, and direct hostel chatrooms."
---

## Overview

QuadMart is an internal college marketplace built for students to buy and sell used academic gear and hostel essentials—from ED kits and mechanical engineering aprons to chemistry lab coats and dorm furniture. The aesthetic pairs a deep, low-glare obsidian dark theme with crisp geometric typography, high-contrast hairline bento cards, and live interactive product previews inspired by modern developer tools.

The interface feels fast, trustworthy, and peer-driven: students log in with their `.edu` ID, scan verified listings in tabular or card views, and negotiate directly in campus chatrooms without clutter or friction.

## Colors

The palette anchors on a deep obsidian neutral ground (`#0E0D16` / `#13121B`) paired with an electric violet-indigo primary (`#6D5DF6` / `#C6C0FF`) for active states, verified badges, and key highlights. Crisp white/light-slate primary actions and hairline borders establish hierarchy without heavy drop shadows.

- **Primary:** Electric Indigo (`#6D5DF6` container, `#C6C0FF` dark foreground) for active tabs, verified `.edu` indicators, and interactive focus rings.
- **Secondary:** Muted Lavender-Slate for category pills and secondary metadata containers.
- **Tertiary:** Warm Amber-Copper (`#FFB785` / `#BA5E03`) for negotiable price tags and condition highlights.
- **Status:** Emerald (`#22C55E`) for verified/available/online states and Amber (`#F59E0B`) for pending/reserved items.

```yaml
colors:
  accent: "#6D5DF6"
  success: "#22C55E"
  warning: "#F59E0B"
  light:
    primary: "#5441DC"
    on-primary: "#FFFFFF"
    primary-container: "#6D5DF6"
    on-primary-container: "#FFFCFF"
    secondary: "#5C5698"
    on-secondary: "#FFFFFF"
    secondary-container: "#BDB6FF"
    on-secondary-container: "#4A4585"
    tertiary: "#924800"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#B75C00"
    on-tertiary-container: "#FFFCFF"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FCF8FF"
    on-background: "#1C1B24"
    surface: "#FCF8FF"
    surface-dim: "#DCD8E5"
    surface-bright: "#FCF8FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F6F1FF"
    surface-container: "#F0ECF9"
    surface-container-high: "#EAE6F3"
    surface-container-highest: "#E5E0ED"
    on-surface: "#1C1B24"
    surface-variant: "#E4E0F4"
    on-surface-variant: "#474555"
    outline: "#787586"
    outline-variant: "#C8C4D7"
    inverse-surface: "#312F39"
    inverse-on-surface: "#F3EFFC"
    inverse-primary: "#C6C0FF"
  dark:
    primary: "#C6C0FF"
    on-primary: "#2700A1"
    primary-container: "#6D5DF6"
    on-primary-container: "#FFFCFF"
    secondary: "#C6C0FF"
    on-secondary: "#2D2766"
    secondary-container: "#464181"
    on-secondary-container: "#B7B0F9"
    tertiary: "#FFB785"
    on-tertiary: "#502500"
    tertiary-container: "#B75C00"
    on-tertiary-container: "#FFFCFF"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#000000"
    on-background: "#F4F4F5"
    surface: "#000000"
    surface-dim: "#000000"
    surface-bright: "#27272E"
    surface-container-lowest: "#000000"
    surface-container-low: "#0A0A0C"
    surface-container: "#111114"
    surface-container-high: "#18181C"
    surface-container-highest: "#222227"
    on-surface: "#F4F4F5"
    surface-variant: "#27272E"
    on-surface-variant: "#A1A1AA"
    outline: "#71717A"
    outline-variant: "#27272E"
    inverse-surface: "#F4F4F5"
    inverse-on-surface: "#09090B"
    inverse-primary: "#5643DE"
```

## Typography

QuadMart uses a three-font technical pairing: **Space Grotesk** for display and section headlines, **Geist** for crisp UI copy, table rows, and chat messages, and **Space Mono** for prices, hostel block codes, timestamps, and `.edu` verification tags.

```yaml
typography:
  display-lg:
    fontFamily: "Space Grotesk"
    fontSize: 56px
    fontWeight: 700
    lineHeight: 62px
    letterSpacing: -1.5px
  display-lg-mobile:
    fontFamily: "Space Grotesk"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.75px
  headline-lg:
    fontFamily: "Space Grotesk"
    fontSize: 38px
    fontWeight: 600
    lineHeight: 44px
    letterSpacing: -0.8px
  headline-lg-mobile:
    fontFamily: "Space Grotesk"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.5px
  headline-md:
    fontFamily: "Space Grotesk"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.3px
  title-lg:
    fontFamily: "Geist"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Geist"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Geist"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body-md:
    fontFamily: "Geist"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Geist"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Space Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.4px
```

## Layout & Spacing

The landing page uses a centered max-width container (`1152px` / `max-w-6xl`) on desktop with generous vertical section rhythm (`96px` between major feature blocks) and a strict 4px/8px grid. Bento grids use 2-column splits on desktop (`grid-cols-1 md:grid-cols-2`) with uniform `16px`–`24px` gaps, collapsing cleanly to single columns on mobile.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 64px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy relies on **tonal surface steps** and **low-contrast hairline outlines** (`outline-variant` at 1px) rather than drop shadows. Deepest canvas grounds sit at `surface-container-lowest`, main sections at `surface`, bento cards at `surface-container-low`, and nested UI previews inside bento cards at `surface-container` or `surface-container-lowest` with crisp 1px borders.

## Shapes

Cards and preview containers use clean `12px` (`md`) to `16px` (`lg`) corners, while buttons, pills, and category chips use `8px` (`DEFAULT`) or `9999px` (`full`) for interactive distinction.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are crisp and immediate. Hover transitions on table rows, category chips, and buttons resolve in `120ms` using `ease-out`, while tab panel switches settle in `200ms`. Nothing loops or bounces.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Direct, peer-to-peer, practical, and campus-native. Speak like a helpful senior student—clear prices, hostel blocks, and real item names. Avoid corporate SaaS buzzwords.
- **Capitalisation:** Sentence case for headlines, descriptions, and chat messages; title case for category names (`Hostel Stuff`, `ED Kits`, `Mechanical Engg Aprons`, `Chemistry Lab Coats`, `Others`).
- **Button and action labels:** Action-oriented verbs (`Browse Marketplace`, `List an Item`, `Chat Seller`, `Log in with .edu`).
- **Numbers & currency:** Use tabular monospace figures (`₹650`, `₹1,200`, `2m ago`) for prices and timestamps.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
