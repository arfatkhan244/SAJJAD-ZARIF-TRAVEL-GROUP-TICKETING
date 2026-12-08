---
name: Executive Aviation Group Portal
colors:
  surface: '#f8f9ff'
  surface-dim: '#cbdbf5'
  surface-bright: '#f8f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#eff4ff'
  surface-container: '#e5eeff'
  surface-container-high: '#dce9ff'
  surface-container-highest: '#d3e4fe'
  on-surface: '#0b1c30'
  on-surface-variant: '#44474c'
  inverse-surface: '#213145'
  inverse-on-surface: '#eaf1ff'
  outline: '#75777d'
  outline-variant: '#c5c6cd'
  surface-tint: '#525f75'
  primary: '#000000'
  on-primary: '#ffffff'
  primary-container: '#0e1c2f'
  on-primary-container: '#77849c'
  inverse-primary: '#bac7e1'
  secondary: '#426086'
  on-secondary: '#ffffff'
  secondary-container: '#b3d1fd'
  on-secondary-container: '#3b5a7f'
  tertiary: '#000000'
  on-tertiary: '#ffffff'
  tertiary-container: '#002113'
  on-tertiary-container: '#009668'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#d6e3fe'
  primary-fixed-dim: '#bac7e1'
  on-primary-fixed: '#0e1c2f'
  on-primary-fixed-variant: '#3a475c'
  secondary-fixed: '#d3e4ff'
  secondary-fixed-dim: '#aac9f4'
  on-secondary-fixed: '#001c38'
  on-secondary-fixed-variant: '#29486d'
  tertiary-fixed: '#6ffbbe'
  tertiary-fixed-dim: '#4edea3'
  on-tertiary-fixed: '#002113'
  on-tertiary-fixed-variant: '#005236'
  background: '#f8f9ff'
  on-background: '#0b1c30'
  surface-variant: '#d3e4fe'
  surface-canvas: '#F8FAFC'
  surface-subtle: '#F1F5F9'
  accent-emerald: '#10B981'
  accent-emerald-dark: '#059669'
  status-warning: '#F59E0B'
  status-danger: '#D42026'
  airline-cyan: '#009DC5'
  ledger-credit: '#059669'
  ledger-debit: '#D42026'
  border-grid: '#E2E8F0'
typography:
  display-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.015em
  headline-lg-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 15px
    fontWeight: '600'
    lineHeight: 20px
  body-lg:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 22px
  body-md:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
  body-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.02em
  label-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.04em
  data-mono:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '500'
    lineHeight: 16px
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-compact: 0.5rem
  margin: 1.5rem
  margin-mobile: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.75rem
  space-lg: 1rem
  space-xl: 1.5rem
---

## Brand & Style

This design system establishes a high-precision, executive B2B airline group booking and inventory management platform. Built to support travel management companies, consolidators, and group desk agents under high-volume operational pressure, the visual language balances enterprise-grade operational clarity with an authoritative, modern finish. 

The aesthetic is grounded in **Corporate Modernism with Tonal Layering**. It deliberately avoids decorative consumer trends (such as heavy glassmorphism, aggressive gradients, or playful neomorphism) in favor of high visual density, rigorous data alignments, razor-sharp status delineation, and low-cognitive-load information hierarchy. 

Key attributes:
- **Tone:** Authoritative, uncompromisingly dependable, instantaneous, and strictly institutional.
- **Design Philosophy:** Data-first utility. Data density takes precedence over white space, but high typographic legibility and disciplined contrast prevent visual fatigue.
- **Target Persona:** Corporate travel agents, airline desk operators, and group inventory managers navigating bulk PNRs, seat blocks, deposit timelines, and passenger manifests.

## Colors

The color palette centers on an executive maritime foundation: deep midnight navy (`#0B192C`) paired with structural slate blue (`#1E3E62`). Backgrounds stay immaculately clean with sterile, anti-glare canvas tones (`#F8FAFC` and `#F1F5F9`) designed for prolonged screen exposure.

Color functionality:
- **Primary (`#0B192C`):** Applied to primary navigation rails, high-level headers, primary transactional CTAs, and decisive status states.
- **Secondary (`#1E3E62`):** Used for secondary interactive states, focused table headings, selected row highlights, and tertiary button borders.
- **Tertiary (`#10B981`) & Accent Emerald (`#059669`):** Reserved exclusively for confirmed PNRs, ticketed states, positive financial ledger credits, and active inventory availability.
- **Status Warning (`#F59E0B`):** Dedicated to critical operational milestones: time-limit countdowns, pending agent approvals, and deposit deadline thresholds.
- **Status Danger (`#D42026`):** Dedicated to cancellations, voided tickets, failed payments, and unassigned passenger block drops.
- **Airline Cyan (`#009DC5`):** Retained as an operational system accent for active flight routing indicators, segment connections, and PNR search tags.

## Typography

Typography pairs **Plus Jakarta Sans** for structural headers and modal titles with **Inter** for core tabular data, ledger numbers, labels, and forms.

Implementation rules:
- **Numeric & Financial Uniformity:** In data tables and financial ledgers, enable tabular figures (`font-variant-numeric: tabular-nums`) across all instances of Inter to guarantee vertical decimal alignment.
- **Flight & PNR Identifiers:** Airline sector routing (e.g., `JED-DAC`, `DXB-LHE`), booking references, and e-ticket numbers must leverage uppercase styling with standard letter tracking (`label-sm`).
- **Hierarchy Distinction:** Section headings employ `Plus Jakarta Sans` with negative letter-spacing for structural anchoring, while interactive cells and grid headers utilize `Inter` in regular and semi-bold weights.

## Layout & Spacing

The portal uses a structured **12-column fluid grid system** with fixed outer sidebars (navigation rail width: 240px desktop, collapsed to 64px icon-only on compact displays). 

Layout patterns:
- **Desktop (>= 1280px):** 12-column grid, 16px (`1rem`) gutters, 24px (`1.5rem`) outer canvas margins. Multi-column financial ledgers and flight manifest data tables expand horizontally to capture full terminal width.
- **Tablet / Small Desktop (768px – 1279px):** 8-column grid, 16px gutters, 16px margins. Filter sidebars collapse into slide-out drawers; data tables enable sticky horizontal scrolling with fixed left-most PNR identifier columns.
- **Mobile (< 768px):** 4-column fluid layout, 8px (`0.5rem`) gutters, 16px margins. Data grids transition to card-based ledger items with expandable accordions for passenger breakdowns.
- **Density System:** Standard components leverage a compact 4px base increment (`space-xs: 4px`, `space-sm: 8px`, `space-md: 12px`, `space-lg: 16px`). Table row heights default to a streamlined 40px for maximum data visibility per viewport.

## Elevation & Depth

To maintain high data integrity and print predictability, elevation relies on **subtle tonal surface tiers and hairline low-contrast outlines** rather than diffuse multi-layered drop shadows.

- **Level 0 (Canvas Base):** Base workspace background set to `#F8FAFC`.
- **Level 1 (Surface Cards & Table Containers):** Pure `#FFFFFF` surface bounded by a crisp 1px border (`#E2E8F0`). Flat elevation; no shadow.
- **Level 2 (Dropdowns, Popovers & Context Menus):** Pure `#FFFFFF` background with a 1px border (`#CBD5E1`) and a disciplined ambient shadow: `box-shadow: 0 4px 12px -2px rgba(11, 25, 44, 0.08), 0 2px 6px -1px rgba(11, 25, 44, 0.04)`.
- **Level 3 (Modal Dialogs & Passenger Upload Drawers):** Elevated overlay surfaces surrounded by a full backdrop blackout (`rgba(11, 25, 44, 0.5)` with `backdrop-filter: blur(2px)`). Modals take a sharp structural shadow: `0 20px 25px -5px rgba(11, 25, 44, 0.15)`.
- **Level 4 (Sticky Flight Summary Bars & Urgent Action Strips):** Surface pinned to bottom or top of viewport with a high-contrast top/bottom border (`#CBD5E1`) and a 1px directional shadow.

## Shapes

The interface implements a strict **Soft (`1`)** shape language (base radius 4px / `0.25rem`). This geometric discipline reflects corporate software precision, avoids wasted screen pixels in dense tabular grids, and prevents casual, consumer-app rounding.

- **Base Elements (Buttons, Inputs, Checkboxes, Table Rows):** 4px border radius (`0.25rem`).
- **Cards & Data Tables:** 6px to 8px border radius (`rounded-lg: 0.5rem`) on parent containers, keeping internal cell dividers square.
- **Status Badges & Countdown Chips:** 4px radius (`0.25rem`) with 1px inset borders to maintain a structured badge aesthetic over circular pills.
- **Printable E-Tickets & Vouchers:** Strict 0px to 4px boundaries, incorporating dashed divider lines (`border-style: dashed`) along perforation boundaries.

## Components

### Buttons
- **Primary:** Background `#0B192C`, text `#FFFFFF`, 4px radius, font `label-md`. Hover: `#1E3E62`. Active: `#070F1A`.
- **Secondary:** Surface `#FFFFFF`, border 1px solid `#CBD5E1`, text `#1E3E62`. Hover: `#F1F5F9`.
- **Action Emerald (Ticketing / Confirm):** Background `#10B981`, text `#FFFFFF`. Hover: `#059669`.
- **Action Danger (Void / Cancel):** Background `#FFFFFF`, border 1px solid `#D42026`, text `#D42026`. Hover: `#FEF2F2`.

### Status Badges & Countdown Clocks
- **Confirmed / Ticketed:** Background `#ECFDF5`, text `#065F46`, border 1px solid `#A7F3D0`.
- **Pending / Time-Limit Alert:** Background `#FFFBEB`, text `#92400E`, border 1px solid `#FDE68A`. Accompanied by a monospaced countdown clock icon indicator.
- **Cancelled / Expired:** Background `#FEF2F2`, text `#991B1B`, border 1px solid `#FECACA`.
- **Group Capacity Meter:** Monospaced fraction tags (e.g., `42/50 SEATS`) housed in `#F1F5F9` capsules with a proportional fill bar using `#009DC5`.

### Data Tables & Ledgers
- **Header:** Background `#F8FAFC`, text `#64748B`, font `label-sm`, uppercase, height 36px, border-bottom 1px solid `#CBD5E1`.
- **Row:** Height 40px (compact) to 48px (standard), background `#FFFFFF`, alternating striping `#F8FAFC` optional for 50+ row logs. Hover: `#F1F5F9`.
- **Numeric Cells:** Tabular numbers right-aligned. Negative/Debit values in `#D42026`, positive/Credit deposits in `#059669`.

### Form Inputs & Search Fields
- **Default State:** Height 36px, background `#FFFFFF`, border 1px solid `#CBD5E1`, text `#0B192C`, placeholder `#94A3B8`. Padding: 8px 12px.
- **Focus State:** Border 1px solid `#1E3E62`, box-shadow `0 0 0 2px rgba(30, 62, 98, 0.15)`.
- **Sector Input (Origin/Destination):** High-density paired segment inputs featuring linked connecting lines with standard IATA 3-letter codes capitalized.

### Ticket Print & Manifest Layout
- **Voucher Surface:** `#FFFFFF` background, printable media container bounded by 1px solid `#CBD5E1`.
- **Perforations:** 1px horizontal dashed border separating passenger ticket receipt from agency audit coupon.
- **Barcode & QR Holder:** High-contrast bordered perimeter (`#E2E8F0`) with dedicated baseline spacing for scanner calibration.

### Navigation Tabs
- **Segmented Portal Tabs:** Horizontal strip embedded inside page headers. Active tab has an underline of 2px solid `#0B192C` with font weight 600, while inactive tabs carry `#64748B` on transparent backgrounds.