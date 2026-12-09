# BEESOFT Admin Dashboard — Design Reference

**Source:** beeejoy.com — `apps/web/app/admin/page.tsx` and supporting components
**Purpose:** Reference for redesigning another website's admin dashboard using the same design language.
**Scope:** Read-only analysis. No source code, database, or Vercel changes made.

---

## 1. Design Philosophy

- **Dark-first admin UI** (`color-scheme: dark`) with opt-in light theme via `.light` class on `<html>`.
- Admin scope is **isolated** from public theme customizations via `.admin-scope` CSS class that locks zinc/amber palette and system fonts regardless of public branding settings.
- Brand color: **Amber** (`#f59e0b`, RGB 245 158 11) used for accents, primary actions, highlights, and attention states.
- Neutral palette: **Zinc** driven by CSS variables, fully invertible between dark/light themes.
- Font: System UI stack (`-apple-system`, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif) for admin; public-facing fonts configurable via branding presets.
- Icon library: **lucide-react** throughout.

---

## 2. Color Tokens

### Tailwind Config (`apps/web/tailwind.config.ts`)

| Token | Dark (CSS var) | Fallback HEX | Notes |
|-------|---------------|--------------|-------|
| zinc-50 | `var(--zinc-50)` | `#fafafa` | |
| zinc-100 | `var(--zinc-100)` | `#f4f4f5` | |
| zinc-200 | `var(--zinc-200)` | `#e4e4e7` | |
| zinc-300 | `var(--zinc-300)` | `#d4d4d8` | |
| zinc-400 | `var(--zinc-400)` | `#a1a1aa` | muted text/borders |
| zinc-500 | `var(--zinc-500)` | `#71717a` | secondary text |
| zinc-600 | `var(--zinc-600)` | `#52525b` | |
| zinc-700 | `var(--zinc-700)` | `#3f3f46` | card bg, hover surfaces |
| zinc-800 | `var(--zinc-800)` | `#27272a` | borders |
| zinc-900 | `var(--zinc-900)` | `#18181b` | card/surface bg |
| zinc-950 | `var(--zinc-950)` | `#09090b` | page bg, inputs, light theme inverts |
| amber-300 | `var(--amber-300)` | `252 211 77` | |
| amber-400 | `var(--amber-400)` | `251 191 36` | |
| amber-500 | `var(--amber-500)` | `#f59e0b` | **brand primary** |
| amber-600 | `var(--amber-600)` | `217 119 6` | |

### Default Theme Colors (`apps/web/lib/branding.ts`)

| Key | Default HEX | Role |
|-----|-------------|------|
| primary | `#fbbf24` (amber-400) | Brand identity |
| secondary | `#f59e0b` (amber-500) | Brand secondary |
| accent | `#d97706` (amber-600) | Accent/deep amber |
| page_bg | `#09090b` (zinc-950) | Page background |
| surface_bg | `#18181b` (zinc-900) | Surface/card background |
| text_primary | `#f4f4f5` (zinc-100) | Primary text |
| text_muted | `#71717a` (zinc-500) | Muted text |
| button_bg | `#f59e0b` (amber-500) | Primary button bg |
| button_text | `#09090b` (zinc-950) | Primary button text |
| border | `#27272a` (zinc-800) | Border color |

### Status Colors (used for badges/indicators)

| Status | bg | text | border |
|--------|----|------|--------|
| Active / Approved / Paid / Emerald | `bg-emerald-500/10` | `text-emerald-400` | `border-emerald-500/30` |
| Pending / Amber | `bg-amber-500/10` | `text-amber-400` | `border-amber-500/30` |
| Disabled / Zinc | `bg-zinc-800` | `text-zinc-400` | `border-zinc-700` |
| Rejected / Rose | `bg-rose-500/10` | `text-rose-400` | `border-rose-500/30` |
| Suspended / Rose | `bg-rose-600/20` | `text-rose-300` | `border-rose-500/40` |

---

## 3. Typography

### Font Families (`apps/web/lib/branding.ts`)

| Preset | Value | Google Font |
|--------|-------|-------------|
| System Default | `system-ui, -apple-system, sans-serif` | — |
| Inter | `'Inter', sans-serif` | Inter |
| Poppins | `'Poppins', sans-serif` | Poppins |
| Roboto | `'Roboto', sans-serif` | Roboto |
| Open Sans | `'Open Sans', sans-serif` | Open+Sans |
| Montserrat | `'Montserrat', sans-serif` | Montserrat |
| Lato | `'Lato', sans-serif` | Lato |
| Nunito | `'Nunito', sans-serif` | Nunito |
| Raleway | `'Raleway', sans-serif` | Raleway |
| Source Sans 3 | `'Source Sans 3', sans-serif` | Source+Sans+3 |
| DM Sans | `'DM Sans', sans-serif` | DM+Sans |
| Space Grotesk | `'Space Grotesk', sans-serif` | Space+Grotesk |
| Outfit | `'Outfit', sans-serif` | Outfit |
| Plus Jakarta Sans | `'Plus Jakarta Sans', sans-serif` | Plus+Jakarta+Sans |
| JetBrains Mono | `'JetBrains Mono', monospace` | JetBrains+Mono |

### Admin Font Stack (`.admin-scope`, `globals.css`)

```css
font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
```

### Type Scale & Usage

| Size | Class | Use |
|------|-------|-----|
| 9px | `text-[9px]` | Labels, badges, meta data |
| 10px | `text-[10px]` | Small hints, table headers |
| 11px | `text-[11px]` | Captions, hints, badge text |
| xs | `text-xs` | Form labels, button text |
| sm | `text-sm` | Body copy |
| base | `text-base` | Section headings (h2-h3) |
| lg | `text-lg` | Page titles (h1-h2) |
| xl | `text-xl` | Wordmark fallback |
| 2xl | `text-2xl` | Page hero headings |
| 3xl | `text-3xl` | Stat card values |

### Font Weights

- `font-bold` — section labels, stat card values
- `font-extrabold` — stat card numbers, page titles
- `font-black` — hero headings, button text on amber bg
- `font-semibold` — nav links, dropdown items
- `font-medium` — secondary labels

### Text Colors

| Role | Dark class | Light override |
|------|-----------|----------------|
| Primary text | `text-white` | `text-[#18181b]` |
| Secondary text | `text-zinc-300` / `text-zinc-400` | — |
| Muted text | `text-zinc-500` | — |
| Dim text | `text-zinc-600` | — |
| Brand accent | `text-amber-400` | `text-[#b45309]` |
| Success | `text-emerald-400` / `text-emerald-300` | — |
| Error | `text-rose-400` / `text-rose-300` | — |
| Button text on amber | `text-zinc-950` | stays white via `.light` rules |

---

## 4. Layout System

### Page Container

```tsx
<div className="admin-scope mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
```

- `admin-scope` isolates theme from public branding.
- `max-w-7xl` max width.
- Responsive padding: `px-4` → `sm:px-6`.
- Vertical padding: `py-8` → `lg:py-10`.

### Page Header Pattern

```tsx
<div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
  <div>
    <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-400">
      <ShieldCheck className="h-3.5 w-3.5" />
      <span>Single Admin Control Panel</span>
    </div>
    <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Marketplace Management</h1>
    <p className="mt-1.5 text-xs text-zinc-400">Logged in as <span className="font-mono text-zinc-200">{user.email}</span></p>
  </div>
  <div className="flex items-center gap-2">...</div>
</div>
```

- Badge label: rounded-full, amber-500/10 bg, border-amber-500/30, text-amber-400, 11px, uppercase, tracking-wider.
- H1: `mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl`.
- Subtitle: `mt-1.5 text-xs text-zinc-400`.

### Section Header Pattern

```tsx
<div className="border-b border-zinc-800 pb-3">
  <h2 className="text-lg font-bold text-white">Section Title</h2>
  <p className="text-xs text-zinc-400 mt-1">Description</p>
</div>
```

### Card Container (standard)

```tsx
<div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
```

Variants:
- `bg-zinc-900/40` — lighter card (hero editor, preview boxes)
- `bg-zinc-900/60` — slightly stronger (branding header)
- `bg-zinc-950/40` — very light (empty states)
- `bg-zinc-950/70` — muted info box
- `bg-zinc-950/60` — footer/info panels
- `bg-zinc-900/30` — empty state card

### Grid Layouts

| Pattern | Classes | Use |
|---------|---------|-----|
| 2-col sm | `grid gap-4 sm:grid-cols-2` | Stat cards, filter bars |
| 4-col lg | `lg:grid-cols-4` | Stat cards |
| 3-col lg | `lg:grid-cols-3` | Pricing plans, ranked lists |
| 12-col split | `lg:grid-cols-12` | Left col 7 + right col 5 (editors) |
| 2-col equal | `lg:grid-cols-2` | Branding icon + wordmark columns |

### Sidebar Navigation

```tsx
<aside className={`hidden lg:block shrink-0 ${sidebarCollapsed ? "lg:w-16" : "lg:w-60"} lg:sticky lg:top-6 lg:self-start`}>
  <nav className="flex flex-col gap-5 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3 shadow-sm">
```

- Collapsed width: `lg:w-16` (icons only).
- Expanded width: `lg:w-60`.
- Sticky at top: `lg:sticky lg:top-6`.
- Nav items: `group flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all`
- Active state: `bg-amber-500/10 text-amber-300 border border-amber-500/25 shadow-sm`, icon `text-amber-400`
- Inactive state: `text-zinc-400 hover:text-white hover:bg-zinc-800/70 border border-transparent`, icon `text-zinc-500 group-hover:text-zinc-300`
- Badges: `ml-auto rounded-full bg-amber-500 px-1.5 py-0.5 text-[9px] font-black text-zinc-950`

### Mobile Drawer

- Trigger: `lg:hidden inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-300 shadow-sm`
- Overlay: `fixed inset-0 z-50 bg-black/60 lg:hidden`
- Drawer panel: `h-full w-72 overflow-y-auto bg-zinc-900 p-4`
- Group labels: `px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500`
- Items: `flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors`
  - Active: `bg-amber-500/10 text-amber-400 border border-amber-500/30`
  - Inactive: `text-zinc-300 hover:bg-zinc-800`

---

## 5. Spacing Scale

| Token | Value | Usage |
|-------|-------|-------|
| gap-0.5 | 2px | Tight element grouping |
| gap-1 | 4px | |
| gap-1.5 | 6px | Button + label, tight flex |
| gap-2 | 8px | Default flex gap |
| gap-3 | 12px | Section spacing, card gaps |
| gap-4 | 16px | Grid gap, section margins |
| gap-5 | 20px | Card internal spacing |
| gap-6 | 24px | Major section spacing |
| gap-8 | 32px | Large section spacing |
| gap-10 | 40px | Product tab columns |
| p-3 / p-4 / p-5 / p-6 / p-8 / p-12 | Card padding |
| py-1 / py-1.5 / py-2 / py-2.5 / py-3 / py-4 / py-5 / py-6 / py-12 / py-16 / py-20 | Vertical padding |
| px-2 / px-2.5 / px-3 / px-3.5 / px-4 / px-5 / px-6 | Horizontal padding |
| mb-1 / mb-1.5 / mb-2 / mb-3 / mb-4 / mb-5 / mb-6 | Margins bottom |
| mt-1 / mt-0.5 / mt-1.5 / mt-2 / mt-3 / mt-4 | Margins top |

---

## 6. Border Radius & Shadows

| Class | Value | Use |
|-------|-------|-----|
| `rounded-lg` | 0.5rem | Buttons, inputs, dropdowns |
| `rounded-xl` | 0.75rem | Cards, modals, nav items |
| `rounded-2xl` | 1rem | Page cards, major containers |
| `rounded-full` | 9999px | Badges, pills, avatar wrappers |

| Class | Value | Use |
|-------|-------|-----|
| `shadow-sm` | small | Sidebar nav |
| `shadow-md` | medium | Amber buttons |
| `shadow-xl` | large | Video containers |
| `shadow-2xl` | extra large | Modals |
| `shadow-black/40` ~ `shadow-black/80` | Color-tinted shadows | Amber buttons (`shadow-amber-500/20`), modals (`shadow-black/80`) |

---

## 7. Component Library Reference

### Buttons

**Primary Amber Button** (used for Save, Create, Submit, Upload):
```tsx
className="rounded-xl bg-amber-500 py-3 text-xs font-bold text-zinc-950 shadow-md shadow-amber-500/20 hover:bg-amber-400 transition-all flex items-center justify-center gap-2"
```
Variants:
- `py-2.5` — shorter (branding upload forms)
- `py-2` — compact (pricing plan save)
- `w-full` — full width
- `disabled:opacity-50` / `disabled:opacity-40` — disabled state
- `cursor-pointer disabled:cursor-not-allowed`

**Secondary Border Button** (Cancel, Discard, Load Defaults):
```tsx
className="rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-300 hover:border-zinc-600 hover:text-white transition-all"
```

**Ghost Border Button** (Refresh, View, Membership):
```tsx
className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-300 hover:border-zinc-700 hover:text-white transition-all"
```
- Header refresh variant adds `bg-zinc-900/60` and `shadow-sm`.

**Danger / Rose Button** (Reject, Remove):
```tsx
className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-400 hover:bg-rose-500/20 transition-all"
```

**Success / Emerald Button** (Approve):
```tsx
className="rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400 shadow-md shadow-emerald-500/20 flex items-center gap-1.5"
```

**Icon-only buttons** (Edit, Delete, Download, ExternalLink, Eye):
```tsx
className="rounded-lg border border-zinc-800 bg-zinc-900 p-2 text-zinc-400 hover:border-zinc-700 hover:text-white transition-colors"
```
- Delete hover: `hover:border-rose-500/40 hover:text-rose-400`
- Loading state shows `<Loader2 className="h-4 w-4 animate-spin" />` inside.

### Form Inputs

**Text Input:**
```tsx
className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
```

**Textarea:**
```tsx
className="w-full resize-y rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm leading-6 text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
```

**Select:**
```tsx
className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-zinc-100 focus:border-amber-500 focus:outline-none cursor-pointer"
```

**Number Input (pricing):**
```tsx
className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm font-semibold text-white focus:border-amber-500 focus:outline-none"
```

**File Input:**
```tsx
className="block w-full text-xs text-zinc-400 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border file:border-zinc-700 file:bg-zinc-800 file:text-xs file:font-semibold file:text-zinc-200 hover:file:bg-zinc-700 cursor-pointer"
```
- Video/file inputs add `file:border-0`.

**Label:**
```tsx
<label className="block font-bold uppercase text-zinc-400 mb-1.5">Label Name</label>
```
Smaller variant: `text-xs font-bold uppercase text-zinc-400 mb-2`.

**Checkbox:**
```tsx
className="h-4 w-4 accent-amber-500 rounded cursor-pointer"
```
Small toggle variant: `h-3.5 w-3.5 accent-amber-500 rounded cursor-pointer`.

**Toggle Switch** (hero animation behavior):
```tsx
// Track
className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${enabled ? "bg-amber-500" : "bg-zinc-700"}`}
// Thumb
className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${enabled ? "left-[22px]" : "left-0.5"}`}

### Range Slider

Component: `BrandingSizeSlider` in `page.tsx`, styled via CSS class `.beejoy-range` in `globals.css`:

```css
.beejoy-range {
  appearance: none;
  width: 100%;
  height: 6px;
  border-radius: 9999px;
  background: linear-gradient(to right, #d97706 0%, #fbbf24 var(--range-fill, 0%), #27272a var(--range-fill, 0%), #27272a 100%);
  outline: none;
  cursor: pointer;
  transition: filter 0.15s ease;
}
.beejoy-range::-webkit-slider-thumb {
  width: 18px; height: 18px; border-radius: 9999px;
  background: #fbbf24; border: 2px solid #18181b;
  box-shadow: 0 0 0 1px rgba(251,191,36,0.35), 0 2px 8px rgba(0,0,0,0.6);
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}
.beejoy-range:hover::-webkit-slider-thumb { transform: scale(1.08); }
.beejoy-range:active::-webkit-slider-thumb { transform: scale(1.18); box-shadow: 0 0 0 5px rgba(251,191,36,0.18), 0 2px 10px rgba(0,0,0,0.7); }
.beejoy-range:focus-visible { box-shadow: 0 0 0 3px rgba(251,191,36,0.25); }
.beejoy-range:disabled { opacity: 0.5; cursor: not-allowed; }
```

- Live value badge: `rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[11px] font-mono font-semibold text-amber-400 tabular-nums`
- Range min/max labels: `mt-1.5 flex items-center justify-between text-[10px] font-mono text-zinc-600`
- Hint: `mt-1.5 text-[11px] leading-5 text-zinc-500`

---

## 8. Feedback & Status Patterns

### Toast-like Feedback Banner (top of content area)

```tsx
{feedback && (
  <div className={`mb-6 flex items-start gap-3 rounded-xl border p-4 text-sm ${feedback.type === "success"
    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
    : "border-rose-500/30 bg-rose-500/10 text-rose-300"}`}>
    {feedback.type === "success" ? (
      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400 mt-0.5" />
    ) : (
      <XCircle className="h-5 w-5 shrink-0 text-rose-400 mt-0.5" />
    )}
    <span className="text-xs font-medium">{feedback.message}</span>
  </div>
)}
```

### Error Box (inline form errors)

```tsx
<div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
  <span>{error}</span>
</div>
```

### Success Box

```tsx
<div className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
  <span>{successMessage}</span>
</div>
```

### Empty State

```tsx
<div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-12 text-center">
  <Icon className="h-12 w-12 text-zinc-600 mx-auto mb-3" />
  <h3 className="text-base font-bold text-white">No items yet</h3>
  <p className="mt-1 text-xs text-zinc-400">Description text.</p>
</div>
```

### Loading State

```tsx
<div className="py-20 flex justify-center">
  <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
</div>
```

Inline loading: `<Loader2 className="h-4 w-4 animate-spin" />` inside button.

---

## 9. Badges & Tags

### Status Badge (pill)
```tsx
<span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${statusColors}`}>
  {status}
</span>
```

Status color variants:
- Active: `bg-emerald-500/10 text-emerald-400 border border-emerald-500/30`
- Pending: `bg-amber-500/10 text-amber-400 border border-amber-500/30`
- Disabled: `bg-zinc-800 text-zinc-400 border border-zinc-700`
- Rejected: `bg-rose-500/10 text-rose-400 border border-rose-500/30`

### Stat Card Count Badge
```tsx
<span className="ml-auto rounded-full bg-amber-500 px-1.5 py-0.5 text-[9px] font-black text-zinc-950">{badge}</span>
```

### Label Chips
```tsx
<span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium tracking-wide text-amber-400 uppercase">Software Store</span>
```

### Custom Override Badge (admin branding/settings)
```tsx
<span className="rounded bg-amber-500/10 border border-amber-500/30 px-1.5 py-0.5 text-[9px] font-bold text-amber-400">Custom Override</span>
```

---

## 10. Tables & List Rows

### Product List Row (products tab)

```tsx
<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 hover:border-zinc-700 transition-all">
```

- Thumbnail: `h-14 w-14 rounded-xl object-cover bg-zinc-950 border border-zinc-800 shrink-0`
- Title: `h4 className="text-sm font-bold text-white"`
- Status badge (published/draft): emerald or zinc variant
- Meta line: `text-[11px] text-zinc-400` with font-mono slug, price, WhatsApp
- Actions: icon-only buttons (Eye, Download, ExternalLink, Edit2, Trash2) in `flex items-center gap-1.5`

### Seller List Row (sellers tab)

```tsx
<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 hover:border-zinc-700 transition-all">
```

- Status badges stacked: active (emerald), pending (amber), suspended (rose), plan (zinc), free basic (emerald/rose/zinc)
- Action buttons: View (border), Membership (border), Approve/Suspend/Re-activate (solid variants)

### Review Card (reviews tab)

```tsx
<div className="rounded-2xl border border-amber-500/30 bg-zinc-900/60 p-6 space-y-5">
```

- Amber border to indicate pending attention.
- Thumbnail, title with "Pending Review" badge, price (amber `text-xl font-black text-amber-400`), description box, info grid (WhatsApp, Demo Video, Package), action buttons (Request Changes / Approve & Publish).

### Financial Table (financial tab)

- Header: `hidden lg:grid grid-cols-[1fr_1.2fr_1fr_0.8fr_1fr_0.8fr_1.4fr] gap-3 px-5 py-3 border-b border-zinc-800 bg-zinc-900`
- Header cells: `text-[11px] font-bold uppercase tracking-wider text-zinc-500`
- Rows: `border-b border-zinc-800/60 last:border-b-0 px-5 py-4 hover:bg-zinc-800/30 transition-colors`
- Mobile layout: stacked flex with status badge and action buttons
- Status badge colors: pending (amber), approved (blue), paid (emerald), rejected (rose)

---

## 11. Modals & Overlays

### Modal Container (CheckoutModal, AuthModal)

```tsx
<div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-sm animate-in fade-in duration-200">
  <div className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/95 p-8 shadow-2xl shadow-black/80" onClick={(e) => e.stopPropagation()}>
```

- Backdrop: `bg-zinc-950/80 backdrop-blur-sm`
- Panel: `rounded-2xl border border-zinc-800 bg-zinc-900/95 p-8 shadow-2xl shadow-black/80`
- Max width: `max-w-lg` (checkout) / `max-w-md` (auth)
- Close button: absolute top-5 right-5, `text-zinc-400 hover:text-white transition-colors p-1 rounded-lg hover:bg-zinc-800`
- Auth modal adds ambient glow: `absolute -top-24 -left-24 h-48 w-48 rounded-full bg-amber-500/10 blur-3xl pointer-events-none` (both corners)

### Auth Modal Tab Switch

```tsx
<div className="flex rounded-xl bg-zinc-950/80 p-1 mb-6 border border-zinc-800">
  <button className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer ${active ? "bg-amber-500 text-zinc-950 shadow-sm" : "text-zinc-400 hover:text-white"}`}>
```

### Membership Modal (inline in page.tsx)

```tsx
<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
  <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 p-6 space-y-4 shadow-2xl">
```

---

## 12. Navigation Patterns

### Admin Sidebar Groups

Groups defined as `{ label, items: [{ key, label, Icon, badge? }][] }`:

| Group | Items |
|-------|-------|
| Overview | Dashboard (LayoutDashboard), Website Analytics (BarChart3) |
| Product Management | All Products (Package), Pending Reviews (Clock, badge) |
| Seller Management | Sellers & Applications (Users, badge) |
| Payments & Membership | Membership Payments (CreditCard, badge) |
| Financial Management | Financial Management (Banknote) |
| Website Customization | Homepage Animation (Sparkles), VR Visor Video (Glasses), Hero Media (Clapperboard), Hero Content (Image), Site Branding (Palette) |

### Top Navigation Bar (Navbar.tsx)

```tsx
<header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-md">
```

- Container: `mx-auto flex max-w-7xl items-center justify-between px-6 py-4`
- Brand link: `flex items-center gap-3 group`
- Icon wrapper: `flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-900 border border-zinc-800 p-1.5 shadow-lg shadow-black/40 group-hover:border-amber-500/40 transition-all overflow-hidden`
- Fallback icon: `bg-gradient-to-br from-amber-400 to-amber-600 font-black text-zinc-950 shadow-lg shadow-amber-500/20 group-hover:shadow-amber-500/30`
- Wordmark: `h-6 w-auto max-w-[160px] shrink-0 object-contain group-hover:opacity-90 transition-opacity`
- Fallback wordmark: `text-xl font-bold tracking-tight text-white group-hover:text-amber-400 transition-colors`
- Tag chip: `rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium tracking-wide text-amber-400 uppercase`
- Nav links: `hover:text-amber-400 transition-colors flex items-center gap-1.5`
- Admin/Seller links: `text-amber-400 hover:text-amber-300 font-semibold`
- Divider: `h-4 w-px bg-zinc-800`
- ThemeToggle: `flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/80 text-zinc-400 transition-all hover:border-amber-500/50 hover:text-amber-400`

### User Dropdown (Navbar)

- Trigger: `flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/80 px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-amber-500/50 hover:text-white transition-all`
- Avatar: `flex h-5 w-5 items-center justify-center rounded-full bg-amber-500/20 text-[10px] font-bold text-amber-400`
- Role badge: `rounded bg-amber-500/20 px-1 py-0.2 text-[9px] font-bold text-amber-400 uppercase` (Admin), emerald variant for Seller
- Dropdown menu: `absolute right-0 mt-2 w-52 rounded-xl border border-zinc-800 bg-zinc-900 p-1.5 shadow-xl shadow-black/60 z-50 animate-in fade-in zoom-in-95 duration-100`
- Header section: `px-3 py-2 border-b border-zinc-800/80 mb-1` with `text-[11px] font-medium text-zinc-400` label and `text-xs font-semibold text-white truncate` email
- Menu items: `flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors mb-1`
  - Active/role-based: `text-amber-400 bg-amber-500/10 hover:bg-amber-500/20`
  - Generic: `text-zinc-300 hover:bg-zinc-800 hover:text-white`
  - Sign out: `text-rose-400 hover:bg-rose-500/10`

---

## 13. Theme System

### Dark Theme (`globals.css :root`)

```css
--background: #09090b;
--foreground: #f4f4f5;
color-scheme: dark;
--zinc-50: 250 250 250;
--zinc-100: 244 244 245;
--zinc-200: 228 228 231;
--zinc-300: 212 212 216;
--zinc-400: 161 161 170;
--zinc-500: 113 113 122;
--zinc-600: 82 82 91;
--zinc-700: 63 63 70;
--zinc-800: 39 39 42;
--zinc-900: 24 24 27;
--zinc-950: 9 9 11;
--amber-300: 252 211 77;
--amber-400: 251 191 36;
--amber-500: 245 158 11;
--amber-600: 217 119 6;
```

### Light Theme (`.light` class inverts zinc)

```css
.light {
  --background: #ffffff;
  --foreground: #18181b;
  color-scheme: light;
  --zinc-50: 9 9 11;
  --zinc-100: 24 24 27;
  --zinc-200: 39 39 42;
  --zinc-300: 63 63 70;
  --zinc-400: 82 82 91;
  --zinc-500: 113 113 122;
  --zinc-600: 161 161 170;
  --zinc-700: 212 212 216;
  --zinc-800: 228 228 231;
  --zinc-900: 244 244 245;
  --zinc-950: 255 255 255;
}
```

### Light Theme Text Overrides

- `.light .text-white` → `#18181b`
- `.light .text-amber-400` → `#b45309` (deeper for readability on white)
- `.light .text-emerald-400` → `#059669`
- `.light .text-rose-400` → `#e11d48`
- Saturated colored buttons keep white text in light mode.

### Theme Transition

```css
html, body { transition: background-color 160ms ease, color 160ms ease; }
*, *::before, *::after { transition-property: background-color, border-color, color, fill, stroke, outline-color, text-decoration-color; transition-duration: 160ms; transition-timing-function: ease; }
```

### Theme Toggle (ThemeToggle.tsx)

- Toggle storage: `localStorage` key `beeejoy-theme`
- Event: `window.dispatchEvent(new Event("beeejoy-theme-change"))`
- Button: `flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/80 text-zinc-400 transition-all hover:border-amber-500/50 hover:text-amber-400`
- Icons: `Moon` (dark) / `Sun` (light), `h-4 w-4`

### Admin Scope Isolation (`.admin-scope`)

Locks zinc palette to dark values, forces system fonts, forces amber buttons to `rgb(245 158 11)` with `zinc-950` text. Applied to the admin page root div.

---

## 14. Analytics Panel Patterns

### StatCard (WebsiteAnalyticsPanel.tsx)

```tsx
<div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
  <div className="flex items-center justify-between">
    <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">{label}</span>
    <span className="text-amber-400">{icon}</span>
  </div>
  <p className="mt-3 text-3xl font-extrabold tracking-tight text-white">{value}</p>
  <p className="mt-1 text-[11px] text-zinc-500">{hint}</p>
</div>
```

### RankedList

```tsx
<div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
  <div className="flex items-center gap-2 border-b border-zinc-800 pb-3">
    <span className="text-amber-400">{icon}</span>
    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">{title}</h3>
  </div>
  <ul className="mt-3 space-y-2">
    <li className="flex items-start justify-between gap-3 rounded-xl border border-zinc-800/70 bg-zinc-950/40 px-3 py-2">
      <div className="min-w-0">
        <span className="mr-2 text-[10px] font-bold text-zinc-600">{rank}</span>
        <span className="break-all text-xs font-semibold text-zinc-200 hover:text-amber-400">{label}</span>
        <p className="mt-0.5 text-[10px] text-zinc-500">{visitors} unique visitors</p>
      </div>
      <span className="shrink-0 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px] font-bold text-amber-400">{visits} visits</span>
    </li>
  </ul>
</div>
```

### SVG Bar Chart (DailyChart)

- Plain SVG bars, no chart library.
- Amber bars (`fill-amber-500/80`) for visits, zinc bars (`fill-zinc-600`) for unique visitors.
- Axis line: `stroke="rgb(39 39 42)"` (zinc-800).
- Legend: `h-2.5 w-2.5 rounded-sm` color swatches.

### Filter Bar (analytics)

```tsx
<div className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 sm:flex-row sm:items-end sm:justify-between">
```

- Range preset buttons: `rounded-xl border px-3.5 py-2 text-xs font-bold transition-all`
  - Active: `border-amber-500/30 bg-amber-500/10 text-amber-400`
  - Inactive: `border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-white`
- Date inputs: `mt-1 block rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 focus:border-amber-500 focus:outline-none`
- Refresh button: `inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-300 transition-all hover:border-zinc-700 hover:text-white disabled:opacity-50`

---

## 15. Icons Used (lucide-react)

| Icon | Component | Usage |
|------|-----------|-------|
| LayoutDashboard | LayoutDashboard | Dashboard nav, mobile menu |
| BarChart3 | BarChart3 | Analytics nav, chart legend |
| Package | Package | Products nav, placeholder icon |
| Clock | Clock | Pending reviews nav |
| Users | Users | Sellers nav |
| CreditCard | CreditCard | Membership payments nav |
| Banknote | Banknote | Financial nav |
| Sparkles | Sparkles | Animation nav, featured badges |
| Glasses | Glasses | Visor video nav, live preview label |
| Clapperboard | Clapperboard | Hero media nav |
| Image | ImageIcon | Hero content nav |
| Palette | Palette | Branding nav, color palette label |
| Type | Type | Hero content nav, typography label |
| Save | Save | Save buttons |
| Upload | Upload | Upload buttons |
| Loader2 | Loader2 | Loading spinners |
| CheckCircle2 | CheckCircle2 | Success feedback, active states |
| XCircle | XCircle | Error feedback |
| AlertCircle | AlertCircle | Error boxes, migration notices |
| Trash2 | Trash2 | Delete buttons |
| Edit2 | Edit2 | Edit buttons |
| Download | Download | Admin download |
| ExternalLink | ExternalLink | View on website, preview homepage |
| Eye / EyeOff | Eye, EyeOff | Publish toggle, enable/disable |
| ShieldAlert | ShieldAlert | Admin nav, admin control panel link |
| ShieldCheck | ShieldCheck | Security badges, auth modal |
| UserCircle2 | UserCircle2 | Seller preview |
| Wallet | Wallet | Financial stat |
| TrendingUp | TrendingUp | Financial stat, visitors icon |
| Globe | Globe | Returning visitors, traffic sources |
| Store | Store | Seller dashboard links |
| Plus | Plus | Add phrase |
| ArrowUp / ArrowDown | ArrowUp, ArrowDown | Reorder phrases |
| RotateCcw | RotateCcw | Reset buttons |
| RefreshCw | RefreshCw | Reload/refresh buttons |
| MessageCircle | MessageCircle | WhatsApp contact |
| Video | Video | Video preview labels |
| Check | Check | Approve actions, copy confirmation |
| Copy | Copy | Copy buttons |
| X | X | Close buttons, sign out |
| Sun / Moon | Sun, Moon | Theme toggle |
| ChevronDown | ChevronDown | Dropdown indicator |
| User | User | Profile link |
| LogOut | LogOut | Sign out |
| PackageCheck | PackageCheck | Software catalog link |
| KeyRound | KeyRound | Forgot password |
| Mail | Mail | Email verification |
| ArrowLeft | ArrowLeft | Back navigation |

---

## 16. File Upload Patterns

### Image/File Input (branding tab)

```tsx
<input type="file" accept=".svg,image/svg+xml"
  className="block w-full text-xs text-zinc-400 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border file:border-zinc-700 file:bg-zinc-800 file:text-xs file:font-semibold file:text-zinc-200 hover:file:bg-zinc-700 cursor-pointer" />
```

### Video Input (animation/visor/heroMedia tabs)

```tsx
className="block w-full text-xs text-zinc-400 file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:bg-zinc-800 file:text-xs file:font-bold file:text-zinc-200 hover:file:bg-zinc-700 cursor-pointer"
```

### Staged File Preview

```tsx
<div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 flex items-center justify-between">
```

- Amber border for selected file preview.
- Visor/hero media use their accent color for border: `border-cyan-500/30`, `border-violet-500/30`.

### Clear Button

```tsx
<button className="text-xs text-zinc-400 hover:text-white">Clear</button>
```

---

## 17. Video / Media Preview Patterns

### Video Container

```tsx
<div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-zinc-800 bg-black shadow-xl">
  <video src={url} controls loop muted className="w-full h-full object-contain" />
</div>
```

### Empty Media State

```tsx
<div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/60 p-12 text-center">
  <Icon className="h-12 w-12 text-zinc-700 mx-auto mb-3" />
  <p className="text-sm font-semibold text-zinc-300">No Media Configured</p>
  <p className="text-xs text-zinc-500 mt-1">Description</p>
</div>
```

### Status Badge (enabled/disabled)

```tsx
<span className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide flex items-center gap-1.5 ${enabled ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30" : "bg-zinc-800 text-zinc-400 border border-zinc-700"}`}>
  <span className={`h-2 w-2 rounded-full ${enabled ? "bg-emerald-400 animate-pulse" : "bg-zinc-500"}`} />
  <span>{enabled ? "Live on Homepage" : "Disabled (Hidden)"}</span>
</span>
```

---

## 18. Branding Design Elements (Site Branding tab)

### Live Header Preview

```tsx
<div className={`rounded-xl border p-4 flex items-center gap-3 overflow-hidden transition-colors ${theme === "light" ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-950"}`}>
```

- Icon wrapper: `flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border p-1.5 shadow-lg overflow-hidden`
  - Dark: `bg-zinc-900 border-zinc-800 shadow-black/40`
  - Light: `bg-zinc-100 border-zinc-200 shadow-black/10`
- Fallback icon: `bg-gradient-to-br from-amber-400 to-amber-600 font-black text-zinc-950 shadow-lg shadow-amber-500/20`
- Wordmark: `h-6 w-auto max-w-[160px] shrink-0 object-contain`
- Fallback wordmark: `text-xl font-bold tracking-tight shrink-0` (white dark, zinc-900 light)
- Tag chip: `rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium tracking-wide text-amber-400 uppercase`

### Branding Size Slider

- Uses `BrandingSizeSlider` component with `--range-fill` CSS variable for filled track.
- Keys: `icon_size_px` (24-72, default 40), `wordmark_size_px` (14-48, default 24), `seller_avatar_size_px` (64-176, default 112).
- Responsive CSS: `min(${px}px, 12vw + 20px)` for icons, `min(${px}px, 7vw + 12px)` for wordmark, `min(${px}px, 55vw)` for avatar.

### Theme Color Picker

- Color input: `h-8 w-8 rounded-lg border border-zinc-700 bg-transparent cursor-pointer p-0.5`
- HEX input: `w-20 rounded-lg border px-2 py-1.5 text-xs font-mono text-center focus:outline-none`
  - Valid: `border-zinc-700 bg-zinc-900 text-white focus:border-amber-500`
  - Invalid: `border-rose-500 bg-rose-950/30 text-rose-300`
- Custom badge: `text-[9px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded px-1.5 py-0.2`
- Reset button: `text-zinc-400 hover:text-white p-1` with `RotateCcw` icon.

### Font Select

```tsx
className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
```
- Live sample: `rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5 text-xs text-zinc-200 text-center truncate`

---

## 19. Anti-Patterns / Things to Avoid When Porting

1. **Do not let public theme customization leak into admin.** The admin page uses `.admin-scope` to lock zinc/amber palette and system fonts. Porting admin to another site should preserve this isolation.

2. **Do not hardcode HEX where CSS variables exist.** Zinc colors are driven by `--zinc-*` CSS variables that invert between dark/light. Use Tailwind `zinc-*` classes, not raw HEX, for neutral surfaces.

3. **Do not skip the `admin-scope` wrapper.** Without it, public branding colors (e.g. a light theme with white background) would break admin card contrast.

4. **Do not use a chart library.** Analytics uses raw SVG bars (`DailyChart`) and plain stat cards. Keep it dependency-free.

5. **Do not use `text-white` without considering light mode.** Light theme overrides `.light .text-white` to `#18181b`. For admin scope this is moot (admin-scope locks dark), but for shared components be aware.

6. **Do not omit `focus:border-amber-500 focus:outline-none` on inputs.** This is the standard focus ring.

7. **Do not use `bg-zinc-950` for cards in light theme without awareness.** In light mode, zinc-950 inverts to white (`#ffffff`), so `bg-zinc-950` cards become white surfaces. This is intentional.

8. **Do not forget `transition-all` on interactive elements.** Hover states rely on `transition-all`, `transition-colors`, or `transition-colors` for smooth state changes.

9. **Do not skip `animate-in fade-in` on modals/overlays.** Modals use `animate-in fade-in duration-200` (and `zoom-in-95` for some) for entrance animation.

10. **Do not hardcode font families in admin.** Admin uses system-ui stack locked via `.admin-scope`. Public-facing branding fonts are configurable via `buildGoogleFontsUrl` and CSS variables `--bj-font-heading/body/button`.

---

## Summary of Key Files Analyzed

| File | Role |
|------|------|
| `apps/web/app/admin/page.tsx` | Main admin dashboard (6,357 lines) — all tabs, layout, components inline |
| `apps/web/components/Navbar.tsx` | Public header/navbar, theme toggle, user dropdown |
| `apps/web/components/ThemeToggle.tsx` | Dark/light theme switcher |
| `apps/web/components/WebsiteAnalyticsPanel.tsx` | Analytics panel — StatCard, RankedList, SVG chart, filter bar |
| `apps/web/components/CheckoutModal.tsx` | Checkout modal pattern |
| `apps/web/components/AuthModal.tsx` | Auth modal pattern (signin/signup/verify/forgot) |
| `apps/web/tailwind.config.ts` | Color tokens (amber, brand, zinc via CSS vars) |
| `apps/web/app/globals.css` | CSS variables, dark/light themes, admin-scope, range slider CSS, theme transitions |
| `apps/web/lib/branding.ts` | Branding constants, theme colors/fonts presets, size limits, Google Fonts |

---

**File written:** `D:\beeejoy.com\ADMIN-DASHBOARD-DESIGN-REFERENCE.md`
**Status:** Complete. All 19 sections compiled. No source code, database, or Vercel changes were made during this analysis — read-only review of existing files only.