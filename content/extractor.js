// ============================================
// DOM QUERIES - Always fresh (no caching to avoid stale data)
// ============================================

function getDomElements() {
  // Always query fresh DOM elements to avoid stale data issues
  // when navigating between company pages (SPA navigation)

  // Find shareholding section - try multiple selectors
  let shareholdingSection = document.querySelector("#shareholding, .shareholding-table, [data-section='shareholding']");
  if (!shareholdingSection) {
    // Fallback: search sections for one containing "Shareholding" text
    document.querySelectorAll("section").forEach(section => {
      if (!shareholdingSection) {
        const heading = section.querySelector("h2, h3, .section-heading");
        if (heading && heading.textContent?.includes("Shareholding")) {
          shareholdingSection = section;
        }
      }
    });
  }

  return {
    topRatios: document.querySelector("#top-ratios"),
    shareholding: shareholdingSection,
    allTables: Array.from(document.querySelectorAll("table")), // Convert to array to ensure fresh copy
    allSections: Array.from(document.querySelectorAll("section")),
    profitLoss: document.querySelector("#profit-loss, [data-section='profit-loss']"),
    companyName: document.querySelector("h1")?.textContent?.trim() || "Unknown"
  };
}

function extractTopRatios() {
  const ratios = {};
  const dom = getDomElements();
  const container = dom.topRatios;
  if (!container) return ratios;

  const items = container.querySelectorAll("li");

  items.forEach(li => {
    const name = li.querySelector(".name")?.textContent?.trim();
    const value = li.querySelector(".value")?.textContent?.trim();

    if (name && value) {
      ratios[name] = value;
    }
  });

  return ratios;
}

// Extract data from the "Ratios" or other data tables on the page
function extractFromDataTables() {
  const data = {};
  const dom = getDomElements();

  // Look for ratio tables - search sections AND tables for comprehensive extraction
  const elementsToSearch = [...dom.allSections, ...dom.allTables];

  elementsToSearch.forEach(element => {
    const rows = element.querySelectorAll("li, tr");
    rows.forEach(row => {
      // For list items (li elements)
      const nameEl = row.querySelector(".name");
      const valueEl = row.querySelector(".value, .number");

      if (nameEl && valueEl) {
        const name = nameEl.textContent?.trim();
        const value = valueEl.textContent?.trim();
        if (name && value && !data[name]) {
          data[name] = value;
        }
        return;
      }

      // For table rows - get first cell as name, last non-empty cell as value
      const cells = row.querySelectorAll("td, th");
      if (cells.length >= 2) {
        const name = cells[0]?.textContent?.trim();
        if (!name) return;

        // Find the last non-empty cell value (for multi-year tables, this is the latest year)
        let value = null;
        for (let i = cells.length - 1; i > 0; i--) {
          const cellText = cells[i]?.textContent?.trim();
          if (cellText && cellText !== "-" && cellText !== "") {
            value = cellText;
            break;
          }
        }

        if (name && value && !data[name]) {
          data[name] = value;
        }
      }
    });
  });

  return data;
}

// Extract shareholding pattern (with historical quarterly data)
function extractShareholding() {
  const result = { years: [], data: {}, latest: {}, pledged: null };
  const dom = getDomElements();

  // Use cached shareholding section
  const shSection = dom.shareholding;
  if (!shSection) return result;

  const table = shSection.tagName === "TABLE" ? shSection : shSection.querySelector("table");
  if (!table) return result;

  // Extract period headers (Dec 2022, Mar 2023, etc.)
  const periodHeaders = extractYearHeaders(table);
  if (periodHeaders.length === 0) return result;

  result.years = periodHeaders.map(p => p.label);

  // Initialize data structure for each period
  periodHeaders.forEach(({ label }) => {
    result.data[label] = {};
  });

  const rows = table.querySelectorAll("tr");
  rows.forEach(row => {
    const cells = row.querySelectorAll("td, th");
    if (cells.length >= 2) {
      const label = cells[0]?.textContent?.trim()?.toLowerCase() || "";
      if (!label) return;

      // Extract values for each period
      periodHeaders.forEach(({ index, label: periodLabel }) => {
        const value = cells[index]?.textContent?.trim();
        if (value && value !== "-") {
          if ((label.includes("promoter") || label.includes("promotors")) && !label.includes("pledge")) {
            result.data[periodLabel].promoter = value;
          } else if (label.includes("fii") || label.includes("foreign")) {
            result.data[periodLabel].fii = value;
          } else if (label.includes("dii") || label.includes("domestic")) {
            result.data[periodLabel].dii = value;
          } else if (label.includes("public") || label.includes("others")) {
            result.data[periodLabel].public = value;
          } else if (label.includes("pledge")) {
            result.data[periodLabel].pledged = value;
          }
        }
      });
    }
  });

  // Try to find pledged % - use textContent for initial search (faster)
  const sectionText = shSection.textContent || "";

  // Pledged percentage patterns
  const pledgePatterns = [
    /Pledged[:\s]+(\d+\.?\d*)\s*%/i,
    /(\d+\.?\d*)\s*%\s*[Pp]ledged/i,
    /Promoter.*[Pp]ledge[d]?[:\s]+(\d+\.?\d*)/i,
    /[Pp]ledge[d]?\s*(?:percentage|%|holding)[:\s]*(\d+\.?\d*)/i
  ];

  for (const pattern of pledgePatterns) {
    const match = sectionText.match(pattern);
    if (match) {
      result.pledged = match[1] + "%";
      break;
    }
  }

  // Method 2: Look for pledged in top-ratios (use cache)
  if (!result.pledged && dom.topRatios) {
    const topText = dom.topRatios.textContent || "";
    for (const pattern of pledgePatterns) {
      const match = topText.match(pattern);
      if (match) {
        result.pledged = match[1] + "%";
        break;
      }
    }
  }

  // Method 3: Search entire page for pledged info (last resort, more expensive)
  if (!result.pledged) {
    const pageText = document.body.textContent || "";
    const pledgeMatch = pageText.match(/[Pp]romoter[s]?\s+[Hh]olding\s+[Pp]ledged[:\s]+(\d+\.?\d*)\s*%/i);
    if (pledgeMatch) {
      result.pledged = pledgeMatch[1] + "%";
    }
  }

  // Set latest data for backward compatibility (last period)
  if (result.years.length > 0) {
    const latestPeriod = result.years[result.years.length - 1];
    result.latest = { ...result.data[latestPeriod] };
    // Add pledged if found separately but not in table
    if (result.pledged && !result.latest.pledged) {
      result.latest.pledged = result.pledged;
    }
  }

  return result;
}

function extractCompanyName() {
  const dom = getDomElements();
  return dom.companyName;
}

// Helper to find value by partial key match
function findValue(data, ...patterns) {
  for (const pattern of patterns) {
    // Try exact match first
    if (data[pattern]) return data[pattern];
    // Try partial match
    for (const key of Object.keys(data)) {
      if (key.includes(pattern) || pattern.includes(key)) {
        return data[key];
      }
    }
  }
  return null;
}

function parseNum(value) {
  if (!value) return null;
  // Remove ₹, %, x, commas, Cr., and spaces
  const cleaned = value
    .replace(/[₹%,x]/g, "")
    .replace("Cr.", "")
    .replace(/\s/g, "")
    .trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? null : num;
}

// Extract year headers from a table (e.g., "Mar 2024", "Mar 2023", etc.)
function extractYearHeaders(table) {
  const years = [];
  // Find header row - usually first row with th elements or first tr
  const headerRow = table.querySelector('thead tr') || table.querySelector('tr');
  if (!headerRow) return years;

  const headers = headerRow.querySelectorAll('th, td');
  headers.forEach((th, index) => {
    const text = th.textContent?.trim();
    // Match patterns like "Mar 2024", "Dec 2023", "2024", etc.
    if (text && /\b(19|20)\d{2}\b/.test(text)) {
      years.push({ index, label: text });
    }
  });

  return years;
}

function calculatePB(currentPrice, bookValue) {
  const price = parseNum(currentPrice);
  const book = parseNum(bookValue);
  if (price && book) {
    return (price / book).toFixed(2);
  }
  return null;
}

function calculateDebtEquity(extraData) {
  const borrowings = parseNum(findValue(extraData, "Borrowings"));
  const equity = parseNum(findValue(extraData, "Equity Capital", "Equity"));
  const reserves = parseNum(findValue(extraData, "Reserves"));
  if (borrowings !== null && equity !== null && reserves !== null) {
    const totalEquity = equity + reserves;
    if (totalEquity > 0) {
      return (borrowings / totalEquity).toFixed(2);
    }
  }
  return null;
}

function calculateInterestCoverage(extraData) {
  const operatingProfit = parseNum(findValue(extraData, "Operating Profit"));
  const interest = parseNum(findValue(extraData, "Interest"));
  if (operatingProfit !== null && interest !== null && interest > 0) {
    return (operatingProfit / interest).toFixed(1) + "x";
  }
  return null;
}

function calculateNetProfitMargin(extraData) {
  const netProfit = parseNum(findValue(extraData, "Net Profit"));
  const sales = parseNum(findValue(extraData, "Sales"));
  if (netProfit !== null && sales !== null && sales > 0) {
    return ((netProfit / sales) * 100).toFixed(1) + "%";
  }
  return null;
}

function calculatePriceSales(extraData, topRatios) {
  // First check if P/Sales is directly available on the page
  const directPSales = findValue(extraData, "Price to Sales", "P/Sales", "Price/Sales", "PS Ratio") ||
                       findValue(topRatios || {}, "Price to Sales", "P/Sales", "Price/Sales", "PS Ratio");
  if (directPSales) return directPSales;

  // Market Cap / Sales
  const marketCap = parseNum(findValue(extraData, "Market Cap")) ||
                    parseNum(findValue(topRatios || {}, "Market Cap"));
  const sales = parseNum(findValue(extraData, "Sales", "Revenue", "Total Revenue"));
  if (marketCap !== null && sales !== null && sales > 0) {
    return (marketCap / sales).toFixed(2);
  }
  return null;
}

function calculateEVEbitda(extraData, topRatios) {
  // First check if EV/EBITDA is directly available on the page
  const directEV = findValue(extraData, "EV/EBITDA", "EV / EBITDA", "EV/Ebitda", "Enterprise Value/EBITDA") ||
                   findValue(topRatios || {}, "EV/EBITDA", "EV / EBITDA", "EV/Ebitda", "Enterprise Value/EBITDA");
  if (directEV) return directEV;

  // EV = Market Cap + Debt - Cash
  // EBITDA = Operating Profit + Depreciation
  const marketCap = parseNum(findValue(extraData, "Market Cap")) ||
                    parseNum(findValue(topRatios || {}, "Market Cap"));
  const borrowings = parseNum(findValue(extraData, "Borrowings", "Total Debt", "Debt"));
  const operatingProfit = parseNum(findValue(extraData, "Operating Profit", "EBIT"));
  const depreciation = parseNum(findValue(extraData, "Depreciation", "Depreciation & Amortization"));

  // Try to find cash (might be in different formats)
  const cash = parseNum(findValue(extraData, "Cash", "Cash & Bank", "Cash Equivalents")) || 0;

  if (marketCap !== null && operatingProfit !== null) {
    const ev = marketCap + (borrowings || 0) - cash;
    const ebitda = operatingProfit + (depreciation || 0);
    if (ebitda > 0) {
      return (ev / ebitda).toFixed(2);
    }
  }
  return null;
}

function calculateCurrentRatio(extraData) {
  // Current Assets / Current Liabilities
  // Approximate: (Other Assets) / (Other Liabilities) - rough estimate
  const otherAssets = parseNum(findValue(extraData, "Other Assets"));
  const otherLiabilities = parseNum(findValue(extraData, "Other Liabilities"));
  if (otherAssets !== null && otherLiabilities !== null && otherLiabilities > 0) {
    return (otherAssets / otherLiabilities).toFixed(2);
  }
  return null;
}

function calculateCashDebt(extraData) {
  // Cash / Debt ratio
  // Use Investments as proxy for cash (includes liquid investments)
  const investments = parseNum(findValue(extraData, "Investments"));
  const borrowings = parseNum(findValue(extraData, "Borrowings"));

  if (investments !== null && borrowings !== null && borrowings > 0) {
    return (investments / borrowings).toFixed(2);
  }
  return null;
}

function calculatePEG(pe, profitGrowth) {
  // PEG = P/E ratio / Earnings Growth Rate
  // Lower PEG is better (< 1 = undervalued, > 2 = overvalued)
  const peNum = parseNum(pe);
  const growthNum = parseNum(profitGrowth);

  if (peNum !== null && growthNum !== null && growthNum > 0) {
    return (peNum / growthNum).toFixed(2);
  }
  return null;
}

function calculateYoYGrowth(current, lastYear) {
  const curr = parseNum(current);
  const prev = parseNum(lastYear);
  if (curr !== null && prev !== null && prev !== 0) {
    const growth = ((curr - prev) / Math.abs(prev)) * 100;
    return growth.toFixed(1) + "%";
  }
  return null;
}

function extractQuarterlyData() {
  const result = { quarters: [], data: {}, latest: {} };
  const dom = getDomElements();

  // Find Quarterly Results table by looking for specific structure
  dom.allTables.forEach(table => {
    if (result.quarters.length > 0) return; // Already found

    const tableText = table.textContent || "";
    // Check if this table has quarterly data markers (has quarterly months like Jun, Sep, Dec)
    const hasQuarterlyMarkers = /\b(Jun|Sep|Dec)\s+\d{4}\b/.test(tableText);
    if (!hasQuarterlyMarkers) return;

    if (tableText.includes("Sales") && tableText.includes("EPS") && tableText.includes("Net Profit")) {
      // Extract quarter headers
      const quarterHeaders = extractYearHeaders(table);
      if (quarterHeaders.length === 0) return;

      result.quarters = quarterHeaders.map(q => q.label);

      // Initialize data structure for each quarter
      quarterHeaders.forEach(({ label }) => {
        result.data[label] = {};
      });

      const rows = table.querySelectorAll("tr");
      rows.forEach(row => {
        const cells = row.querySelectorAll("td, th");
        if (cells.length >= 2) {
          const label = cells[0]?.textContent?.trim();
          if (!label) return;

          // Extract values for each quarter
          quarterHeaders.forEach(({ index, label: qtrLabel }, qIdx) => {
            const value = cells[index]?.textContent?.trim();
            if (value && value !== "-") {
              if (label.includes("Sales") && !label.includes("Price")) {
                result.data[qtrLabel].qtrlySales = value;
                // Calculate YoY (4 quarters back)
                if (qIdx >= 4) {
                  const prevQtr = quarterHeaders[qIdx - 4].label;
                  const prevValue = result.data[prevQtr]?.qtrlySales;
                  if (prevValue) {
                    result.data[qtrLabel].salesYoY = calculateYoYGrowth(value, prevValue);
                  }
                }
              } else if (label.includes("Net Profit") && !label.includes("before")) {
                result.data[qtrLabel].qtrlyNetProfit = value;
                // Calculate YoY
                if (qIdx >= 4) {
                  const prevQtr = quarterHeaders[qIdx - 4].label;
                  const prevValue = result.data[prevQtr]?.qtrlyNetProfit;
                  if (prevValue) {
                    result.data[qtrLabel].profitYoY = calculateYoYGrowth(value, prevValue);
                  }
                }
              } else if (label.includes("EPS")) {
                result.data[qtrLabel].qtrlyEPS = value;
              } else if (label === "OPM %" || label.includes("OPM")) {
                result.data[qtrLabel].qtrlyOPM = value;
              }
            }
          });
        }
      });

      // Set latest data (last quarter) for backward compatibility
      if (result.quarters.length > 0) {
        const latestQtr = result.quarters[result.quarters.length - 1];
        result.latest = { ...result.data[latestQtr] };
      }
    }
  });

  return result;
}

function extractCashFlowData() {
  const result = { years: [], data: {}, latest: {} };
  const dom = getDomElements();

  // Find Cash Flows section/table - combine sections and tables for search
  const elementsToSearch = [...dom.allSections, ...dom.allTables];

  for (const element of elementsToSearch) {
    if (result.years.length > 0) break; // Already found

    const text = element.textContent || "";
    if (text.includes("Cash from Operating Activity") || text.includes("Cash Flows")) {
      const table = element.tagName === "TABLE" ? element : element.querySelector("table");
      if (!table) continue;

      // Extract year headers
      const yearHeaders = extractYearHeaders(table);
      if (yearHeaders.length === 0) {
        // Fallback: try to get years from first row with numeric columns
        const firstRow = table.querySelector("tr");
        if (firstRow) {
          const cells = firstRow.querySelectorAll("td, th");
          cells.forEach((cell, index) => {
            const cellText = cell.textContent?.trim();
            if (cellText && /\b(19|20)\d{2}\b/.test(cellText)) {
              yearHeaders.push({ index, label: cellText });
            }
          });
        }
      }
      if (yearHeaders.length === 0) continue;

      result.years = yearHeaders.map(y => y.label);

      // Initialize data structure for each year
      yearHeaders.forEach(({ label }) => {
        result.data[label] = {};
      });

      const rows = table.querySelectorAll("tr");
      rows.forEach(row => {
        const cells = row.querySelectorAll("td, th");
        if (cells.length >= 2) {
          const label = cells[0]?.textContent?.trim();
          if (!label) return;

          // Extract values for each year
          yearHeaders.forEach(({ index, label: yearLabel }) => {
            const value = cells[index]?.textContent?.trim();
            if (value && value !== "-") {
              if (label.includes("Operating Activity")) {
                result.data[yearLabel].operatingCashFlow = value;
              } else if (label.includes("Investing Activity")) {
                result.data[yearLabel].investingCashFlow = value;
              } else if (label.includes("Financing Activity")) {
                result.data[yearLabel].financingCashFlow = value;
              } else if (label.includes("Net Cash Flow")) {
                result.data[yearLabel].netCashFlow = value;
              }
            }
          });
        }
      });

      // Set latest data for backward compatibility
      if (result.years.length > 0) {
        const latestYear = result.years[result.years.length - 1];
        result.latest = { ...result.data[latestYear] };
      }
    }
  }

  return result;
}

// Helper function to extract P&L data from a table
function extractPLFromTable(table, yearHeaders, result) {
  result.years = yearHeaders.map(y => y.label);

  // Initialize data structure for each year
  yearHeaders.forEach(({ label }) => {
    result.data[label] = {};
  });

  const rows = table.querySelectorAll("tr");

  rows.forEach(row => {
    const cells = row.querySelectorAll("td, th");
    if (cells.length >= 2) {
      const label = cells[0]?.textContent?.trim();
      if (!label) return;

      // Extract values for each year
      yearHeaders.forEach(({ index, label: yearLabel }) => {
        const value = cells[index]?.textContent?.trim();
        if (value && value !== "-") {
          if (label === "Sales" || label === "Sales +" || label.startsWith("Sales")) {
            result.data[yearLabel].sales = value;
          } else if (label.includes("Operating Profit")) {
            result.data[yearLabel].operatingProfit = value;
          } else if (label === "Net Profit" || label === "Net Profit +" || label.startsWith("Net Profit")) {
            result.data[yearLabel].netProfit = value;
          } else if (label === "OPM %" || label.includes("OPM")) {
            result.data[yearLabel].opm = value;
          } else if (label === "Interest") {
            result.data[yearLabel].interest = value;
          } else if (label === "Depreciation") {
            result.data[yearLabel].depreciation = value;
          }
        }
      });
    }
  });

  // Calculate margins if not directly available
  yearHeaders.forEach(({ label: yearLabel }) => {
    const yearData = result.data[yearLabel];
    const sales = parseNum(yearData.sales);
    const operatingProfit = parseNum(yearData.operatingProfit);
    const netProfit = parseNum(yearData.netProfit);

    // Calculate OPM if not present
    if (!yearData.opm && sales && operatingProfit) {
      yearData.opm = ((operatingProfit / sales) * 100).toFixed(1) + "%";
    }
    // Calculate NPM
    if (sales && netProfit) {
      yearData.npm = ((netProfit / sales) * 100).toFixed(1) + "%";
    }
  });

  // Set latest data for backward compatibility
  if (result.years.length > 0) {
    const latestYear = result.years[result.years.length - 1];
    result.latest = { ...result.data[latestYear] };
  }
}

// Extract Profit & Loss data for historical profitability metrics
function extractProfitLossData() {
  const result = { years: [], data: {}, latest: {} };
  const dom = getDomElements();

  // First try: Use cached P&L section
  let plSection = dom.profitLoss;

  // Fallback: Search all sections by heading text
  if (!plSection) {
    dom.allSections.forEach(section => {
      if (plSection) return;
      const heading = section.querySelector("h2, h3, .section-heading");
      const headingText = heading?.textContent || "";
      if (headingText.includes("Profit") && headingText.includes("Loss")) {
        plSection = section;
      }
    });
  }

  // If found P&L section, extract from its table
  if (plSection) {
    const table = plSection.querySelector("table");
    if (table) {
      const yearHeaders = extractYearHeaders(table);
      if (yearHeaders.length > 0) {
        extractPLFromTable(table, yearHeaders, result);
        return result;
      }
    }
  }

  // Fallback: Search all cached tables for P&L pattern
  dom.allTables.forEach(table => {
    if (result.years.length > 0) return; // Already found

    const text = table.textContent || "";
    // Exclude tables with quarterly markers
    const hasQuarterlyHeaders = /\b(Jun|Sep|Dec)\s+\d{4}\b/.test(text) && !/\bMar\s+\d{4}\b/.test(text);
    if (hasQuarterlyHeaders) return;

    if (text.includes("Sales") && text.includes("Operating Profit") && text.includes("Net Profit")) {
      const yearHeaders = extractYearHeaders(table);
      if (yearHeaders.length === 0) return;

      // Check if this looks like annual data (has "Mar" in headers)
      const hasAnnualHeaders = yearHeaders.some(y => y.label.includes("Mar") || /^\d{4}$/.test(y.label));
      if (!hasAnnualHeaders) return;

      extractPLFromTable(table, yearHeaders, result);
    }
  });

  return result;
}

function extractGrowthData() {
  const growth = {};
  const dom = getDomElements();

  // Find all tables with growth data
  dom.allTables.forEach(table => {
    const text = table.textContent || "";
    if (text.includes("Compounded") || text.includes("Growth")) {
      const rows = table.querySelectorAll("tr");
      let growthType = null;

      rows.forEach(row => {
        const cells = row.querySelectorAll("td, th");
        const cellTexts = Array.from(cells).map(c => c.textContent?.trim());

        // Row with 1 cell = growth type header
        if (cellTexts.length === 1 && cellTexts[0]) {
          growthType = cellTexts[0]; // "Compounded Sales Growth", etc.
        }

        // Row with 2 cells = time period + value, get 5 Years value
        if (cellTexts.length === 2 && growthType && cellTexts[0] === "5 Years:") {
          growth[growthType] = cellTexts[1];
        }
      });
    }
  });

  return growth;
}

function extractBalanceSheetData() {
  const result = { years: [], data: {}, latest: {} };
  const dom = getDomElements();

  // Find Balance Sheet table by looking for specific markers
  const elementsToSearch = [...dom.allSections, ...dom.allTables];

  for (const element of elementsToSearch) {
    if (result.years.length > 0) break; // Already found

    const text = element.textContent || "";
    // Balance Sheet has these specific rows
    if (text.includes("Equity Capital") && text.includes("Reserves") && text.includes("Total Assets")) {
      const table = element.tagName === "TABLE" ? element : element.querySelector("table");
      if (!table) continue;

      // Extract year headers
      const yearHeaders = extractYearHeaders(table);
      if (yearHeaders.length === 0) continue;

      result.years = yearHeaders.map(y => y.label);

      // Initialize data structure for each year
      yearHeaders.forEach(({ label }) => {
        result.data[label] = {};
      });

      const rows = table.querySelectorAll("tr");
      rows.forEach(row => {
        const cells = row.querySelectorAll("td, th");
        if (cells.length >= 3) {
          const label = cells[0]?.textContent?.trim();
          if (!label) return;

          // Extract values for each year
          yearHeaders.forEach(({ index, label: yearLabel }) => {
            const value = cells[index]?.textContent?.trim();
            if (value && value !== "-") {
              if (label.includes("Equity Capital")) {
                result.data[yearLabel].equityCapital = value;
              } else if (label === "Reserves" || label.startsWith("Reserves")) {
                result.data[yearLabel].reserves = value;
              } else if (label.includes("Total Assets")) {
                result.data[yearLabel].totalAssets = value;
              } else if (label === "Fixed Assets" || label.startsWith("Fixed Assets")) {
                result.data[yearLabel].fixedAssets = value;
              } else if (label === "CWIP") {
                result.data[yearLabel].cwip = value;
              } else if (label.includes("Borrowings")) {
                result.data[yearLabel].borrowings = value;
              } else if (label.includes("Other Liabilities")) {
                result.data[yearLabel].otherLiabilities = value;
              } else if (label.includes("Other Assets")) {
                result.data[yearLabel].otherAssets = value;
              } else if (label.includes("Investments")) {
                result.data[yearLabel].investments = value;
              }
            }
          });
        }
      });

      // Set latest data (last year) for backward compatibility
      if (result.years.length > 0) {
        const latestYear = result.years[result.years.length - 1];
        const prevYear = result.years.length >= 2 ? result.years[result.years.length - 2] : null;
        result.latest = { ...result.data[latestYear] };
        if (prevYear && result.data[prevYear]?.totalAssets) {
          result.latest.prevTotalAssets = result.data[prevYear].totalAssets;
        }
      }
    }
  }

  return result;
}

function calculateNetWorth(balanceSheetData) {
  const equity = parseNum(balanceSheetData.equityCapital);
  const reserves = parseNum(balanceSheetData.reserves);
  if (equity !== null && reserves !== null) {
    const netWorth = equity + reserves;
    // Format in Cr with commas
    return netWorth.toLocaleString('en-IN') + " Cr";
  }
  return null;
}

function calculateAssetGrowthYoY(balanceSheetData) {
  const current = parseNum(balanceSheetData.totalAssets);
  const prev = parseNum(balanceSheetData.prevTotalAssets);
  if (current !== null && prev !== null && prev !== 0) {
    const growth = ((current - prev) / Math.abs(prev)) * 100;
    return growth.toFixed(1) + "%";
  }
  return null;
}

function calculateCWIPRatio(balanceSheetData) {
  const cwip = parseNum(balanceSheetData.cwip);
  const fixedAssets = parseNum(balanceSheetData.fixedAssets);
  if (cwip !== null && fixedAssets !== null && fixedAssets > 0) {
    const ratio = (cwip / fixedAssets) * 100;
    return ratio.toFixed(1) + "%";
  }
  return null;
}

// Calculate balance sheet derived metrics for a single year's data
function calculateBalanceSheetMetricsForYear(yearData, prevYearData = null) {
  const result = {};

  // Net Worth
  const equity = parseNum(yearData.equityCapital);
  const reserves = parseNum(yearData.reserves);
  if (equity !== null && reserves !== null) {
    result.netWorth = (equity + reserves).toLocaleString('en-IN') + " Cr";
  }

  // Debt/Equity
  const borrowings = parseNum(yearData.borrowings);
  if (borrowings !== null && equity !== null && reserves !== null) {
    const totalEquity = equity + reserves;
    if (totalEquity > 0) {
      result.debtEquity = (borrowings / totalEquity).toFixed(2);
    }
  }

  // Current Ratio
  const otherAssets = parseNum(yearData.otherAssets);
  const otherLiabilities = parseNum(yearData.otherLiabilities);
  if (otherAssets !== null && otherLiabilities !== null && otherLiabilities > 0) {
    result.currentRatio = (otherAssets / otherLiabilities).toFixed(2);
  }

  // Cash/Debt
  const investments = parseNum(yearData.investments);
  if (investments !== null && borrowings !== null && borrowings > 0) {
    result.cashDebt = (investments / borrowings).toFixed(2);
  }

  // CWIP Ratio
  const cwip = parseNum(yearData.cwip);
  const fixedAssets = parseNum(yearData.fixedAssets);
  if (cwip !== null && fixedAssets !== null && fixedAssets > 0) {
    result.cwipRatio = ((cwip / fixedAssets) * 100).toFixed(1) + "%";
  }

  // Asset Growth YoY (needs previous year)
  if (prevYearData) {
    const currentAssets = parseNum(yearData.totalAssets);
    const prevAssets = parseNum(prevYearData.totalAssets);
    if (currentAssets !== null && prevAssets !== null && prevAssets !== 0) {
      result.assetGrowth = (((currentAssets - prevAssets) / Math.abs(prevAssets)) * 100).toFixed(1) + "%";
    }
  }

  return result;
}

// Calculate profitability metrics for a single year's data
function calculateProfitabilityMetricsForYear(yearData) {
  const result = {};

  if (yearData.opm) result.operatingMargin = yearData.opm;
  if (yearData.npm) result.netProfitMargin = yearData.npm;

  // Also calculate from raw data if not available
  const sales = parseNum(yearData.sales);
  const operatingProfit = parseNum(yearData.operatingProfit);
  const netProfit = parseNum(yearData.netProfit);

  if (!result.operatingMargin && sales && operatingProfit) {
    result.operatingMargin = ((operatingProfit / sales) * 100).toFixed(1) + "%";
  }
  if (!result.netProfitMargin && sales && netProfit) {
    result.netProfitMargin = ((netProfit / sales) * 100).toFixed(1) + "%";
  }

  // Interest Coverage
  const interest = parseNum(yearData.interest);
  if (operatingProfit !== null && interest !== null && interest > 0) {
    result.interestCoverage = (operatingProfit / interest).toFixed(1) + "x";
  }

  return result;
}

function extractStructuredMetrics(topRatios, extraData, shareholding, growthData, cashFlowData, quarterlyData, balanceSheetData) {
  // Use .latest for backward compatibility with new data format
  const bsLatest = balanceSheetData.latest || balanceSheetData;
  const cfLatest = cashFlowData.latest || cashFlowData;

  // IMPORTANT: Prioritize topRatios for header metrics (Market Cap, P/E, ROE, ROCE)
  // These are the only reliable current values. Use extraData for other ratios.

  // Header metrics - ONLY from topRatios (these are accurate current values)
  const currentPrice = topRatios["Current Price"] || null;
  const bookValue = topRatios["Book Value"] || null;
  const marketCap = topRatios["Market Cap"] || null;  // NEVER use extraData for this
  const stockPE = topRatios["Stock P/E"] || null;     // NEVER use extraData for this
  const roe = topRatios["ROE"] || null;
  const roce = topRatios["ROCE"] || null;
  const dividendYield = topRatios["Dividend Yield"] || null;

  // Calculate P/B from current price and book value (topRatios only)
  const pb = calculatePB(currentPrice, bookValue);

  // Calculate balance sheet metrics from balance sheet data (specific table extraction)
  const netWorth = calculateNetWorth(bsLatest);
  const assetGrowth = calculateAssetGrowthYoY(bsLatest);
  const cwipRatio = calculateCWIPRatio(bsLatest);

  // Calculate balance sheet ratios from balance sheet data
  const bsMetrics = calculateBalanceSheetMetricsForYear(bsLatest);
  const debtEquity = bsMetrics.debtEquity || null;
  const currentRatio = bsMetrics.currentRatio || null;
  const cashDebt = bsMetrics.cashDebt || null;

  // Interest coverage - calculated from Operating Profit / Interest
  const interestCoverage = calculateInterestCoverage(extraData);

  // EV/EBITDA and P/Sales - calculated from available data
  const evEbitda = calculateEVEbitda(extraData, topRatios);
  const priceSales = calculatePriceSales(extraData, topRatios);

  // Get profit growth for PEG calculation
  const profitGrowth = growthData["Compounded Profit Growth"] || null;
  const peg = calculatePEG(stockPE, profitGrowth);

  // OPM - from extraData (available as "OPM" or "OPM %")
  const opm = extraData["OPM"] || extraData["OPM %"] || null;
  // NPM - calculated from Net Profit / Sales
  const npm = calculateNetProfitMargin(extraData);

  return {
    valuation: {
      pe: stockPE,
      pb: pb,
      peg: peg,
      marketCap: marketCap,
      evEbitda: evEbitda,
      priceSales: priceSales
    },
    profitability: {
      roe: roe,
      roce: roce,
      operatingMargin: opm,
      netProfitMargin: npm
    },
    growth: {
      salesGrowth: growthData["Compounded Sales Growth"] || null,
      profitGrowth: profitGrowth
    },
    balanceSheet: {
      netWorth: netWorth,
      debtEquity: debtEquity,
      currentRatio: currentRatio,
      interestCoverage: interestCoverage,
      cashDebt: cashDebt,
      assetGrowth: assetGrowth,
      cwipRatio: cwipRatio
    },
    shareholding: {
      promoter: shareholding.latest?.promoter || null,
      pledged: shareholding.latest?.pledged || shareholding.pledged || null,
      fii: shareholding.latest?.fii || null,
      dii: shareholding.latest?.dii || null,
      public: shareholding.latest?.public || null,
      dividendYield: dividendYield
    },
    cashFlow: {
      operatingCashFlow: cfLatest.operatingCashFlow || null,
      investingCashFlow: cfLatest.investingCashFlow || null,
      financingCashFlow: cfLatest.financingCashFlow || null,
      netCashFlow: cfLatest.netCashFlow || null
    },
    quarterly: {
      qtrlySales: quarterlyData.latest?.qtrlySales || null,
      salesYoY: quarterlyData.latest?.salesYoY || null,
      qtrlyNetProfit: quarterlyData.latest?.qtrlyNetProfit || null,
      profitYoY: quarterlyData.latest?.profitYoY || null,
      qtrlyEPS: quarterlyData.latest?.qtrlyEPS || null,
      qtrlyOPM: quarterlyData.latest?.qtrlyOPM || null
    }
  };
}

// Build yearly data structure from all extracted data sources
function buildYearlyData(balanceSheetData, cashFlowData, profitLossData, shareholdingData, quarterlyData) {
  const yearlyData = {};

  // Collect all unique periods from all sources (including quarterly)
  const allYears = new Set();
  (balanceSheetData.years || []).forEach(y => allYears.add(y));
  (cashFlowData.years || []).forEach(y => allYears.add(y));
  (profitLossData.years || []).forEach(y => allYears.add(y));
  (shareholdingData.years || []).forEach(y => allYears.add(y));
  (quarterlyData.quarters || []).forEach(y => allYears.add(y));

  // Month order for sorting (fiscal year: Apr-Mar, but we use calendar order for simplicity)
  const monthOrder = { 'Jan': 1, 'Feb': 2, 'Mar': 3, 'Apr': 4, 'May': 5, 'Jun': 6,
                       'Jul': 7, 'Aug': 8, 'Sep': 9, 'Oct': 10, 'Nov': 11, 'Dec': 12 };

  // Sort periods chronologically (handles both "Mar 2024" and "Sep 2024" formats)
  const sortedYears = Array.from(allYears).sort((a, b) => {
    const yearA = parseInt(a.match(/\d{4}/)?.[0] || "0");
    const yearB = parseInt(b.match(/\d{4}/)?.[0] || "0");
    if (yearA !== yearB) return yearA - yearB;

    // Same year - sort by month
    const monthA = a.match(/^([A-Za-z]+)/)?.[1] || "";
    const monthB = b.match(/^([A-Za-z]+)/)?.[1] || "";
    return (monthOrder[monthA] || 0) - (monthOrder[monthB] || 0);
  });

  // Build data for each period
  sortedYears.forEach((year, index) => {
    const bsData = balanceSheetData.data?.[year] || {};
    const cfData = cashFlowData.data?.[year] || {};
    const plData = profitLossData.data?.[year] || {};
    const shData = shareholdingData.data?.[year] || {};
    const qtrData = quarterlyData.data?.[year] || {};

    // Get previous year for YoY calculations
    const prevYear = index > 0 ? sortedYears[index - 1] : null;
    const prevBsData = prevYear ? balanceSheetData.data?.[prevYear] : null;

    // Calculate derived metrics for this year
    const bsMetrics = calculateBalanceSheetMetricsForYear(bsData, prevBsData);
    const profitMetrics = calculateProfitabilityMetricsForYear(plData);

    yearlyData[year] = {
      balanceSheet: {
        netWorth: bsMetrics.netWorth || null,
        debtEquity: bsMetrics.debtEquity || null,
        currentRatio: bsMetrics.currentRatio || null,
        interestCoverage: profitMetrics.interestCoverage || null,
        cashDebt: bsMetrics.cashDebt || null,
        assetGrowth: bsMetrics.assetGrowth || null,
        cwipRatio: bsMetrics.cwipRatio || null
      },
      cashFlow: {
        operatingCashFlow: cfData.operatingCashFlow || null,
        investingCashFlow: cfData.investingCashFlow || null,
        financingCashFlow: cfData.financingCashFlow || null,
        netCashFlow: cfData.netCashFlow || null
      },
      profitability: {
        operatingMargin: profitMetrics.operatingMargin || null,
        netProfitMargin: profitMetrics.netProfitMargin || null
      },
      shareholding: {
        promoter: shData.promoter || null,
        pledged: shData.pledged || null,
        fii: shData.fii || null,
        dii: shData.dii || null,
        public: shData.public || null
      },
      quarterly: {
        qtrlySales: qtrData.qtrlySales || null,
        salesYoY: qtrData.salesYoY || null,
        qtrlyNetProfit: qtrData.qtrlyNetProfit || null,
        profitYoY: qtrData.profitYoY || null,
        qtrlyEPS: qtrData.qtrlyEPS || null,
        qtrlyOPM: qtrData.qtrlyOPM || null
      }
    };
  });

  return { years: sortedYears, data: yearlyData };
}

function extractCompanyData() {
  // Query fresh DOM elements for this extraction
  // No caching - ensures we always get current page data
  const topRatios = extractTopRatios();
  const extraData = extractFromDataTables();
  const shareholding = extractShareholding();
  const growthData = extractGrowthData();
  const cashFlowData = extractCashFlowData();
  const quarterlyData = extractQuarterlyData();
  const balanceSheetData = extractBalanceSheetData();
  const profitLossData = extractProfitLossData();

  // Build yearly historical data (includes quarterly)
  const yearlyResult = buildYearlyData(balanceSheetData, cashFlowData, profitLossData, shareholding, quarterlyData);

  // Get company name fresh from DOM
  const companyName = document.querySelector("h1")?.textContent?.trim() || "Unknown";

  const result = {
    name: companyName,
    url: window.location.pathname,
    extractedAt: new Date().toISOString(),
    topRatios: topRatios,
    // Legacy format for backward compatibility
    metrics: extractStructuredMetrics(topRatios, extraData, shareholding, growthData, cashFlowData, quarterlyData, balanceSheetData),
    // NEW: Historical yearly data
    availableYears: yearlyResult.years,
    yearlyData: yearlyResult.data
  };

  return result;
}

// Expose globally - extraction happens only when called (on button click)
window.extractCompanyData = extractCompanyData;
