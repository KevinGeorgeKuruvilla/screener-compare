// ============================================
// DARK MODE WITH CSS CUSTOM PROPERTIES
// ============================================

let isDarkMode = false;
let darkModeLoaded = false;

// Year selector state
let selectedYear = null;  // null means "Latest" (current data)
let availableYears = [];  // Intersection of years across all companies

// Cached theme colors (updated on toggle)
let cachedTheme = null;

// Theme definitions
const THEMES = {
  dark: {
    bg: "#1f2937",
    bgSecondary: "#374151",
    text: "#f9fafb",
    textSecondary: "#9ca3af",
    border: "#4b5563",
    accent: "#3b82f6",
    good: "#22c55e",
    bad: "#ef4444",
    neutral: "#6b7280",
    headerBg: "#111827",
    stickyBg: "#1f2937"
  },
  light: {
    bg: "#ffffff",
    bgSecondary: "#f3f4f6",
    text: "#111827",
    textSecondary: "#6b7280",
    border: "#e5e7eb",
    accent: "#2563eb",
    good: "#16a34a",
    bad: "#dc2626",
    neutral: "#6b7280",
    headerBg: "#f3f4f6",
    stickyBg: "#ffffff"
  }
};

// Inject CSS custom properties for theming
function injectThemeStyles() {
  let styleEl = document.getElementById("screenersight-theme-styles");
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "screenersight-theme-styles";
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `
    .screenersight-themed {
      --ss-bg: ${cachedTheme.bg};
      --ss-bg-secondary: ${cachedTheme.bgSecondary};
      --ss-text: ${cachedTheme.text};
      --ss-text-secondary: ${cachedTheme.textSecondary};
      --ss-border: ${cachedTheme.border};
      --ss-accent: ${cachedTheme.accent};
      --ss-good: ${cachedTheme.good};
      --ss-bad: ${cachedTheme.bad};
      --ss-neutral: ${cachedTheme.neutral};
      --ss-header-bg: ${cachedTheme.headerBg};
      --ss-sticky-bg: ${cachedTheme.stickyBg};
    }
  `;
}

function loadDarkModePreference(callback) {
  chrome.storage.local.get(["darkMode"], result => {
    isDarkMode = result.darkMode || false;
    darkModeLoaded = true;
    cachedTheme = isDarkMode ? THEMES.dark : THEMES.light;
    applyTheme();
    if (callback) callback();
  });
}

function toggleDarkMode() {
  isDarkMode = !isDarkMode;
  darkModeLoaded = true;
  cachedTheme = isDarkMode ? THEMES.dark : THEMES.light;
  chrome.storage.local.set({ darkMode: isDarkMode });
  applyTheme();

  // Update panel colors via CSS custom properties (no re-render needed)
  const panel = document.getElementById("screenersight-panel");
  if (panel) {
    injectThemeStyles();
    // Update the dark mode button icon
    const darkModeBtn = panel.querySelector("#sc-darkmode-btn");
    if (darkModeBtn) darkModeBtn.textContent = isDarkMode ? '☀️' : '🌙';
  }
}

function applyTheme() {
  cachedTheme = isDarkMode ? THEMES.dark : THEMES.light;
  injectThemeStyles();
}

function getThemeColors() {
  // Return cached theme (avoids object recreation on every call)
  if (cachedTheme) return cachedTheme;
  cachedTheme = isDarkMode ? THEMES.dark : THEMES.light;
  return cachedTheme;
}

function createFloatingButton() {
  // Prevent duplicates
  if (document.getElementById("screenersight-btn")) return;

  const btn = document.createElement("button");
  btn.id = "screenersight-btn";
  btn.textContent = "➕ Add to Compare";

  // 🔥 Force visibility - positioned at bottom-right, hidden when panel is open
  Object.assign(btn.style, {
    position: "fixed",
    bottom: "20px",
    right: "20px",
    zIndex: "99999",
    padding: "12px 16px",
    background: "#2563eb",
    color: "#fff",
    border: "none",
    borderRadius: "8px",
    fontSize: "14px",
    fontWeight: "600",
    cursor: "pointer",
    boxShadow: "0 8px 20px rgba(0,0,0,0.25)"
  });

  btn.onclick = async () => {
    if (typeof window.extractCompanyData !== "function") {
      console.error("extractCompanyData not found");
      return;
    }

    const data = window.extractCompanyData();

    await saveCompany(data);

    btn.textContent = "✅ Added";
    btn.style.background = "#16a34a";
    btn.disabled = true;

    // Refresh comparison panel
    const panel = document.getElementById("screenersight-panel");
    if (panel) panel.remove();

    // Hide toggle button if visible
    const toggle = document.getElementById("screenersight-toggle");
    if (toggle) toggle.style.display = "none";

    loadAndRenderComparison();
  };

  document.body.appendChild(btn);

  // Hide button immediately if panel is already open
  const panel = document.getElementById("screenersight-panel");
  if (panel) {
    btn.style.display = "none";
  }
}

function createEmptyPanel() {
  if (document.getElementById("screenersight-panel")) return;

  const theme = getThemeColors();
  const panel = document.createElement("div");
  panel.id = "screenersight-panel";
  panel.className = "screenersight-themed";

  Object.assign(panel.style, {
    position: "fixed",
    bottom: "20px",
    right: "20px",
    width: "350px",
    background: `var(--ss-bg, ${theme.bg})`,
    borderRadius: "10px",
    boxShadow: "0 10px 30px rgba(0,0,0,0.3)",
    zIndex: "99999",
    fontFamily: "system-ui, sans-serif",
    fontSize: "13px",
    color: `var(--ss-text, ${theme.text})`
  });

  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:16px;border-bottom:1px solid var(--ss-border, ${theme.border});">
      <h3 style="margin:0;font-size:14px;color:var(--ss-text, ${theme.text});">📊 ScreenerSight</h3>
      <div style="display:flex;gap:8px;align-items:center;">
        <button id="sc-add-company-btn" title="Add Current Company" style="background:#2563eb;border:none;cursor:pointer;font-size:11px;padding:4px 10px;border-radius:4px;color:#fff;font-weight:500;">➕ Add</button>
        <button id="sc-darkmode-btn" title="Toggle Dark Mode" style="background:none;border:none;cursor:pointer;font-size:14px;padding:2px 6px;">${isDarkMode ? '☀️' : '🌙'}</button>
        <button id="sc-close-btn" title="Close" style="background:none;border:none;cursor:pointer;font-size:16px;padding:2px 6px;">✕</button>
      </div>
    </div>
    <div style="padding:40px 20px;text-align:center;">
      <div style="font-size:48px;margin-bottom:16px;">📈</div>
      <div style="font-size:15px;font-weight:600;color:var(--ss-text, ${theme.text});margin-bottom:8px;">No companies to compare</div>
      <div style="font-size:13px;color:var(--ss-text-secondary, ${theme.textSecondary});">Click the "➕ Add" button above to add this company.</div>
    </div>
  `;

  panel.querySelector("#sc-darkmode-btn").onclick = () => {
    toggleDarkMode();
  };

  // Add current company button
  panel.querySelector("#sc-add-company-btn").onclick = async () => {
    const addBtn = panel.querySelector("#sc-add-company-btn");

    if (typeof window.extractCompanyData !== "function") {
      console.error("extractCompanyData not found on window");
      return;
    }

    try {
      const data = window.extractCompanyData();

      await saveCompany(data);

      addBtn.textContent = "✅ Added";
      addBtn.style.background = "#16a34a";
      addBtn.disabled = true;

      // Refresh comparison panel
      panel.remove();
      loadAndRenderComparison();
    } catch (err) {
      console.error("Extraction error:", err);
    }
  };

  panel.querySelector("#sc-close-btn").onclick = () => {
    panel.remove();
    showToggleButton();
    // Show the Add to Compare button again
    const addBtn = document.getElementById("screenersight-btn");
    if (addBtn) {
      addBtn.style.display = "block";
      addBtn.textContent = "➕ Add to Compare";
      addBtn.style.background = "#2563eb";
      addBtn.disabled = false;
    }
  };

  document.body.appendChild(panel);

  // Hide the Add to Compare button when panel is open
  const addBtn = document.getElementById("screenersight-btn");
  if (addBtn) {
    addBtn.style.display = "none";
  }
}

function loadAndRenderComparison(year = null) {
  // Always hide the floating button when loading/rendering the panel
  const floatingBtn = document.getElementById("screenersight-btn");
  if (floatingBtn) {
    floatingBtn.style.display = "none";
  }

  // Ensure dark mode preference is loaded before rendering
  if (!darkModeLoaded) {
    loadDarkModePreference(() => {
      loadAndRenderComparison(year);
    });
    return;
  }

  chrome.runtime.sendMessage({ type: "GET_COMPANIES" }, companies => {
    if (!companies || typeof companies !== "object") {
      createEmptyPanel();
      return;
    }

    if (Object.keys(companies).length === 0) {
      createEmptyPanel();
      return;
    }

    createComparisonPanel(companies, year);
  });
}


function saveCompany(company) {
  return new Promise(resolve => {
    chrome.runtime.sendMessage(
      {
        type: "SAVE_COMPANY",
        payload: company
      },
      response => {
        resolve();
      }
    );
  });
}

function exportToPDF(companiesArr) {
  // Build HTML content for PDF
  const headers = ["Metric"];
  companiesArr.forEach(c => headers.push(c.name));

  // Year info for export
  const yearInfo = selectedYear ? ` (${selectedYear})` : " (Latest)";

  let tableHTML = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>ScreenerSight${yearInfo} - ${new Date().toISOString().split("T")[0]}</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 20px; }
        h1 { font-size: 18px; margin-bottom: 20px; }
        table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 20px; }
        td, th { border: 1px solid #ccc; padding: 6px 8px; }
        th { background: #f5f5f5; font-weight: bold; text-align: left; }
        .section { background: #e8e8e8; font-weight: bold; }
        .good { color: #16a34a; font-weight: 600; }
        .bad { color: #dc2626; font-weight: 600; }
        .center { text-align: center; }
        @media print {
          body { padding: 0; }
          @page { margin: 1cm; }
        }
      </style>
    </head>
    <body>
      <h1>📊 ScreenerSight Report${yearInfo}</h1>
      <p style="font-size:12px;color:#666;">Generated: ${new Date().toLocaleString()} | Companies: ${companiesArr.length} | Year: ${selectedYear || "Latest"}</p>
      <table>
        <thead>
          <tr>${headers.map(h => `<th>${h}</th>`).join("")}</tr>
        </thead>
        <tbody>`;

  // Add all metrics from each section
  Object.entries(METRIC_CONFIG).forEach(([sectionKey, config]) => {
    // Determine year to use for this section
    const useYear = config.hasHistory ? selectedYear : null;
    const sectionTitle = config.hasHistory && selectedYear ? `${config.title} (${selectedYear})` : config.title;

    // Section header
    tableHTML += `<tr><td class="section" colspan="${headers.length}">${sectionTitle}</td></tr>`;

    Object.entries(config.metrics).forEach(([metricKey, metricConfig]) => {
      const values = companiesArr.map(c => getMetricValue(c, sectionKey, metricKey, useYear) || "-");
      const numericValues = values.map(v => parseNumber(v));

      const cells = values.map((value, i) => {
        let className = "center";
        if (metricConfig.higherIsBetter !== null) {
          const color = getColor(numericValues[i], numericValues, metricConfig.higherIsBetter);
          if (color === "#16a34a") className += " good";
          if (color === "#dc2626") className += " bad";
        }
        return `<td class="${className}">${value}</td>`;
      }).join("");

      tableHTML += `<tr><td>${metricConfig.label}</td>${cells}</tr>`;
    });
  });

  // Add Notes section
  tableHTML += `<tr><td class="section" colspan="${headers.length}">Notes</td></tr>`;
  const notesCells = companiesArr.map(c => {
    const notes = c.notes || "-";
    return `<td style="text-align:left;vertical-align:top;white-space:pre-wrap;max-width:200px;">${notes}</td>`;
  }).join("");
  tableHTML += `<tr><td>Notes</td>${notesCells}</tr>`;

  tableHTML += `</tbody></table></body></html>`;

  // Open in new window and trigger print
  const printWindow = window.open("", "_blank");
  printWindow.document.write(tableHTML);
  printWindow.document.close();
  printWindow.onload = () => {
    printWindow.print();
  };
}

function exportToXLSX(companiesArr) {
  // Build HTML table that Excel can open
  const headers = ["Metric"];
  companiesArr.forEach(c => headers.push(c.name));

  // Year info for filename
  const yearSuffix = selectedYear ? `-${selectedYear.replace(/\s/g, "")}` : "";

  let tableHTML = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head><meta charset="UTF-8">
    <style>
      td, th { border: 1px solid #ccc; padding: 4px 8px; }
      th { background: #f0f0f0; font-weight: bold; }
      .section { background: #e0e0e0; font-weight: bold; }
      .good { color: #16a34a; }
      .bad { color: #dc2626; }
    </style>
    </head><body><table>`;

  // Header row
  tableHTML += "<tr>" + headers.map(h => `<th>${h}</th>`).join("") + "</tr>";

  // Add all metrics from each section
  Object.entries(METRIC_CONFIG).forEach(([sectionKey, config]) => {
    // Determine year to use for this section
    const useYear = config.hasHistory ? selectedYear : null;
    const sectionTitle = config.hasHistory && selectedYear ? `${config.title} (${selectedYear})` : config.title;

    // Section header
    tableHTML += `<tr><td class="section" colspan="${headers.length}">${sectionTitle}</td></tr>`;

    Object.entries(config.metrics).forEach(([metricKey, metricConfig]) => {
      const values = companiesArr.map(c => getMetricValue(c, sectionKey, metricKey, useYear) || "-");
      const numericValues = values.map(v => parseNumber(v));

      const cells = values.map((value, i) => {
        let className = "";
        if (metricConfig.higherIsBetter !== null) {
          const color = getColor(numericValues[i], numericValues, metricConfig.higherIsBetter);
          if (color === "#16a34a") className = "good";
          if (color === "#dc2626") className = "bad";
        }
        return `<td class="${className}">${value}</td>`;
      }).join("");

      tableHTML += `<tr><td>${metricConfig.label}</td>${cells}</tr>`;
    });
  });

  // Add Notes section
  tableHTML += `<tr><td class="section" colspan="${headers.length}">Notes</td></tr>`;
  const notesXlsCells = companiesArr.map(c => `<td>${c.notes || "-"}</td>`).join("");
  tableHTML += `<tr><td>Notes</td>${notesXlsCells}</tr>`;

  tableHTML += "</table></body></html>";

  // Download as xlsx
  const blob = new Blob([tableHTML], { type: "application/vnd.ms-excel" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `screenersight${yearSuffix}-${new Date().toISOString().split("T")[0]}.xls`;
  link.click();
  URL.revokeObjectURL(url);
}

function exportToCSV(companiesArr) {
  // Build CSV header and rows
  const headers = ["Metric"];
  companiesArr.forEach(c => headers.push(c.name));

  // Year info for filename
  const yearSuffix = selectedYear ? `-${selectedYear.replace(/\s/g, "")}` : "";

  const rows = [headers];

  // Add all metrics from each section
  Object.entries(METRIC_CONFIG).forEach(([sectionKey, config]) => {
    // Determine year to use for this section
    const useYear = config.hasHistory ? selectedYear : null;
    const sectionTitle = config.hasHistory && selectedYear ? `${config.title} (${selectedYear})` : config.title;

    // Add section header row
    rows.push([`--- ${sectionTitle} ---`]);

    Object.entries(config.metrics).forEach(([metricKey, metricConfig]) => {
      const row = [metricConfig.label];
      companiesArr.forEach(c => {
        const value = getMetricValue(c, sectionKey, metricKey, useYear) || "-";
        row.push(value);
      });
      rows.push(row);
    });
  });

  // Add Notes section
  rows.push([`--- Notes ---`]);
  const notesRow = ["Notes"];
  companiesArr.forEach(c => {
    notesRow.push(c.notes || "-");
  });
  rows.push(notesRow);

  // Convert to CSV string
  const csvContent = rows.map(row =>
    row.map(cell => {
      // Escape quotes and wrap in quotes if contains comma
      const str = String(cell);
      if (str.includes(",") || str.includes('"')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    }).join(",")
  ).join("\n");

  // Download
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `screenersight${yearSuffix}-${new Date().toISOString().split("T")[0]}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function removeCompany(companyName) {
  chrome.runtime.sendMessage(
    {
      type: "REMOVE_COMPANY",
      payload: companyName
    },
    response => {
      // Remove existing panel and reload
      const panel = document.getElementById("screenersight-panel");
      if (panel) panel.remove();
      loadAndRenderComparison();
    }
  );
}

// ============================================
// NOTES FEATURE
// ============================================

function updateCompanyNotes(companyName, notes) {
  return new Promise(resolve => {
    chrome.runtime.sendMessage(
      {
        type: "UPDATE_COMPANY_NOTES",
        payload: { companyName, notes }
      },
      response => {
        resolve(response);
      }
    );
  });
}

function showNotesEditor(companyName, currentNotes, onSave) {
  // Remove existing editor if any
  const existing = document.getElementById("screenersight-notes-editor");
  if (existing) existing.remove();

  const theme = getThemeColors();
  const modal = document.createElement("div");
  modal.id = "screenersight-notes-editor";

  Object.assign(modal.style, {
    position: "fixed",
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
    width: "400px",
    background: theme.bg,
    borderRadius: "12px",
    boxShadow: "0 20px 60px rgba(0,0,0,0.4)",
    padding: "20px",
    zIndex: "100001",
    fontFamily: "system-ui, sans-serif"
  });

  modal.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
      <h3 style="margin:0;font-size:16px;color:${theme.text};">📝 Notes for ${companyName}</h3>
      <button id="ss-notes-close" style="background:none;border:none;cursor:pointer;font-size:18px;color:${theme.textSecondary};">✕</button>
    </div>
    <textarea id="ss-notes-textarea" placeholder="Add your notes here... (e.g., investment thesis, concerns, target price)"
      style="width:100%;height:150px;padding:12px;border:1px solid ${theme.border};border-radius:8px;font-size:13px;resize:vertical;box-sizing:border-box;background:${theme.bgSecondary};color:${theme.text};font-family:system-ui,sans-serif;"
    >${currentNotes || ""}</textarea>
    <div style="display:flex;gap:10px;margin-top:16px;justify-content:flex-end;">
      <button id="ss-notes-cancel" style="padding:8px 16px;border:1px solid ${theme.border};border-radius:6px;background:${theme.bgSecondary};color:${theme.text};cursor:pointer;font-size:13px;">Cancel</button>
      <button id="ss-notes-save" style="padding:8px 16px;border:none;border-radius:6px;background:${theme.accent};color:#fff;cursor:pointer;font-size:13px;font-weight:500;">Save Notes</button>
    </div>
  `;

  // Add backdrop
  const backdrop = document.createElement("div");
  backdrop.id = "screenersight-notes-backdrop";
  Object.assign(backdrop.style, {
    position: "fixed",
    top: "0",
    left: "0",
    width: "100%",
    height: "100%",
    background: "rgba(0,0,0,0.5)",
    zIndex: "100000"
  });

  document.body.appendChild(backdrop);
  document.body.appendChild(modal);

  // Focus textarea
  modal.querySelector("#ss-notes-textarea").focus();

  // Event handlers
  const closeEditor = () => {
    modal.remove();
    backdrop.remove();
  };

  modal.querySelector("#ss-notes-close").onclick = closeEditor;
  modal.querySelector("#ss-notes-cancel").onclick = closeEditor;
  backdrop.onclick = closeEditor;

  modal.querySelector("#ss-notes-save").onclick = async () => {
    const notes = modal.querySelector("#ss-notes-textarea").value.trim();
    await updateCompanyNotes(companyName, notes);
    closeEditor();
    if (onSave) onSave(notes);
  };

  // Save on Ctrl/Cmd + Enter
  modal.querySelector("#ss-notes-textarea").onkeydown = async (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      const notes = e.target.value.trim();
      await updateCompanyNotes(companyName, notes);
      closeEditor();
      if (onSave) onSave(notes);
    }
  };
}

function renderNotesSection(companiesArr) {
  const theme = getThemeColors();

  const notesHTML = companiesArr.map(c => {
    const hasNotes = c.notes && c.notes.trim();
    const truncatedNotes = hasNotes
      ? (c.notes.length > 60 ? c.notes.substring(0, 60) + "..." : c.notes)
      : "";

    return `
      <div style="display:flex;align-items:flex-start;gap:8px;padding:8px;background:var(--ss-bg-secondary, ${theme.bgSecondary});border-radius:6px;margin-bottom:6px;">
        <div style="flex:1;min-width:0;">
          <div style="font-weight:500;font-size:12px;color:var(--ss-text, ${theme.text});margin-bottom:4px;">${c.name}</div>
          ${hasNotes
            ? `<div style="font-size:11px;color:var(--ss-text-secondary, ${theme.textSecondary});white-space:pre-wrap;word-break:break-word;" title="${c.notes.replace(/"/g, '&quot;')}">${truncatedNotes}</div>`
            : `<div style="font-size:11px;color:var(--ss-neutral, ${theme.neutral});font-style:italic;">No notes yet</div>`
          }
        </div>
        <button class="ss-edit-notes-btn" data-company="${c.name}" data-notes="${(c.notes || "").replace(/"/g, '&quot;')}"
          style="flex-shrink:0;padding:4px 8px;font-size:11px;border:1px solid var(--ss-border, ${theme.border});border-radius:4px;background:var(--ss-bg, ${theme.bg});cursor:pointer;color:var(--ss-text, ${theme.text});">
          ${hasNotes ? "✏️ Edit" : "➕ Add"}
        </button>
      </div>
    `;
  }).join("");

  return `
    <div style="margin-top:12px;padding-top:8px;border-top:1px solid var(--ss-border, ${theme.border});">
      <div style="font-weight:600;font-size:12px;color:var(--ss-text, ${theme.text});margin-bottom:8px;border-bottom:2px solid var(--ss-accent, ${theme.accent});padding-bottom:4px;">
        📝 Notes
      </div>
      <div style="max-height:200px;overflow-y:auto;">
        ${notesHTML}
      </div>
    </div>
  `;
}

loadAndRenderComparison();
function parseNumber(value) {
  if (!value) return null;

  // Remove %, commas, ₹, Cr, x, and spaces
  const cleaned = value
    .replace(/[%₹,x]/g, "")
    .replace("Cr.", "")
    .replace(/\s/g, "")
    .trim();

  const num = parseFloat(cleaned);
  return isNaN(num) ? null : num;
}

function getColor(value, allValues, higherIsBetter = true) {
  if (value === null) return "";

  const valid = allValues.filter(v => v !== null);
  if (valid.length < 2) return "";

  const best = higherIsBetter ? Math.max(...valid) : Math.min(...valid);
  const worst = higherIsBetter ? Math.min(...valid) : Math.max(...valid);

  if (value === best) return "#16a34a";
  if (value === worst) return "#dc2626";
  return "";
}

// Metric definitions with display names and whether higher is better
// hasHistory: true = can show historical yearly data, false = current/real-time only
const METRIC_CONFIG = {
  valuation: {
    title: "Valuation",
    hasHistory: false,  // P/E, Market Cap depend on current price
    metrics: {
      pe: { label: "P/E", higherIsBetter: false },
      pb: { label: "P/B", higherIsBetter: false },
      peg: { label: "PEG (Current)", higherIsBetter: false },
      marketCap: { label: "Market Cap", higherIsBetter: null },
      evEbitda: { label: "EV/EBITDA", higherIsBetter: false },
      priceSales: { label: "P/Sales", higherIsBetter: false }
    }
  },
  profitability: {
    title: "Profitability",
    hasHistory: true,  // OPM, NPM have yearly history (ROE, ROCE are current-only)
    metrics: {
      operatingMargin: { label: "OPM", higherIsBetter: true },
      netProfitMargin: { label: "NPM", higherIsBetter: true },
      roe: { label: "ROE (Current)", higherIsBetter: true },
      roce: { label: "ROCE (Current)", higherIsBetter: true }
    }
  },
  growth: {
    title: "Growth (5Y CAGR)",
    hasHistory: false,  // Already shows aggregated 5Y data
    metrics: {
      salesGrowth: { label: "Sales", higherIsBetter: true },
      profitGrowth: { label: "Profit", higherIsBetter: true }
    }
  },
  balanceSheet: {
    title: "Balance Sheet",
    hasHistory: true,  // All items have yearly columns
    metrics: {
      netWorth: { label: "Net Worth", higherIsBetter: true },
      debtEquity: { label: "D/E", higherIsBetter: false },
      currentRatio: { label: "Current", higherIsBetter: true },
      interestCoverage: { label: "Int Cov", higherIsBetter: true },
      cashDebt: { label: "Cash/Debt", higherIsBetter: true },
      assetGrowth: { label: "Asset Growth YoY", higherIsBetter: true },
      cwipRatio: { label: "CWIP Ratio", higherIsBetter: null }
    }
  },
  shareholding: {
    title: "Shareholding",
    hasHistory: true,  // Has quarterly historical data
    metrics: {
      promoter: { label: "Promoter", higherIsBetter: null },
      fii: { label: "FII", higherIsBetter: null },
      dii: { label: "DII", higherIsBetter: null },
      public: { label: "Public", higherIsBetter: null },
      dividendYield: { label: "Div Yield", higherIsBetter: true }
    }
  },
  cashFlow: {
    title: "Cash Flow",
    hasHistory: true,  // Cash flow has yearly columns
    metrics: {
      operatingCashFlow: { label: "Operating (Cr.)", higherIsBetter: true },
      investingCashFlow: { label: "Investing (Cr.)", higherIsBetter: null },
      financingCashFlow: { label: "Financing (Cr.)", higherIsBetter: null },
      netCashFlow: { label: "Net Cash Flow (Cr.)", higherIsBetter: true }
    }
  },
  quarterly: {
    title: "Quarterly Results",
    hasHistory: true,  // Now has historical quarterly data
    metrics: {
      qtrlySales: { label: "Sales (Cr.)", higherIsBetter: true },
      salesYoY: { label: "Sales YoY", higherIsBetter: true },
      qtrlyNetProfit: { label: "Net Profit (Cr.)", higherIsBetter: true },
      profitYoY: { label: "Profit YoY", higherIsBetter: true },
      qtrlyEPS: { label: "EPS (Rs.)", higherIsBetter: true },
      qtrlyOPM: { label: "OPM %", higherIsBetter: true }
    }
  }
};

function getMetricValue(company, sectionKey, metricKey, year = null) {
  // If year is specified and this section has history, try yearlyData first
  if (year && company.yearlyData) {
    // First try exact year match
    if (company.yearlyData[year]) {
      const yearData = company.yearlyData[year];
      // Only use yearly data if the section exists AND the value is not null/undefined
      if (yearData[sectionKey] && yearData[sectionKey][metricKey] != null) {
        return yearData[sectionKey][metricKey];
      }
    }

    // For shareholding/quarterly, they use different periods (Dec/Sep/Jun vs Mar)
    // If exact match failed, try to find closest available data for this section
    if (sectionKey === 'shareholding' || sectionKey === 'quarterly') {
      const availableYears = Object.keys(company.yearlyData);
      // Find periods that have data for this section
      for (const availYear of availableYears) {
        const yearData = company.yearlyData[availYear];
        if (yearData[sectionKey] && yearData[sectionKey][metricKey] != null) {
          // Check if this is a close match (same year number)
          const selectedYearNum = year.match(/\d{4}/)?.[0];
          const availYearNum = availYear.match(/\d{4}/)?.[0];
          if (selectedYearNum === availYearNum) {
            return yearData[sectionKey][metricKey];
          }
        }
      }
    }
  }

  // Fall back to current/latest metrics (from metrics object)
  // This handles cases where selected year doesn't have data for this section
  if (company.metrics && company.metrics[sectionKey]) {
    return company.metrics[sectionKey][metricKey];
  }

  // Fallback for old saved data
  return null;
}

// Calculate available years across all companies (intersection)
function calculateAvailableYears(companiesArr) {
  if (companiesArr.length === 0) return [];

  // Collect all years from all companies
  const allYearSets = companiesArr
    .filter(c => c.availableYears && c.availableYears.length > 0)
    .map(c => new Set(c.availableYears));

  if (allYearSets.length === 0) return [];

  // Find union of all years (show all available years, not just intersection)
  const allYears = new Set();
  allYearSets.forEach(yearSet => {
    yearSet.forEach(year => allYears.add(year));
  });

  // Sort years (most recent last)
  return Array.from(allYears).sort((a, b) => {
    const yearA = parseInt(a.match(/\d{4}/)?.[0] || "0");
    const yearB = parseInt(b.match(/\d{4}/)?.[0] || "0");
    return yearA - yearB;
  });
}

// Migrate old company data format to new format
function migrateCompanyData(company) {
  // If company already has new format, return as-is
  if (company.yearlyData || company.availableYears) {
    return company;
  }

  // Migrate old format: treat existing data as "Latest"
  if (company.metrics) {
    company.yearlyData = { "Latest": company.metrics };
    company.availableYears = ["Latest"];
  }

  return company;
}

function renderSection(sectionKey, config, companiesArr, year = null) {
  const theme = getThemeColors();
  const metricKeys = Object.keys(config.metrics);
  const colWidth = "100px";

  // Only use year for sections that have history
  const useYear = config.hasHistory ? year : null;

  // Pre-calculate all metric values and their min/max for color coding (optimization)
  const metricData = metricKeys.map(metricKey => {
    const metricConfig = config.metrics[metricKey];
    const values = companiesArr.map(c => getMetricValue(c, sectionKey, metricKey, useYear));
    const numericValues = values.map(v => parseNumber(v));
    const validNums = numericValues.filter(v => v !== null);

    // Pre-calculate best/worst once per metric instead of per cell
    let best = null, worst = null;
    if (validNums.length >= 2 && metricConfig.higherIsBetter !== null) {
      best = metricConfig.higherIsBetter ? Math.max(...validNums) : Math.min(...validNums);
      worst = metricConfig.higherIsBetter ? Math.min(...validNums) : Math.max(...validNums);
    }

    return { metricKey, metricConfig, values, numericValues, best, worst };
  });

  // Build header row with company names
  const headerCells = companiesArr.map(c =>
    `<th style="padding:6px 8px;font-size:11px;width:${colWidth};min-width:${colWidth};max-width:${colWidth};overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:center;border:1px solid var(--ss-border, ${theme.border});color:var(--ss-text, ${theme.text});" title="${c.name}">${c.name}</th>`
  ).join("");

  // Build data rows for each metric (using pre-calculated values)
  const rows = metricData.map(({ metricConfig, values, numericValues, best, worst }) => {
    const cells = companiesArr.map((_, i) => {
      const value = values[i] || "-";
      let color = "";
      if (best !== null && numericValues[i] !== null) {
        color = numericValues[i] === best ? theme.good : (numericValues[i] === worst ? theme.bad : "");
      }
      return `<td style="padding:6px 8px;text-align:center;color:${color || `var(--ss-text, ${theme.text})`};width:${colWidth};min-width:${colWidth};max-width:${colWidth};border:1px solid var(--ss-border, ${theme.border});font-weight:${color ? '600' : 'normal'};background:var(--ss-bg, ${theme.bg});">${value}</td>`;
    }).join("");

    return `<tr><td style="padding:6px 8px;font-weight:500;position:sticky;left:0;background:var(--ss-sticky-bg, ${theme.stickyBg});min-width:80px;width:80px;border:1px solid var(--ss-border, ${theme.border});color:var(--ss-text, ${theme.text});">${metricConfig.label}</td>${cells}</tr>`;
  }).join("");

  // Add year indicator to title for sections with history
  const titleSuffix = useYear ? ` (${useYear})` : (config.hasHistory ? " (Latest)" : "");

  return `
    <div style="margin-bottom:16px;">
      <div style="font-weight:600;font-size:12px;color:var(--ss-text, ${theme.text});margin-bottom:8px;border-bottom:2px solid var(--ss-accent, ${theme.accent});padding-bottom:4px;">
        ${config.title}${titleSuffix}
      </div>
      <div style="overflow-x:auto;">
        <table style="border-collapse:collapse;font-size:12px;table-layout:fixed;">
          <thead>
            <tr style="background:var(--ss-header-bg, ${theme.headerBg});">
              <th style="padding:6px 8px;text-align:left;position:sticky;left:0;background:var(--ss-header-bg, ${theme.headerBg});min-width:80px;width:80px;border:1px solid var(--ss-border, ${theme.border});color:var(--ss-text, ${theme.text});">Metric</th>
              ${headerCells}
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;
}

function createComparisonPanel(companies, initialYear = null) {
  if (document.getElementById("screenersight-panel")) return;

  const theme = getThemeColors();
  const panel = document.createElement("div");
  panel.id = "screenersight-panel";
  panel.className = "screenersight-themed";  // Enable CSS variable theming

  // Migrate old company data and convert to array
  const companiesArr = Object.values(companies).map(migrateCompanyData);

  // Calculate available years across all companies
  availableYears = calculateAvailableYears(companiesArr);

  // Set selected year (default to latest/null if not specified)
  if (initialYear && availableYears.includes(initialYear)) {
    selectedYear = initialYear;
  } else {
    selectedYear = null;  // null = use current/latest data
  }

  // Build year selector HTML if years are available
  const hasYearlyData = availableYears.length > 0 && availableYears[0] !== "Latest";
  const yearSelectorHtml = hasYearlyData ? `
    <select id="sc-year-selector" style="
      padding:6px 12px;
      font-size:13px;
      border:1px solid ${theme.border};
      border-radius:4px;
      background:${theme.bgSecondary};
      color:${theme.text};
      cursor:pointer;
      min-width:100px;
    ">
      <option value="">Latest</option>
      ${availableYears.map(year => `<option value="${year}" ${selectedYear === year ? 'selected' : ''}>${year}</option>`).join("")}
    </select>
  ` : "";

  Object.assign(panel.style, {
    position: "fixed",
    bottom: "20px",
    right: "20px",
    width: "700px",
    maxHeight: "80vh",
    display: "flex",
    flexDirection: "column",
    background: `var(--ss-bg, ${theme.bg})`,
    borderRadius: "10px",
    boxShadow: "0 10px 30px rgba(0,0,0,0.3)",
    zIndex: "99999",
    fontFamily: "system-ui, sans-serif",
    fontSize: "13px",
    transition: "background 0.2s ease, color 0.2s ease",
    color: `var(--ss-text, ${theme.text})`
  });

  // Store original styles for toggle
  panel.dataset.expanded = "false";

  // Render sections with selected year
  const sections = Object.entries(METRIC_CONFIG)
    .map(([key, config]) => renderSection(key, config, companiesArr, selectedYear))
    .join("");

  panel.innerHTML = `
    <div id="sc-panel-header" style="display:flex;justify-content:space-between;align-items:center;padding:16px;border-bottom:1px solid var(--ss-border, ${theme.border});background:var(--ss-bg, ${theme.bg});border-radius:10px 10px 0 0;flex-shrink:0;">
      <h3 style="margin:0;font-size:14px;color:var(--ss-text, ${theme.text});">📊 ScreenerSight</h3>
      <div style="display:flex;gap:8px;align-items:center;">
        <button id="sc-add-company-btn" title="Add Current Company" style="background:#2563eb;border:none;cursor:pointer;font-size:11px;padding:4px 10px;border-radius:4px;color:#fff;font-weight:500;">➕ Add</button>
        <span style="font-size:11px;color:var(--ss-text-secondary, ${theme.textSecondary});">${companiesArr.length} companies</span>
        ${yearSelectorHtml}
        <button id="sc-darkmode-btn" title="Toggle Dark Mode" style="background:none;border:none;cursor:pointer;font-size:14px;padding:2px 6px;">${isDarkMode ? '☀️' : '🌙'}</button>
        <div style="position:relative;display:inline-block;">
          <button id="sc-export-btn" title="Export" style="background:none;border:none;cursor:pointer;font-size:14px;padding:2px 6px;">📥</button>
          <div id="sc-export-menu" style="display:none;position:absolute;top:100%;right:0;background:var(--ss-bg, ${theme.bg});border:1px solid var(--ss-border, ${theme.border});border-radius:4px;box-shadow:0 2px 8px rgba(0,0,0,0.15);z-index:100000;">
            <button id="sc-export-csv" style="display:block;width:100%;padding:8px 16px;border:none;background:none;cursor:pointer;text-align:left;font-size:12px;white-space:nowrap;color:var(--ss-text, ${theme.text});">📄 Export CSV</button>
            <button id="sc-export-xlsx" style="display:block;width:100%;padding:8px 16px;border:none;background:none;cursor:pointer;text-align:left;font-size:12px;white-space:nowrap;border-top:1px solid var(--ss-border, ${theme.border});color:var(--ss-text, ${theme.text});">📊 Export Excel</button>
            <button id="sc-export-pdf" style="display:block;width:100%;padding:8px 16px;border:none;background:none;cursor:pointer;text-align:left;font-size:12px;white-space:nowrap;border-top:1px solid var(--ss-border, ${theme.border});color:var(--ss-text, ${theme.text});">📑 Export PDF</button>
          </div>
        </div>
        <button id="sc-expand-btn" title="Expand" style="background:none;border:none;cursor:pointer;font-size:14px;padding:2px 6px;">⛶</button>
        <button id="sc-close-btn" title="Close" style="background:none;border:none;cursor:pointer;font-size:16px;padding:2px 6px;">✕</button>
      </div>
    </div>
    <div id="sc-panel-content" style="flex:1;overflow-y:auto;padding:16px;">
      ${sections}
      ${renderNotesSection(companiesArr)}
      <div style="margin-top:12px;padding-top:8px;border-top:1px solid var(--ss-border, ${theme.border});">
        <div style="font-weight:600;font-size:12px;color:var(--ss-text, ${theme.text});margin-bottom:6px;">Remove Company</div>
        <div style="display:flex;flex-wrap:wrap;gap:4px;">
          ${companiesArr.map(c => `
            <button class="sc-remove-btn" data-company="${c.name}"
              style="font-size:11px;padding:4px 8px;border:1px solid var(--ss-border, ${theme.border});border-radius:4px;background:var(--ss-bg-secondary, ${theme.bgSecondary});cursor:pointer;color:var(--ss-text, ${theme.text});">
              ✕ ${c.name}
            </button>
          `).join("")}
        </div>
      </div>
      <div style="margin-top:16px;padding-top:12px;border-top:1px solid var(--ss-border, ${theme.border});text-align:center;">
        <a href="https://chromewebstore.google.com/detail/screenersight/fllapdnacjjhnejgoldafmagjmminmjn/reviews" target="_blank"
           style="font-size:12px;color:var(--ss-accent, ${theme.accent});text-decoration:none;display:inline-flex;align-items:center;gap:4px;">
          ⭐ Enjoying ScreenerSight? Rate us on Chrome Web Store
        </a>
      </div>
    </div>
  `;

  // Add event listeners
  const exportMenu = panel.querySelector("#sc-export-menu");

  panel.querySelector("#sc-export-btn").onclick = (e) => {
    e.stopPropagation();
    exportMenu.style.display = exportMenu.style.display === "none" ? "block" : "none";
  };

  panel.querySelector("#sc-export-csv").onclick = () => {
    exportToCSV(companiesArr);
    exportMenu.style.display = "none";
  };

  panel.querySelector("#sc-export-xlsx").onclick = () => {
    exportToXLSX(companiesArr);
    exportMenu.style.display = "none";
  };

  panel.querySelector("#sc-export-pdf").onclick = () => {
    exportToPDF(companiesArr);
    exportMenu.style.display = "none";
  };

  // Close menu when clicking elsewhere
  document.addEventListener("click", () => {
    exportMenu.style.display = "none";
  });

  // Year selector change handler - only updates content, not full panel
  const yearSelector = panel.querySelector("#sc-year-selector");
  if (yearSelector) {
    yearSelector.onchange = (e) => {
      const newYear = e.target.value || null;  // Empty string = Latest = null
      selectedYear = newYear;

      // Only update the content section, not the entire panel
      const contentDiv = panel.querySelector("#sc-panel-content");
      if (contentDiv) {
        const sections = Object.entries(METRIC_CONFIG)
          .map(([key, config]) => renderSection(key, config, companiesArr, selectedYear))
          .join("");
        contentDiv.innerHTML = `
          ${sections}
          ${renderNotesSection(companiesArr)}
          <div style="margin-top:12px;padding-top:8px;border-top:1px solid var(--ss-border, ${theme.border});">
            <div style="font-weight:600;font-size:12px;color:var(--ss-text, ${theme.text});margin-bottom:6px;">Remove Company</div>
            <div style="display:flex;flex-wrap:wrap;gap:4px;">
              ${companiesArr.map(c => `
                <button class="sc-remove-btn" data-company="${c.name}"
                  style="font-size:11px;padding:4px 8px;border:1px solid var(--ss-border, ${theme.border});border-radius:4px;background:var(--ss-bg-secondary, ${theme.bgSecondary});cursor:pointer;color:var(--ss-text, ${theme.text});">
                  ✕ ${c.name}
                </button>
              `).join("")}
            </div>
          </div>
          <div style="margin-top:16px;padding-top:12px;border-top:1px solid var(--ss-border, ${theme.border});text-align:center;">
            <a href="https://chromewebstore.google.com/detail/screenersight/fllapdnacjjhnejgoldafmagjmminmjn/reviews" target="_blank"
               style="font-size:12px;color:var(--ss-accent, ${theme.accent});text-decoration:none;display:inline-flex;align-items:center;gap:4px;">
              ⭐ Enjoying ScreenerSight? Rate us on Chrome Web Store
            </a>
          </div>
        `;
        // Re-attach event handlers for the new buttons
        attachContentEventHandlers(panel, companiesArr);
      }
    };
  }

  // Dark mode toggle
  panel.querySelector("#sc-darkmode-btn").onclick = () => {
    toggleDarkMode();
  };

  // Add current company button
  panel.querySelector("#sc-add-company-btn").onclick = async () => {
    const addBtn = panel.querySelector("#sc-add-company-btn");

    if (typeof window.extractCompanyData !== "function") {
      console.error("extractCompanyData not found on window");
      return;
    }

    try {
      const data = window.extractCompanyData();

      await saveCompany(data);

      addBtn.textContent = "✅ Added";
      addBtn.style.background = "#16a34a";
      addBtn.disabled = true;

      // Refresh comparison panel
      panel.remove();
      loadAndRenderComparison();
    } catch (err) {
      console.error("Extraction error:", err);
    }
  };

  panel.querySelector("#sc-close-btn").onclick = () => {
    panel.remove();
    showToggleButton();
    // Show the Add to Compare button again (stays at bottom-right)
    const addBtn = document.getElementById("screenersight-btn");
    if (addBtn) {
      addBtn.style.display = "block";
      addBtn.textContent = "➕ Add to Compare";
      addBtn.style.background = "#2563eb";
      addBtn.disabled = false;
    }
  };

  panel.querySelector("#sc-expand-btn").onclick = () => {
    const btn = panel.querySelector("#sc-expand-btn");
    if (panel.dataset.expanded === "false") {
      // Expand to full screen
      panel.style.width = "90vw";
      panel.style.height = "90vh";
      panel.style.maxHeight = "90vh";
      panel.style.bottom = "5vh";
      panel.style.right = "5vw";
      panel.dataset.expanded = "true";
      btn.textContent = "⛶";
      btn.title = "Collapse";
    } else {
      // Collapse to normal
      panel.style.width = "700px";
      panel.style.height = "auto";
      panel.style.maxHeight = "80vh";
      panel.style.bottom = "20px";
      panel.style.right = "20px";
      panel.dataset.expanded = "false";
      btn.textContent = "⛶";
      btn.title = "Expand";
    }
  };

  attachContentEventHandlers(panel, companiesArr);

  document.body.appendChild(panel);

  // Hide the Add to Compare button when panel is open (so it doesn't block exports)
  const addBtn = document.getElementById("screenersight-btn");
  if (addBtn) {
    addBtn.style.display = "none";
  }
}

// Helper function to attach event handlers to dynamically rendered content
function attachContentEventHandlers(panel, companiesArr) {
  panel.querySelectorAll(".sc-remove-btn").forEach(btn => {
    btn.onclick = () => {
      const companyName = btn.dataset.company;
      removeCompany(companyName);
    };
  });

  // Notes edit button handlers
  panel.querySelectorAll(".ss-edit-notes-btn").forEach(btn => {
    btn.onclick = () => {
      const companyName = btn.dataset.company;
      const currentNotes = btn.dataset.notes;
      showNotesEditor(companyName, currentNotes, () => {
        // Refresh panel after notes saved
        panel.remove();
        loadAndRenderComparison();
      });
    };
  });
}




function createToggleButton() {
  if (document.getElementById("screenersight-toggle")) return;

  const btn = document.createElement("button");
  btn.id = "screenersight-toggle";
  btn.textContent = "📊";
  btn.title = "Show Compare Panel";

  Object.assign(btn.style, {
    position: "fixed",
    bottom: "80px",
    right: "20px",
    zIndex: "99998",
    padding: "10px 14px",
    background: "#1f2937",
    color: "#fff",
    border: "none",
    borderRadius: "50%",
    fontSize: "18px",
    cursor: "pointer",
    boxShadow: "0 4px 12px rgba(0,0,0,0.2)",
    display: "none" // Hidden by default
  });

  btn.onclick = () => {
    btn.style.display = "none";
    loadAndRenderComparison();
  };

  document.body.appendChild(btn);
}

function showToggleButton() {
  const toggle = document.getElementById("screenersight-toggle");
  if (toggle) {
    toggle.style.display = "block";
  }
}

// ============================================
// (License/trial UI removed - extension is free)
// ============================================


// ============================================
// INITIALIZATION - Optimized for fast button display
// ============================================

// Initialize immediately when DOM is ready (no artificial delay)
function startInitialization() {
  // Load dark mode preference in parallel (doesn't block button)
  loadDarkModePreference();
  createFloatingButton();
  createToggleButton();
}

// Start as soon as possible - check if DOM is already ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startInitialization);
} else {
  // DOM already ready, start immediately
  startInitialization();
}
