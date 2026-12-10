# GeoSource — Frontend Design System

## 1. Product character

The interface should feel like a professional spatial-data workstation: dense enough for technical users, but calm and understandable for students and researchers. It should not resemble a generic link directory or an overly decorative satellite dashboard.

**Design language:** dark cartographic workspace, fine grid references, restrained cyan/teal highlight, technical English product names with Arabic navigation and explanations.

## 2. Information architecture

### Main navigation
- **المكتبة:** all sources, filters, search and detail views.
- **مصادر مصر:** local-first entry points.
- **طريقة الاستخدام:** source evaluation workflow.
- **ملفات المشروع:** specifications and engineering docs.

### Main page sections
1. Hero / global search.
2. Catalogue summary counts.
3. Search, filters and source cards.
4. Egypt data stack.
5. Source-selection workflow.
6. Roadmap callout and footer.

## 3. Visual tokens

| Token | Dark value | Role |
|---|---|---|
| Background | `#09111C` | Page canvas |
| Surface | `#101B2A` | Cards and filters |
| Surface elevated | `#142235` | Hover and controls |
| Primary text | `#EDF5FB` | Main content |
| Muted text | `#8EA2B7` | Metadata and descriptions |
| Accent | `#55DFC1` | Primary action and state |
| Secondary accent | `#7ABFFF` | Portal / secondary information |
| Warning | `#F0C778` | Provider/license caution |
| Danger | `#EF9292` | Request-only / restricted cue |
| Border | `rgba(157,184,211,.14)` | Separation |

Typography:
- IBM Plex Sans Arabic for Arabic UI.
- Inter for English source/product names and technical IDs.
- Keep product titles in their official Latin naming; avoid translating product identifiers.

## 4. Components

- `SourceCard`: category, stable ID, name, summary, best-for description, resolution/formats, access mode, license preview, actions.
- `SourceDetailDialog`: coverage, temporal range, resolution, formats, license, registration, source caveats and official links.
- `CategoryChip`: category name and current count.
- `FilterPanel`: region, access mode and favorites.
- `SearchBox`: text across names, product types, use cases, caveats and tags.
- `EgyptShortcutCard`: curated Egypt entry points.
- `SourceStatusBadge`: download / portal / API / view / request. These badges describe access, not legal permission.

## 5. Interaction rules

- Search updates results as the user types.
- Clicking a source card body opens details; the explicit source button opens the original publisher.
- Favorite action does not trigger card details.
- Clicking the source publisher opens a new tab with `noopener,noreferrer`.
- Filters combine with AND logic; multiple access modes use OR logic.
- Reset clears search, category, region and access filters.
- Empty results explain how to recover rather than showing a blank grid.
- A visible source count reflects the filtered result count.

## 6. Responsive behavior

- Wide desktop: centered 1180px content, sidebar filters + 2-column source cards.
- Tablet: compact header and reduced spacing.
- Mobile: single-column cards, horizontal category scrolling, filter panel wraps into compact rows, 2-column Egypt shortcuts collapsing to one column on narrow screens.
- Dialog width uses viewport bounds and scrolls internally.

## 7. Accessibility requirements

- All controls require labels or accessible names.
- Do not rely on color alone for access-mode distinction; include text labels.
- Keyboard focus states must remain visible.
- Dialog must be closable by button and Escape.
- Search and filter result region should announce updates.
- Keep body text at a readable size on mobile.

## 8. Next visual improvements

- Add an interactive MapLibre panel only when it has a meaningful role: AOI selection, coverage intersection or map-layer preview.
- Add source logo marks only when the publisher supplies a reuse-friendly logo; otherwise use abstract thematic glyphs.
- Add true loading/skeleton/error states when remote catalog services are introduced.
- Add visual comparison for resolution and temporal coverage, not decorative charts without actual data.
