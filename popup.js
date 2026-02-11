document.addEventListener('DOMContentLoaded', () => {
    const enableAutoClaimToggle = document.getElementById('enableAutoClaim');
    const statusText = document.getElementById('statusText');
    const mainToggleCard = document.querySelector('.main-toggle-card');
    const statusIndicator = document.querySelector('.status-indicator');
    const minuteStatus = document.getElementById('minuteStatus');
    const hourlyStatus = document.getElementById('hourlyStatus');
    const dailyStatus = document.getElementById('dailyStatus');
    const weeklyStatus = document.getElementById('weeklyStatus');
    const dailyClaimerStatus = document.getElementById('dailyClaimerStatus');
    const calendarRewardsStatus = document.getElementById('calendarRewardsStatus');
    const historyList = document.getElementById('historyList');
    const toggleSettingsButton = document.getElementById('toggleSettingsButton');
    const settingsSection = document.getElementById('settingsSection');
    
    // Settings elements
    const pollingFrequency = document.getElementById('pollingFrequency');
    const claimMinute = document.getElementById('claimMinute');
    const claimHourly = document.getElementById('claimHourly');
    const claimDaily = document.getElementById('claimDaily');
    const claimWeekly = document.getElementById('claimWeekly');
    const claimDailyClaimer = document.getElementById('claimDailyClaimer');
    const claimCalendarRewards = document.getElementById('claimCalendarRewards');
    const enableNotifications = document.getElementById('enableNotifications');
    const enableSound = document.getElementById('enableSound');
    const saveSettings = document.getElementById('saveSettings');
    const exportSettings = document.getElementById('exportSettings');
    const importSettings = document.getElementById('importSettings');
    const importFile = document.getElementById('importFile');
    const clearHistoryButton = document.getElementById('clearHistoryButton'); // New button
    const message = document.getElementById('message');
    
    // Pagination elements
    const pagination = document.getElementById('pagination');
    const prevPageBtn = document.getElementById('prevPage');
    const nextPageBtn = document.getElementById('nextPage');
    const pageInfo = document.getElementById('pageInfo');
    
    // Pagination state
    let currentPage = 1;
    const itemsPerPage = 5;
    
    const headerLogo = document.querySelector('.header-logo');

    // --- Initial Load ---
    async function initialLoad() {
      // Load settings from sync storage
      const syncData = await chrome.storage.sync.get(['autoClaimEnabled', 'settings']);
      const isEnabled = syncData.autoClaimEnabled !== false;
      enableAutoClaimToggle.checked = isEnabled;
      updateStatusText(isEnabled);
      
      if (syncData.settings) {
        loadSettings(syncData.settings);
      } else {
        const defaultSettings = {
          pollingFrequency: 10,
          claimMinute: true,
          claimHourly: true,
          claimDaily: true,
          claimWeekly: true,
          claimDailyClaimer: true,
          claimCalendarRewards: true,
          enableNotifications: true,
          enableSound: false
        };
        loadSettings(defaultSettings);
        chrome.storage.sync.set({ settings: defaultSettings });
      }

      if (isEnabled) {
        mainToggleCard.classList.add('active');
        statusIndicator.classList.add('active');
      }

      // Load statuses and history from local storage
      const localData = await chrome.storage.local.get(['caseStatuses', 'claimHistory']);
      updateCaseStatuses(localData.caseStatuses || {});
      displayClaimHistory(localData.claimHistory || []);

      // Request a fresh status update from the background script
      chrome.runtime.sendMessage({ action: 'requestFreshStatus' });
      
      // Handle logo loading
      if (headerLogo) {
        handleLogoLoading();
      }
    }
    
    // Handle logo loading and fallback
    function handleLogoLoading() {
      headerLogo.addEventListener('load', () => { headerLogo.style.display = 'block'; });
      headerLogo.addEventListener('error', () => { headerLogo.style.display = 'none'; });
      headerLogo.style.display = 'block';
    }

    initialLoad();

    // Handle toggle change
    if (enableAutoClaimToggle) {
      enableAutoClaimToggle.addEventListener('change', () => {
        const isEnabled = enableAutoClaimToggle.checked;
        chrome.storage.sync.set({ autoClaimEnabled: isEnabled });
        updateStatusText(isEnabled);
        // Send message to background script to update state
        chrome.runtime.sendMessage({ action: 'toggleAutoClaim', enabled: isEnabled });

        // Toggle active class on card for styling
        if (isEnabled) {
          mainToggleCard.classList.add('active');
          statusIndicator.classList.add('active');
        } else {
          mainToggleCard.classList.remove('active');
          statusIndicator.classList.remove('active');
        }
      });
    }

    // Handle settings toggle
    if (toggleSettingsButton && settingsSection) {
      toggleSettingsButton.addEventListener('click', () => {
        toggleSettingsButton.classList.toggle('flipped');
        const isFlipped = toggleSettingsButton.classList.contains('flipped');

        if (isFlipped) {
          settingsSection.style.display = 'block';
        } else {
          settingsSection.style.display = 'none';
        }
      });
    }

    // Handle save settings
    if (saveSettings) {
      saveSettings.addEventListener('click', () => {
        const settings = {
          pollingFrequency: parseInt(pollingFrequency.value),
          claimMinute: claimMinute.checked,
          claimHourly: claimHourly.checked,
          claimDaily: claimDaily.checked,
          claimWeekly: claimWeekly.checked,
          claimDailyClaimer: claimDailyClaimer.checked,
          claimCalendarRewards: claimCalendarRewards.checked,
          enableNotifications: enableNotifications.checked,
          enableSound: enableSound.checked
        };
        
        chrome.storage.sync.set({ settings: settings }, () => {
          showMessage('Settings saved successfully!', 'success');
          // Send settings to background script
          chrome.runtime.sendMessage({ action: 'updateSettings', settings: settings });
        });
      });
    }

    // Handle export settings
    if (exportSettings) {
      exportSettings.addEventListener('click', () => {
        chrome.storage.sync.get('settings', (result) => {
          const settings = result.settings || {};
          const dataStr = JSON.stringify(settings, null, 2);
          const dataBlob = new Blob([dataStr], { type: 'application/json' });
          
          const url = URL.createObjectURL(dataBlob);
          const link = document.createElement('a');
          link.href = url;
          link.download = 'wrewards-settings.json';
          link.click();
          URL.revokeObjectURL(url);
          
          showMessage('Settings exported successfully!', 'success');
        });
      });
    }

    // Handle import settings
    if (importSettings && importFile) {
      importSettings.addEventListener('click', () => {
        importFile.click();
      });

      importFile.addEventListener('change', (event) => {
        const file = event.target.files[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = (e) => {
            try {
              const settings = JSON.parse(e.target.result);
              loadSettings(settings);
              chrome.storage.sync.set({ settings: settings }, () => {
                showMessage('Settings imported successfully!', 'success');
                // Send settings to background script
                chrome.runtime.sendMessage({ action: 'updateSettings', settings: settings });
              });
            } catch (error) {
              showMessage('Error importing settings: Invalid file format', 'error');
            }
          };
          reader.readAsText(file);
        }
        // Reset file input
        event.target.value = '';
      });
    }

    if (clearHistoryButton) {
      clearHistoryButton.addEventListener('click', () => {
        const choice = confirm('Choose an action:\n\nClick OK to clear only claim history\nClick Cancel to reset all data (settings, history, etc.)');
        if (choice) {
          if (confirm('Are you sure you want to clear the claim history? This cannot be undone.')) {
            chrome.runtime.sendMessage({ action: 'clearHistory' });
          }
        } else {
          if (confirm('Are you sure you want to reset all data? This will clear all settings, history, and reset to default values. This cannot be undone.')) {
            chrome.runtime.sendMessage({ action: 'resetData' });
          }
        }
      });
    }
    
    // Handle pagination
    if (prevPageBtn && nextPageBtn) {
      prevPageBtn.addEventListener('click', () => {
        if (currentPage > 1) {
          currentPage--;
          displayClaimHistoryPage();
        }
      });
      
      nextPageBtn.addEventListener('click', () => {
        const totalPages = Math.ceil((window.currentHistoryData || []).length / itemsPerPage);
        if (currentPage < totalPages) {
          currentPage++;
          displayClaimHistoryPage();
        }
      });
    }

    function updateStatusText(isEnabled) {
      statusText.textContent = isEnabled ? 'Enabled' : 'Disabled';
    }
  
    function updateCaseStatuses(statuses) {
      updateStatusDisplay(document.getElementById('minuteStatus'), statuses.Minute);
      updateStatusDisplay(document.getElementById('hourlyStatus'), statuses.Hourly);
      updateStatusDisplay(document.getElementById('dailyStatus'), statuses.Daily);
      updateStatusDisplay(document.getElementById('weeklyStatus'), statuses.Weekly);
      updateStatusDisplay(document.getElementById('dailyClaimerStatus'), statuses.DailyClaimer);
      updateStatusDisplay(document.getElementById('calendarRewardsStatus'), statuses.CalendarRewards);
    }

    function updateStatusDisplay(element, statusText) {
      if (!statusText || statusText === 'Loading...') {
        element.textContent = 'Loading...';
        element.className = 'case-info status-loading';
        return;
      }

      let displayText = '';
      let statusClass = '';

      if (statusText.includes('Available')) {
        displayText = 'Available';
        statusClass = 'status-available';
        if (statusText.includes('disabled')) {
          displayText = 'Claiming Disabled';
          statusClass = 'status-disabled';
        }
      } else if (statusText.includes('On Cooldown')) {
        const timerMatch = statusText.match(/On Cooldown: (.*?)(?:\s\(Est|$)/);
        displayText = timerMatch ? timerMatch[1].trim() : 'On Cooldown';
        statusClass = 'status-cooldown';
      } else if (statusText.includes('Claimed')) {
        displayText = 'Claimed!';
        statusClass = 'status-claimed';
      } else {
        displayText = statusText; // Fallback for any other status
        statusClass = 'status-loading';
      }

      element.textContent = displayText;
      element.className = `case-info ${statusClass}`;
    }
  
    function displayClaimHistory(history) {
      // Store the full history data globally for pagination
      window.currentHistoryData = history || [];
      
      // Reset to first page when displaying new history
      currentPage = 1;
      
      // Display the first page
      displayClaimHistoryPage();
    }
    
    function displayClaimHistoryPage() {
      const history = window.currentHistoryData || [];
      historyList.innerHTML = ''; // Clear existing history
      
      if (!history || history.length === 0) {
        historyList.innerHTML = '<li class="no-claims">No claims yet.</li>';
        pagination.style.display = 'none';
        return;
      }
      
      const totalPages = Math.ceil(history.length / itemsPerPage);
      const startIndex = (currentPage - 1) * itemsPerPage;
      const endIndex = startIndex + itemsPerPage;
      const currentPageItems = history.slice(startIndex, endIndex);
      
      // Display current page items
      currentPageItems.forEach(claim => {
        const listItem = document.createElement('li');
        listItem.classList.add('history-item', `history-item--${claim.type.toLowerCase()}`);

        const claimDate = new Date(claim.timestamp);
        const formattedDate = claimDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        const formattedTime = claimDate.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

        const amountWon = claim.amount > 0 
          ? `<span class="history-item__amount">+${claim.amount.toLocaleString()} G-Points</span>`
          : '';

        const typeLabel = claim.type === 'CalendarDay'
          ? (claim.dayLabel ? `${claim.dayLabel} Claimed` : '7-Day Calendar Claimed')
          : claim.type === 'DailyClaimer'
            ? 'Daily Claimer Claimed'
            : `${claim.type} Case Claimed`;

        listItem.innerHTML = `
          <div class="history-item__icon"></div>
          <div class="history-item__content">
            <span class="history-item__type">${typeLabel}</span>
            <span class="history-item__timestamp">${formattedDate} at ${formattedTime}</span>
          </div>
          ${amountWon}
        `;
        historyList.appendChild(listItem);
        
        // Add image error handling for the icon
        const iconElement = listItem.querySelector('.history-item__icon');
        if (iconElement) {
          // Create a test image to check if the background image loads
          const testImg = new Image();
          testImg.onload = () => {
            // Image loaded successfully, remove any error classes
            iconElement.classList.remove('image-error');
          };
          testImg.onerror = () => {
            // Image failed to load, add error class for fallback styling
            iconElement.classList.add('image-error');
            // Force remove any background image that might be causing encoding issues
            iconElement.style.backgroundImage = 'none';
          };
          
          // Get the background image URL from CSS
          const computedStyle = window.getComputedStyle(iconElement);
          const bgImage = computedStyle.backgroundImage;
          if (bgImage && bgImage !== 'none') {
            const urlMatch = bgImage.match(/url\(['"]?([^'"]+)['"]?\)/);
            if (urlMatch) {
              testImg.src = urlMatch[1];
            }
          }
          
          // Add a timeout to force fallback if image takes too long
          setTimeout(() => {
            if (!iconElement.classList.contains('image-error') && !testImg.complete) {
              iconElement.classList.add('image-error');
              iconElement.style.backgroundImage = 'none';
            }
          }, 3000); // 3 second timeout
        }
      });
      
      // Update pagination controls
      updatePaginationControls(totalPages);
    }
    
    function updatePaginationControls(totalPages) {
      if (totalPages <= 1) {
        pagination.style.display = 'none';
        return;
      }
      
      pagination.style.display = 'flex';
      
      // Update page info
      pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;
      
      // Update button states
      prevPageBtn.disabled = currentPage <= 1;
      nextPageBtn.disabled = currentPage >= totalPages;
    }

    function loadSettings(settings) {
      pollingFrequency.value = settings.pollingFrequency || 10;
      claimMinute.checked = settings.claimMinute !== false;
      claimHourly.checked = settings.claimHourly !== false;
      claimDaily.checked = settings.claimDaily !== false;
      claimWeekly.checked = settings.claimWeekly !== false;
      claimDailyClaimer.checked = settings.claimDailyClaimer !== false;
      claimCalendarRewards.checked = settings.claimCalendarRewards !== false;
      enableNotifications.checked = settings.enableNotifications !== false;
      enableSound.checked = settings.enableSound || false;
    }

    function showMessage(text, type) {
      const messageElement = document.getElementById('message');
      if (!messageElement) return;
      messageElement.textContent = text;
      messageElement.className = type;
      messageElement.style.display = 'block';
      
      setTimeout(() => {
        if (messageElement.parentNode) {
          messageElement.style.display = 'none';
        }
      }, 3000);
    }
  
    // Listen for messages from background script or content script to update UI
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (request.action === 'updateCaseStatus') {
        updateCaseStatuses(request.statuses);
      } else if (request.action === 'addClaimToHistory') {
        // A new claim was made, get the FULL updated history from storage
        chrome.storage.local.get('claimHistory', (result) => {
          displayClaimHistory(result.claimHistory || []);
        });
      } else if (request.action === 'historyCleared') {
        // Background confirms history is cleared, now we update the UI.
        displayClaimHistory([]);
        showMessage('Claim history has been cleared.', 'success');
      } else if (request.action === 'dataReset') {
        // Background confirms all data is reset, reload the popup
        showMessage('All data has been reset. Reloading...', 'success');
        setTimeout(() => {
          initialLoad();
        }, 1000);
      }
    });

    const statusCard = document.getElementById('status-card');
    if (statusCard) {
      statusCard.addEventListener('mousemove', (e) => {
      const rect = statusCard.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      statusCard.style.setProperty('--x', `${x}px`);
      statusCard.style.setProperty('--y', `${y}px`);
    });
    }
});