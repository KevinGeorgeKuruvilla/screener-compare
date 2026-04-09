// Getting Started page URL
const GETTING_STARTED_URL = "https://screenersight.pages.dev/getting-started.html";

// ============================================
// OPEN GETTING STARTED PAGE ON INSTALL
// ============================================
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    chrome.tabs.create({ url: GETTING_STARTED_URL });
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // CHECK LICENSE - Always valid (extension is free)
  if (message.type === "CHECK_LICENSE") {
    sendResponse({ valid: true, trial: false });
    return false;
  }

  // SAVE COMPANY
  if (message.type === "SAVE_COMPANY") {
    chrome.storage.local.get(["companies"], result => {
      const companies = result.companies || {};
      const company = message.payload;

      if (companies[company.name]) {
        sendResponse({ status: "exists" });
        return;
      }

      companies[company.name] = company;

      chrome.storage.local.set({ companies }, () => {
        sendResponse({ status: "saved" });
      });
    });

    return true; // 🔑 KEEP PORT OPEN
  }

  // GET COMPANIES
  if (message.type === "GET_COMPANIES") {
    chrome.storage.local.get(["companies"], result => {
      sendResponse(result.companies || {});
    });

    return true; // 🔑 KEEP PORT OPEN
  }

  // REMOVE COMPANY
  if (message.type === "REMOVE_COMPANY") {
    chrome.storage.local.get(["companies"], result => {
      const companies = result.companies || {};
      const companyName = message.payload;

      if (companies[companyName]) {
        delete companies[companyName];
        chrome.storage.local.set({ companies }, () => {
          sendResponse({ status: "removed" });
        });
      } else {
        sendResponse({ status: "not_found" });
      }
    });

    return true; // 🔑 KEEP PORT OPEN
  }

  // UPDATE COMPANY NOTES
  if (message.type === "UPDATE_COMPANY_NOTES") {
    chrome.storage.local.get(["companies"], result => {
      const companies = result.companies || {};
      const { companyName, notes } = message.payload;

      if (companies[companyName]) {
        companies[companyName].notes = notes;
        chrome.storage.local.set({ companies }, () => {
          sendResponse({ status: "updated" });
        });
      } else {
        sendResponse({ status: "not_found" });
      }
    });

    return true; // 🔑 KEEP PORT OPEN
  }
});
