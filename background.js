const DEBUG = false; // Set to true to enable console logs for debugging
const log = (...args) => DEBUG && console.log('Wrewards Auto-Claimer:', ...args);

// --- Constants ---
const WREWARDS_URL = 'https://wrewards.com/treasury/';
const ALARM_NAME = 'wrewards-check-alarm';

// --- State ---
let pollingInterval; // Will be loaded from settings

// --- Initialization ---
async function initialize() {
  const { settings } = await chrome.storage.sync.get('settings');
  pollingInterval = (settings?.pollingFrequency || 10) * 1000;
  
  // Ensure default settings are stored if they don't exist
  if (!settings) {
    const defaultSettings = {
      pollingFrequency: 10,
      claimMinute: true,
      claimHourly: true,
      claimDaily: true,
      claimWeekly: true,
      claimDailyClaimer: true,
      claimCalendarRewards: true,
      enableNotifications: true,
    };
    await chrome.storage.sync.set({ settings: defaultSettings });
  }

  // Set default auto-claim state if not set
  const { autoClaimEnabled } = await chrome.storage.sync.get('autoClaimEnabled');
  if (autoClaimEnabled === undefined) {
    await chrome.storage.sync.set({ autoClaimEnabled: true });
  }

  // Set the alarm period. Note: minimum is 1 minute for Manifest V3.
  // We will trigger checks more frequently from the alarm handler if needed.
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: 1 });
  log(`Alarm created with a 1-minute period.`);
  
  // Perform an initial check on startup
  checkWrewardsTab();
}

// --- Core Logic ---

/**
 * The single, reliable function to check the Wrewards tab, triggered by the alarm.
 */
async function checkWrewardsTab() {
  log('Alarm fired. Checking for Wrewards tab...');
  const tabs = await chrome.tabs.query({ url: `${WREWARDS_URL}*` });

  if (tabs.length === 0) {
    log('No active Wrewards tab found.');
    return;
  }

  const tab = tabs[0];
  log(`Found Wrewards tab with ID: ${tab.id}.`);

  try {
    const { autoClaimEnabled } = await chrome.storage.sync.get('autoClaimEnabled');

    // Ensure the content script is injected and ready
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js']
    });

    // Send the message to trigger the check
    chrome.tabs.sendMessage(tab.id, {
      action: 'checkForCases',
      autoClaimActive: autoClaimEnabled !== false
    }, (response) => {
      if (chrome.runtime.lastError) {
        log('Error sending message to content script:', chrome.runtime.lastError.message);
      } else {
        log('Message sent to content script. Response:', response);
      }
    });

  } catch (e) {
    log(`Error during tab check: ${e.message}`);
  }
}

/**
 * Creates a browser notification.
 */
function showNotification(title, message) {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icon.jpg'),
    title,
    message
  });
}

// --- Event Listeners ---

chrome.runtime.onInstalled.addListener(initialize);
chrome.runtime.onStartup.addListener(initialize);

// The alarm is now the primary trigger for checks
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    checkWrewardsTab();
  }
});

// Listener for messages from content script or popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  log('Message received in background:', request);
  
  switch (request.action) {
    case 'updateCaseStatus':
      chrome.storage.local.set({ caseStatuses: request.statuses });
      chrome.runtime.sendMessage({ action: 'updateCaseStatus', statuses: request.statuses });
      break;
      
    case 'addClaimToHistory':
      chrome.storage.local.get('claimHistory', async ({ claimHistory = [] }) => {
        claimHistory.unshift(request.claim);
        if (claimHistory.length > 50) claimHistory.pop();
        await chrome.storage.local.set({ claimHistory });
        
        chrome.runtime.sendMessage({ action: 'addClaimToHistory', claim: request.claim });
        
        const { settings } = await chrome.storage.sync.get('settings');
        if (settings?.enableNotifications) {
          const amountText = request.claim.amount > 0 ? ` You won ${request.claim.amount.toLocaleString()} G-Points!` : '';
          showNotification('Case Claimed!', `${request.claim.type} case has been claimed.${amountText}`);
        }
      });
      break;

    case 'clearHistory':
      chrome.storage.local.remove('claimHistory').then(() => {
        chrome.runtime.sendMessage({ action: 'historyCleared' });
        log('Claim history cleared');
      });
      break;

    case 'resetData':
      chrome.storage.local.clear()
        .then(() => chrome.storage.sync.clear())
        .then(() => {
          chrome.runtime.sendMessage({ action: 'dataReset' });
          log('All data reset');
          return initialize();
        });
      break;

    case 'updateSettings':
      log('Settings updated:', request.settings);
      pollingInterval = (request.settings.pollingFrequency || 10) * 1000;
      // The alarm period is fixed at 1 minute, but this setting is still respected
      // because the content script's debounce uses it.
      break;

    case 'requestFreshStatus':
      log('Popup opened, requesting immediate status check.');
      checkWrewardsTab();
      break;
  }
  
  return true; // Keep the message channel open for async responses
});