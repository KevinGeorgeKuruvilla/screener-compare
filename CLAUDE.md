# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Chrome Extension (Manifest V3) called "ScreenerSight" that extracts and compares financial metrics from Screener.in company pages. Users can save companies, view side-by-side comparisons with color-coded metrics, and export data to CSV, Excel, or PDF. **Supports historical data viewing** - users can select different years/quarters to compare past performance.

**The extension is completely free** — no license, no trial, no payment required. All features are available to every user immediately on install.

## Development

**Load the extension locally:**
1. Open `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked" and select this directory

**Testing changes:** Reload the extension in `chrome://extensions/` after code changes. Navigate to any `https://www.screener.in/company/*` page to test.

**Clear saved data:** Run in console: `chrome.storage.local.clear()`

## Architecture

```
background.js          # Service worker - storage management, message handling
content/
  extractor.js         # Scrapes company data from Screener.in DOM with DOM caching (~1,034 lines)
  ui.js                # UI rendering, comparison panel, exports, CSS variable theming (~1,270 lines)
manifest.json          # Extension config - MV3, content scripts auto-inject on screener.in/company/*
```

**Data flow:**
1. `extractor.js` runs first, extracts company data from DOM, exposes `window.extractCompanyData()`
2. `ui.js` initializes immediately — creates floating "Add to Compare" button
3. On click, calls `extractCompanyData()` and sends `SAVE_COMPANY` message
4. `background.js` persists to `chrome.storage.local` under `companies` key
5. `ui.js` loads saved companies via `GET_COMPANIES` and renders comparison panel
6. Panel refreshes immediately after adding/removing companies
7. **Year selector** allows switching between historical periods - only updates content, not full panel

## Historical Data Feature

The extension extracts and stores historical data for metrics that have yearly/quarterly columns on Screener.in:

**How it works:**
1. `extractCompanyData()` calls `buildYearlyData()` which aggregates data from multiple sources
2. Each company stores `availableYears` (array of period labels like "Mar 2024", "Sep 2023") and `yearlyData` (object keyed by period)
3. When user selects a year in the dropdown, `renderSection()` fetches values from `yearlyData[selectedYear]`
4. Sections without historical data (Valuation, Growth) always show current/latest values

**Sections with historical data (`hasHistory: true`):**
- Profitability (OPM, NPM from P&L)
- Balance Sheet (Net Worth, D/E, Current Ratio, etc.)
- Shareholding (Promoter %, FII, DII - quarterly)
- Cash Flow (Operating, Investing, Financing, Net)
- Quarterly Results (Sales, Profit, EPS, OPM)

**Sections without historical data (`hasHistory: false`):**
- Valuation (P/E, P/B, Market Cap - depend on current stock price)
- Growth (already shows 5Y CAGR aggregates)

**Year selector behavior:**
- Dropdown shows union of all available periods across saved companies
- Selecting a year updates only the content div (not full panel re-render)
- If a company doesn't have data for selected year, falls back to latest metrics
- "Latest" option (default) shows current/most recent data

## Message Types (5 total)

| Message | Payload | Response | Purpose |
|---------|---------|----------|---------|
| `SAVE_COMPANY` | company object | `{ status: "saved"/"exists" }` | Save company to storage |
| `GET_COMPANIES` | - | companies object | Load all saved companies |
| `REMOVE_COMPANY` | companyName | `{ status: "removed"/"not_found" }` | Delete company |
| `UPDATE_COMPANY_NOTES` | `{ companyName, notes }` | `{ status: "updated"/"not_found" }` | Update notes |
| `CHECK_LICENSE` | - | `{ valid: true, trial: false }` | Always returns valid (free extension) |

## Metrics Extracted (31 total)

Data is extracted from multiple page sections using `extractFromDataTables()`, `extractShareholding()`, `extractGrowthData()`, `extractCashFlowData()`, `extractQuarterlyData()`, `extractBalanceSheetData()`, and `extractProfitLossData()`.

| Section | Metrics | Color Coding | Historical |
|---------|---------|--------------|------------|
| Valuation | P/E, P/B, PEG, Market Cap, EV/EBITDA, P/Sales | Lower is better (except Market Cap - neutral) | No |
| Profitability | OPM, NPM, ROE (current), ROCE (current) | Higher is better | Yes (OPM, NPM) |
| Growth (5Y CAGR) | Sales, Profit | Higher is better | No |
| Balance Sheet | Net Worth, D/E, Current Ratio, Interest Coverage, Cash/Debt, Asset Growth YoY, CWIP Ratio | Mixed (see below) | Yes |
| Shareholding | Promoter, Pledged %, FII, DII, Public, Dividend Yield | Neutral (except Div Yield - higher, Pledged - lower) | Yes |
| Cash Flow | Operating, Investing, Financing, Net Cash Flow | Operating & Net - higher is better | Yes |
| Quarterly Results | Sales, Sales YoY, Net Profit, Profit YoY, EPS, OPM % | All higher is better | Yes |

**Balance Sheet color coding:**
- Net Worth, Current Ratio, Interest Coverage, Cash/Debt, Asset Growth: Higher is better (green)
- D/E: Lower is better (green)
- CWIP Ratio: Neutral (no color) - high can indicate expansion or delays

**Calculated metrics:** P/B, PEG, EV/EBITDA, P/Sales, NPM, D/E, Current Ratio, Interest Coverage, Cash/Debt, Sales YoY, Profit YoY, Net Worth, Asset Growth YoY, CWIP Ratio

## UI Features

- **Floating button:** "Add to Compare" on each company page
- **Comparison panel:** Expandable (90% viewport), closable, with toggle button to reopen
- **Year selector:** Dropdown to view historical data for different periods
- **Horizontal scroll:** Sticky metric column for many companies
- **Remove companies:** Click `CompanyName` in panel footer
- **Export options:** CSV, Excel (.xls), PDF (via print dialog) - includes selected year in filename
- **Dark mode:** Toggle between light/dark themes using CSS custom properties (instant, no re-render)
- **Notes:** Add personal notes to saved companies (Ctrl/Cmd+Enter to save)

## Performance Optimizations

### DOM Caching (extractor.js)
- `initDomCache()` - Caches frequently-queried elements (topRatios, shareholding, allTables, allSections, profitLoss)
- `clearDomCache()` - Clears cache after extraction to free memory
- Uses `textContent` instead of `innerText` throughout (faster, no reflow)

### CSS Custom Properties (ui.js)
- Theme colors defined as CSS variables (`--ss-bg`, `--ss-text`, `--ss-border`, etc.)
- `injectThemeStyles()` - Updates CSS variables on theme toggle
- Dark mode toggle updates CSS only, no panel re-render
- Panel elements use `var(--ss-*, fallback)` syntax

### Optimized Rendering (ui.js)
- `cachedTheme` - Theme colors cached at module level
- `renderSection()` pre-calculates best/worst values once per metric (not per cell)
- Year selector only updates content div via `attachContentEventHandlers()`
- Color calculations reduced by ~70%

## Export Implementation (MV3 Compliant)

No external libraries or CDN scripts used:

- **CSV:** Blob with `text/csv` MIME type
- **Excel:** HTML table with `application/vnd.ms-excel` MIME type (opens in Excel)
- **PDF:** Opens print-ready HTML in new window, triggers `window.print()`

Exports respect selected year - filename includes year suffix (e.g., `screenersight-Mar2024-2024-01-10.csv`)

## Key Functions

**extractor.js:**
- `initDomCache()` / `clearDomCache()` - DOM element caching for performance
- `extractTopRatios()` - Scrapes #top-ratios section
- `extractFromDataTables()` - Scrapes all data tables on page
- `extractShareholding()` - Scrapes shareholding section with quarterly history
- `extractGrowthData()` - Scrapes compounded growth tables (5Y values)
- `extractCashFlowData()` - Scrapes cash flow table with yearly history
- `extractQuarterlyData()` - Scrapes quarterly results with historical quarters
- `extractBalanceSheetData()` - Scrapes balance sheet with yearly history
- `extractProfitLossData()` - Scrapes P&L data (Sales, OPM, NPM) with yearly history
- `extractYearHeaders()` - Extracts period column headers from any table
- `extractPLFromTable()` - Helper to parse P&L table rows
- `buildYearlyData()` - Aggregates all historical data into `yearlyData` structure
- `extractStructuredMetrics()` - Organizes current data into 7 sections
- `calculateBalanceSheetMetricsForYear()` - Calculates derived metrics for a specific year
- `calculateProfitabilityMetricsForYear()` - Calculates OPM/NPM for a specific year
- `findValue()` - Flexible key matching for varying label formats
- `parseNum()` - Handles Indian number format (Rs., Cr., commas, spaces)

**ui.js:**
- `injectThemeStyles()` - Injects CSS custom properties for theming
- `getThemeColors()` - Returns cached theme color palette
- `toggleDarkMode()` - Updates CSS variables (no re-render)
- `createFloatingButton()` - Injects "Add to Compare" button
- `createComparisonPanel()` - Renders comparison UI with year selector
- `attachContentEventHandlers()` - Attaches event handlers to dynamically rendered content
- `renderSection()` - Generates table HTML with pre-calculated colors
- `getMetricValue()` - Fetches value from `yearlyData[year]` or falls back to `metrics`
- `calculateAvailableYears()` - Computes union of years across all companies
- `migrateCompanyData()` - Migrates old data format to include yearlyData
- `getColor()` - Returns green/red based on best/worst values
- `exportToCSV()`, `exportToXLSX()`, `exportToPDF()` - Export functions with year support
- `renderNotesSection()` - Renders notes UI with CSS variables
- `showNotesEditor()` - Opens modal to add/edit notes

**background.js:**
- Handles message routing for `SAVE_COMPANY`, `GET_COMPANIES`, `REMOVE_COMPANY`, `UPDATE_COMPANY_NOTES`
- `CHECK_LICENSE` always returns `{ valid: true }` (extension is free)
- Opens getting-started page on first install

## Storage Structure

**chrome.storage.local:**
```js
{
  companies: {
    "CompanyName": {
      name: string,
      url: string,
      extractedAt: ISO timestamp,
      topRatios: { ... },
      metrics: { valuation, profitability, growth, balanceSheet, shareholding, cashFlow, quarterly },
      notes: string,
      // Historical data
      availableYears: ["Mar 2024", "Mar 2023", "Sep 2023", ...],
      yearlyData: {
        "Mar 2024": { balanceSheet: {...}, cashFlow: {...}, profitability: {...}, shareholding: {...}, quarterly: {...} },
        "Mar 2023": { ... },
        ...
      }
    }
  },
  darkMode: boolean
}
```

## Theme Colors (CSS Custom Properties)

Themes are defined in `THEMES` constant and applied via CSS custom properties:

**Dark Mode:**
```css
--ss-bg: #1f2937;
--ss-bg-secondary: #374151;
--ss-text: #f9fafb;
--ss-text-secondary: #9ca3af;
--ss-border: #4b5563;
--ss-accent: #3b82f6;
--ss-good: #22c55e;
--ss-bad: #ef4444;
--ss-header-bg: #111827;
--ss-sticky-bg: #1f2937;
```

**Light Mode:**
```css
--ss-bg: #ffffff;
--ss-bg-secondary: #f3f4f6;
--ss-text: #111827;
--ss-text-secondary: #6b7280;
--ss-border: #e5e7eb;
--ss-accent: #2563eb;
--ss-good: #16a34a;
--ss-bad: #dc2626;
--ss-header-bg: #f3f4f6;
--ss-sticky-bg: #ffffff;
```

## METRIC_CONFIG Structure

Defines all metric sections with display properties:

```js
const METRIC_CONFIG = {
  valuation: {
    title: "Valuation",
    hasHistory: false,  // Uses current stock price
    metrics: {
      pe: { label: "P/E", higherIsBetter: false },
      pb: { label: "P/B", higherIsBetter: false },
      // ...
    }
  },
  profitability: {
    title: "Profitability",
    hasHistory: true,  // OPM, NPM have yearly history
    metrics: { ... }
  },
  // ... other sections
};
```

- `hasHistory: true` - Year selector affects this section, values come from `yearlyData`
- `hasHistory: false` - Always shows current/latest values from `metrics`
- `higherIsBetter: true/false/null` - Controls color coding (green/red/none)

## Website

- Frontend: `https://screenersight.pages.dev`
- The extension is free — no payment or license system on the website
