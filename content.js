// --- Script Initialization Guard ---
// This ensures the script's core logic runs only once, even if injected multiple times.
if (typeof window.wrewardsAutoClaimerLoaded === 'undefined') {
  window.wrewardsAutoClaimerLoaded = true;

  const DEBUG = false; // Set to true to enable console logs for debugging
  const log = (...args) => DEBUG && console.log('Wrewards Auto-Claimer:', ...args);

  // --- Constants ---
  const CASE_TYPES = ['Minute', 'Hourly', 'Daily', 'Weekly'];
  const INITIAL_BUTTON_SELECTOR = 'button.CoinBoxCountDownButton__CountButton-sc-1ens4wh-0';
  const FINAL_BUTTON_SELECTOR = 'button[style="width: 100%;"]';
  const CLOSE_BUTTON_SELECTOR = 'button.CoinBoxModal__MobileCloseButton-sc-1x7zmzq-0.gQLSdM';
  const G_POINTS_SELECTOR = '.ThePointsBalance__AnimatedBalance-sc-1ylfdsw-0';
  const PRIZE_MODAL_SELECTOR = '.CoinBoxPrizeModal__Wrapper-sc-q1kb6f-1';
  const PRIZE_AMOUNT_SELECTOR = '.CurrencyNumbers__CurrencyWrapper-sc-4p0dbp-0 .value';
  const DAILY_CLAIMER_BUTTON_SELECTOR = 'button.DailyClaimerBanner__CountButton-sc-18qduow-0';
  const DAILY_CLAIMER_AVAILABLE_IN_SELECTOR = '.DailyClaimerBanner__AvailabaleIn-sc-18qduow-1';
  const DAILY_CLAIMER_REWARD_SELECTOR = '.DailyClaimerBanner__DailyBannerReward-sc-18qduow-6';
  const CALENDAR_CARD_WRAPPER_SELECTOR = '[class*="TreasuryClaimerCarousel__CardWrapper"]';
  const CALENDAR_PROGRESS_MARK_SELECTOR = '[class*="TreasuryClaimerCarousel__ProgressMark"]';
  const CALENDAR_CLAIM_BUTTON_SELECTOR = 'button[class*="Button__WrewardsButton"]';
  const CALENDAR_REWARD_SELECTOR = '.reward, [class*="CurrencyNumbers__CurrencyWrapper"]';
  const DEBOUNCE_DELAY = 1000; // 1 second debounce for mutation observer

  // --- State Variables ---
  let isProcessingClaim = false;
  let debounceTimeout = null;
  let shouldRefreshPage = false;
  let dailyClaimerStatus = 'Loading...';
  let calendarRewardsStatus = 'Loading...';

  // --- Main Logic ---

  /**
   * Finds the main container for a specific case type (Minute, Hourly, etc.).
   */
  function findCaseContainer(type) {
    const typeHeadingText = type.charAt(0).toUpperCase() + type.slice(1);
    const headings = document.querySelectorAll('h5.title');
    for (const heading of headings) {
      if (heading.textContent.trim() === typeHeadingText) {
        // The container is several levels up from the heading
        return heading.closest('.CoinBoxContainer__CardBox-sc-1g9jiqs-0');
      }
    }
    log(`Could not find container for ${type.toUpperCase()}.`);
    return null;
  }
  
  /**
   * Reads the current G-Points balance from the UI.
   */
  function getGPointsBalance() {
    const balanceEl = document.querySelector(G_POINTS_SELECTOR);
    if (!balanceEl) return 0;
    return parseFloat(balanceEl.textContent.replace(/,/g, '')) || 0;
  }

  /**
   * Waits for the G-Points balance to update after a claim.
   */
  async function waitForBalanceUpdate(initialBalance, timeout = 3000) {
    const startTime = Date.now();
    while (Date.now() - startTime < timeout) {
      const currentBalance = getGPointsBalance();
      if (currentBalance > initialBalance) {
        log(`Balance updated from ${initialBalance} to ${currentBalance}.`);
        return currentBalance;
      }
      await new Promise(resolve => setTimeout(resolve, 250)); // Poll every 250ms
    }
    throw new Error('Balance did not update in time.');
  }

  /**
   * Determines the current status of a single case.
   */
  function getCaseStatus(caseContainer) {
    if (!caseContainer) return { text: 'Not Found', status: 'NotFound' };

    const button = caseContainer.querySelector(INITIAL_BUTTON_SELECTOR);
    if (!button) return { text: 'No Button', status: 'NoButton' };

    if (button.disabled) {
      return { text: button.textContent.replace('Available in:', 'On Cooldown:').trim(), status: 'On Cooldown' };
    }

    if (button.textContent.includes('Open Case')) {
      const finalButton = button.nextElementSibling;
      if (finalButton && finalButton.matches(FINAL_BUTTON_SELECTOR)) {
        return { text: 'Final Available', status: 'Final Available' };
      }
      return { text: 'Initial Available', status: 'Initial Available' };
    }

    return { text: 'Unknown', status: 'Unknown' };
  }

  /**
   * Clicks a button with a slight delay.
   */
  async function clickButton(button) {
    if (!button) return;
    await new Promise(resolve => setTimeout(resolve, 300));
    button.click();
  }
  
  /**
   * Sets up network request interception to detect cooldown errors.
   */
  function setupNetworkInterceptor() {
    // Intercept fetch requests
    const originalFetch = window.fetch;
    window.fetch = async function(...args) {
      try {
        const response = await originalFetch.apply(this, args);
        
        // Clone the response to read the body
        const clonedResponse = response.clone();
        
        // Check if this is a response we care about
        if (response.status === 400) {
          try {
            const data = await clonedResponse.json();
            if (data.code === 'COIN_BOX_ON_COOLDOWN') {
              log('Detected COIN_BOX_ON_COOLDOWN error, page needs refresh');
              shouldRefreshPage = true;
              
              // Show notification to user
              showRefreshNotification();
              
              // Schedule page refresh after a short delay
              setTimeout(() => {
                if (shouldRefreshPage) {
                  log('Refreshing page due to cooldown error');
                  window.location.reload();
                }
              }, 3000); // Wait 3 seconds before refreshing to give user time to see notification
            }
          } catch (parseError) {
            // Response body couldn't be parsed as JSON, ignore
          }
        }
        
        // Check for 429 "Resource is busy" error
        if (response.status === 429) {
          try {
            const data = await clonedResponse.json();
            if (data.message && data.message.includes('Resource is busy by another process')) {
              log('Detected 429 Resource is busy error, page needs refresh');
              shouldRefreshPage = true;
              
              // Show notification to user
              showResourceBusyNotification();
              
              // Schedule page refresh after a short delay
              setTimeout(() => {
                if (shouldRefreshPage) {
                  log('Refreshing page due to resource busy error');
                  window.location.reload();
                }
              }, 2000); // Wait 2 seconds before refreshing for resource busy errors
            }
          } catch (parseError) {
            // Response body couldn't be parsed as JSON, ignore
          }
        }
        
        return response;
      } catch (error) {
        return originalFetch.apply(this, args);
      }
    };
    
    // Intercept XMLHttpRequest
    const originalXHROpen = XMLHttpRequest.prototype.open;
    const originalXHRSend = XMLHttpRequest.prototype.send;
    
    XMLHttpRequest.prototype.open = function(method, url, ...args) {
      this._wrewardsMethod = method;
      this._wrewardsUrl = url;
      return originalXHROpen.apply(this, [method, url, ...args]);
    };
    
    XMLHttpRequest.prototype.send = function(...args) {
      const xhr = this;
      const originalOnReadyStateChange = xhr.onreadystatechange;
      
      xhr.onreadystatechange = function() {
        if (xhr.readyState === 4 && xhr.status === 400) {
          try {
            const responseText = xhr.responseText;
            const data = JSON.parse(responseText);
            
            if (data.code === 'COIN_BOX_ON_COOLDOWN') {
              log('Detected COIN_BOX_ON_COOLDOWN error via XHR, page needs refresh');
              shouldRefreshPage = true;
              
              // Show notification to user
              showRefreshNotification();
              
              // Schedule page refresh after a short delay
              setTimeout(() => {
                if (shouldRefreshPage) {
                  log('Refreshing page due to cooldown error');
                  window.location.reload();
                }
              }, 3000); // Wait 3 seconds before refreshing to give user time to see notification
            }
          } catch (parseError) {
            // Response body couldn't be parsed as JSON, ignore
          }
        }
        
        // Check for 429 "Resource is busy" error via XHR
        if (xhr.readyState === 4 && xhr.status === 429) {
          try {
            const responseText = xhr.responseText;
            const data = JSON.parse(responseText);
            
            if (data.message && data.message.includes('Resource is busy by another process')) {
              log('Detected 429 Resource is busy error via XHR, page needs refresh');
              shouldRefreshPage = true;
              
              // Show notification to user
              showResourceBusyNotification();
              
              // Schedule page refresh after a short delay
              setTimeout(() => {
                if (shouldRefreshPage) {
                  log('Refreshing page due to resource busy error');
                  window.location.reload();
                }
              }, 2000); // Wait 2 seconds before refreshing for resource busy errors
            }
          } catch (parseError) {
            // Response body couldn't be parsed as JSON, ignore
          }
        }
        
        if (originalOnReadyStateChange) {
          originalOnReadyStateChange.apply(xhr, arguments);
        }
      };
      
      return originalXHRSend.apply(this, args);
    };
    
    log('Network interceptor set up to detect cooldown errors');
  }
  
  /**
   * Shows a notification that the page will refresh due to cooldown error.
   */
  function showRefreshNotification() {
    // Remove any existing refresh notification
    const existingNotification = document.getElementById('wrewards-refresh-notification');
    if (existingNotification) {
      existingNotification.remove();
    }
    
    // Create notification element
    const notification = document.createElement('div');
    notification.id = 'wrewards-refresh-notification';
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      left: 50%;
      transform: translateX(-50%);
      background: linear-gradient(135deg, #ff5555, #ff79c6);
      color: #fff;
      padding: 15px 20px;
      border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
      z-index: 10000;
      font-family: 'Segoe UI', system-ui, sans-serif;
      font-weight: 600;
      font-size: 14px;
      animation: slideIn 0.5s ease-out;
      border: 2px solid rgba(255, 255, 255, 0.2);
      text-align: center;
    `;
    
    // Add animation styles
    const style = document.createElement('style');
    style.textContent = `
      @keyframes slideIn {
        from {
          transform: translateX(-50%) translateY(-100%);
          opacity: 0;
        }
        to {
          transform: translateX(-50%) translateY(0);
          opacity: 1;
        }
      }
    `;
    document.head.appendChild(style);
    
    // Set notification content
    notification.innerHTML = `
      <div style="display: flex; align-items: center; gap: 10px; justify-content: center;">
        <span style="font-size: 18px;">&#128274;</span>
        <div>
          <div style="font-size: 12px; opacity: 0.9;">Coin Box on Cooldown</div>
          <div style="font-size: 14px;">Page will refresh in 3 seconds...</div>
        </div>
      </div>
      <button id="cancelRefresh" style="
        margin-top: 10px;
        padding: 5px 15px;
        background: rgba(255, 255, 255, 0.2);
        border: 1px solid rgba(255, 255, 255, 0.3);
        border-radius: 6px;
        color: #fff;
        font-size: 12px;
        cursor: pointer;
        transition: all 0.2s ease;
      ">Cancel Refresh</button>
    `;
    
    // Add to page
    document.body.appendChild(notification);
    
    // Add cancel button functionality
    const cancelButton = notification.querySelector('#cancelRefresh');
    cancelButton.addEventListener('click', () => {
      shouldRefreshPage = false;
      notification.remove();
      log('Page refresh cancelled by user');
    });
    
    // Auto-remove after 3 seconds
    setTimeout(() => {
      if (notification.parentNode && shouldRefreshPage) {
        notification.remove();
      }
    }, 3000);
  }
  
  /**
   * Shows a notification that the page will refresh due to resource busy error.
   */
  function showResourceBusyNotification() {
    // Remove any existing resource busy notification
    const existingNotification = document.getElementById('wrewards-resource-busy-notification');
    if (existingNotification) {
      existingNotification.remove();
    }
    
    // Create notification element
    const notification = document.createElement('div');
    notification.id = 'wrewards-resource-busy-notification';
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      left: 50%;
      transform: translateX(-50%);
      background: linear-gradient(135deg, #ffa500, #ff8c00);
      color: #fff;
      padding: 15px 20px;
      border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
      z-index: 10000;
      font-family: 'Segoe UI', system-ui, sans-serif;
      font-weight: 600;
      font-size: 14px;
      animation: slideIn 0.5s ease-out;
      border: 2px solid rgba(255, 255, 255, 0.2);
      text-align: center;
    `;
    
    // Add animation styles (reuse existing ones)
    const existingStyle = document.querySelector('#wrewards-notification-styles');
    if (!existingStyle) {
      const style = document.createElement('style');
      style.id = 'wrewards-notification-styles';
      style.textContent = `
        @keyframes slideIn {
          from {
            transform: translateX(-50%) translateY(-100%);
            opacity: 0;
          }
          to {
            transform: translateX(-50%) translateY(0);
            opacity: 1;
          }
        }
      `;
      document.head.appendChild(style);
    }
    
    // Set notification content
    notification.innerHTML = `
      <div style="display: flex; align-items: center; gap: 10px; justify-content: center;">
        <span style="font-size: 18px;">&#9888;&#65039;</span>
        <div>
          <div style="font-size: 12px; opacity: 0.9;">Resource is Busy</div>
          <div style="font-size: 14px;">Page will refresh in 2 seconds...</div>
        </div>
      </div>
      <button id="cancelResourceBusyRefresh" style="
        margin-top: 10px;
        padding: 5px 15px;
        background: rgba(255, 255, 255, 0.2);
        border: 1px solid rgba(255, 255, 255, 0.3);
        border-radius: 6px;
        color: #fff;
        font-size: 12px;
        cursor: pointer;
        transition: all 0.2s ease;
      ">Cancel Refresh</button>
    `;
    
    // Add to page
    document.body.appendChild(notification);
    
    // Add cancel button functionality
    const cancelButton = notification.querySelector('#cancelResourceBusyRefresh');
    cancelButton.addEventListener('click', () => {
      shouldRefreshPage = false;
      notification.remove();
      log('Resource busy page refresh cancelled by user');
    });
    
    // Auto-remove after 2 seconds
    setTimeout(() => {
      if (notification.parentNode && shouldRefreshPage) {
        notification.remove();
      }
    }, 2000);
  }

  /**
   * Finds and clicks the close button on the claim modal.
   */
  async function closeClaimModal() {
    log('Starting popup closing process...');
    
    // Wait for the result popup to fully appear (1 second to be sure button is available)
    log('Waiting 1 second for result popup to fully appear...');
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Try to close popups with retry mechanism
    let attempts = 0;
    const maxAttempts = 3;
    
    while (attempts < maxAttempts) {
      attempts++;
      log(`Attempt ${attempts} to close popups...`);
      
      // Try multiple selectors to find close buttons
      let closeButtons = document.querySelectorAll('button.CoinBoxModal__MobileCloseButton-sc-1x7zmzq-0.gQLSdM');
      log(`Primary selector found ${closeButtons.length} close button(s)`);
      
      // Fallback: if no buttons found with specific class, try more generic selectors
      if (closeButtons.length === 0) {
        closeButtons = document.querySelectorAll('button[class*="CloseButton"]');
        log(`Fallback selector 1 found ${closeButtons.length} close button(s)`);
      }
      
      // Fallback: try to find any button that might be a close button
      if (closeButtons.length === 0) {
        closeButtons = document.querySelectorAll('button[aria-label*="close"], button[aria-label*="Close"], button[title*="close"], button[title*="Close"]');
        log(`Fallback selector 2 found ${closeButtons.length} close button(s)`);
      }
      
      if (closeButtons.length === 0) {
        log('No close buttons found. Popups may have already closed.');
        break;
      }
      
      log(`Found ${closeButtons.length} close button(s). Closing popups...`);
      
      // Close the first popup (result popup)
      log('Closing result popup.');
      clickButton(closeButtons[0]);
      
      // Wait for the popup to close and check for remaining ones
      log('Waiting 800ms for first popup to close...');
      await new Promise(resolve => setTimeout(resolve, 800));
      
      // Check if there are more close buttons (case window popup)
      let remainingCloseButtons = document.querySelectorAll('button.CoinBoxModal__MobileCloseButton-sc-1x7zmzq-0.gQLSdM');
      if (remainingCloseButtons.length === 0) {
        remainingCloseButtons = document.querySelectorAll('button[class*="CloseButton"]');
      }
      if (remainingCloseButtons.length === 0) {
        remainingCloseButtons = document.querySelectorAll('button[aria-label*="close"], button[aria-label*="Close"], button[title*="close"], button[title*="Close"]');
      }
      
      if (remainingCloseButtons.length > 0) {
        log('Closing case window popup.');
        clickButton(remainingCloseButtons[0]);
        
        // Wait a bit more for the second popup to close
        log('Waiting 500ms for second popup to close...');
        await new Promise(resolve => setTimeout(resolve, 500));
      } else {
        log('All popups closed successfully.');
        break;
      }
      
      // If we still have close buttons after this attempt, wait a bit more and try again
      if (attempts < maxAttempts) {
        log('Waiting 300ms before next attempt...');
        await new Promise(resolve => setTimeout(resolve, 300));
      }
    }
    
    if (attempts >= maxAttempts) {
      log('Maximum attempts reached. Some popups may still be open.');
    } else {
      log('Popup closing process completed successfully.');
    }
  }

  /**
   * Extracts the G-Points amount from the prize modal.
   */
  async function getPrizeAmount() {
    const prizeModal = document.querySelector(PRIZE_MODAL_SELECTOR);
    if (!prizeModal) {
      log('Prize modal not found.');
      return 0;
    }
    const amountEl = prizeModal.querySelector(PRIZE_AMOUNT_SELECTOR);
    if (!amountEl) {
      log('Prize amount element not found in prize modal.');
      return 0;
    }
    const amountText = amountEl.textContent.trim();
    const amount = parseFloat(amountText.replace(/,/g, '')) || 0;
    log(`Prize amount extracted: ${amount}`);
    return amount;
  }

  /**
   * Shows a visual notification overlay with the amount won.
   */
  function showPrizeNotification(amount, caseType) {
    // Remove any existing notification
    const existingNotification = document.getElementById('wrewards-prize-notification');
    if (existingNotification) {
      existingNotification.remove();
    }

    // Create notification element
    const notification = document.createElement('div');
    notification.id = 'wrewards-prize-notification';
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: linear-gradient(135deg, #50fa7b, #8be9fd);
      color: #282a36;
      padding: 15px 20px;
      border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
      z-index: 10000;
      font-family: 'Segoe UI', system-ui, sans-serif;
      font-weight: 600;
      font-size: 16px;
      animation: slideIn 0.5s ease-out;
      border: 2px solid rgba(255, 255, 255, 0.2);
    `;

    // Add animation styles
    const style = document.createElement('style');
    style.textContent = `
      @keyframes slideIn {
        from {
          transform: translateX(100%);
          opacity: 0;
        }
        to {
          transform: translateX(0);
          opacity: 1;
        }
      }
      @keyframes slideOut {
        from {
          transform: translateX(0);
          opacity: 1;
        }
        to {
          transform: translateX(100%);
          opacity: 0;
        }
      }
    `;
    document.head.appendChild(style);

    // Set notification content
    notification.innerHTML = `
      <div style="display: flex; align-items: center; gap: 10px;">
        <span style="font-size: 20px;">&#127881;</span>
        <div>
          <div style="font-size: 14px; opacity: 0.8;">${caseType} Case Won!</div>
          <div style="font-size: 18px; font-weight: 700;">+${amount.toLocaleString()} G-Points</div>
        </div>
      </div>
    `;

    // Add to page
    document.body.appendChild(notification);

    // Auto-remove after 4 seconds
    setTimeout(() => {
      if (notification.parentNode) {
        notification.style.animation = 'slideOut 0.5s ease-in';
        setTimeout(() => {
          if (notification.parentNode) {
            notification.remove();
          }
        }, 500);
      }
    }, 4000);
  }

  /**
   * Checks the Daily Claimer banner status.
   */
  function getDailyClaimerStatus() {
    const button = document.querySelector(DAILY_CLAIMER_BUTTON_SELECTOR);
    if (!button) return { text: 'Not Found', status: 'NotFound' };
    
    if (button.disabled) {
      const availableInEl = button.querySelector(DAILY_CLAIMER_AVAILABLE_IN_SELECTOR);
      if (availableInEl) {
        const timeText = availableInEl.textContent.replace('Available in:', '').trim();
        return { text: `On Cooldown: ${timeText}`, status: 'On Cooldown' };
      }
      return { text: 'On Cooldown', status: 'On Cooldown' };
    }
    
    const claimText = button.textContent.trim();
    if (claimText === 'Claim') {
      return { text: 'Available', status: 'Available' };
    }
    
    return { text: 'Unknown', status: 'Unknown' };
  }

  /**
   * Claims the Daily Claimer if available.
   */
  async function claimDailyClaimer() {
    const button = document.querySelector(DAILY_CLAIMER_BUTTON_SELECTOR);
    if (!button || button.disabled) {
      log('Daily Claimer button not available');
      return false;
    }
    
    log('Claiming Daily Claimer...');
    const balanceBefore = getGPointsBalance();
    
    // Click the claim button
    await clickButton(button);
    
    // Wait for balance update
    try {
      await waitForBalanceUpdate(balanceBefore, 3000);
      const balanceAfter = getGPointsBalance();
      const amountWon = balanceAfter - balanceBefore;
      
      log(`Daily Claimer claimed! Amount won: ${amountWon} G-Points`);
      
      // Show visual notification
      if (amountWon > 0) {
        showPrizeNotification(amountWon, 'Daily Claimer');
      }
      
      // Send claim to history
      if (chrome.runtime?.id) {
        chrome.runtime.sendMessage({
          action: 'addClaimToHistory',
          claim: { 
            type: 'DailyClaimer', 
            timestamp: Date.now(), 
            amount: amountWon, 
            id: `DailyClaimer-${Date.now()}` 
          }
        });
      }
      
      return true;
    } catch (error) {
      log(`Failed to claim Daily Claimer: ${error.message}`);
      return false;
    }
  }

  /**
   * Finds the 7-day calendar card that is available to claim.
   * Day 1-6 use type="available"; Day 7 (secret reward) uses type="secret" but still has a Claim button.
   */
  function getAvailableCalendarCard() {
    const wrappers = document.querySelectorAll(CALENDAR_CARD_WRAPPER_SELECTOR);
    for (const wrapper of wrappers) {
      const progressMark = wrapper.querySelector(CALENDAR_PROGRESS_MARK_SELECTOR);
      if (!progressMark) continue;
      const type = progressMark.getAttribute('type');

      if (type === 'available') {
        return { wrapper, progressMark };
      }

      // Day 7 is built differently: type="secret" when it's claimable (reward stays hidden until claimed)
      if (type === 'secret') {
        const claimButton = wrapper.querySelector(CALENDAR_CLAIM_BUTTON_SELECTOR);
        if (claimButton && !claimButton.disabled && claimButton.textContent.trim().includes('Claim')) {
          return { wrapper, progressMark };
        }
      }
    }
    return null;
  }

  /**
   * Gets the 7-day calendar rewards status (which day is next, or all claimed).
   */
  function getCalendarRewardsStatus() {
    const wrappers = document.querySelectorAll(CALENDAR_CARD_WRAPPER_SELECTOR);
    if (!wrappers.length) return { text: 'Not Found', status: 'NotFound' };

    const available = getAvailableCalendarCard();
    if (available) {
      const dayLabel = available.progressMark.textContent.trim();
      return { text: `${dayLabel} Available`, status: 'Available', dayLabel };
    }

    const claimedCount = Array.from(wrappers).filter(w => {
      const mark = w.querySelector(CALENDAR_PROGRESS_MARK_SELECTOR);
      return mark && mark.getAttribute('type') === 'claimed';
    }).length;

    if (claimedCount === 7) {
      return { text: 'All 7 days claimed', status: 'AllClaimed' };
    }

    const nextLocked = Array.from(wrappers).find(w => {
      const mark = w.querySelector(CALENDAR_PROGRESS_MARK_SELECTOR);
      return mark && mark.getAttribute('type') === 'locked';
    });
    if (nextLocked) {
      const mark = nextLocked.querySelector(CALENDAR_PROGRESS_MARK_SELECTOR);
      const dayLabel = mark ? mark.textContent.trim() : 'Next';
      return { text: `Next: ${dayLabel}`, status: 'Locked', dayLabel };
    }

    return { text: 'Check calendar', status: 'Unknown' };
  }

  /**
   * Claims the available 7-day calendar reward.
   */
  async function claimCalendarReward() {
    const available = getAvailableCalendarCard();
    if (!available) {
      log('No calendar day available to claim');
      return false;
    }

    const { wrapper, progressMark } = available;
    const dayLabel = progressMark.textContent.trim();
    const claimButton = wrapper.querySelector(CALENDAR_CLAIM_BUTTON_SELECTOR);
    if (!claimButton || !claimButton.textContent.trim().includes('Claim')) {
      log('Calendar Claim button not found');
      return false;
    }

    const rewardEl = wrapper.querySelector(CALENDAR_REWARD_SELECTOR);
    const expectedAmount = rewardEl ? parseFloat(rewardEl.textContent.replace(/,/g, '')) || 0 : 0;

    log(`Claiming 7-Day Calendar: ${dayLabel}...`);
    const balanceBefore = getGPointsBalance();

    await clickButton(claimButton);

    try {
      await waitForBalanceUpdate(balanceBefore, 3000);
      const balanceAfter = getGPointsBalance();
      const amountWon = balanceAfter - balanceBefore;

      log(`Calendar ${dayLabel} claimed! Amount won: ${amountWon} G-Points`);

      if (amountWon > 0) {
        showPrizeNotification(amountWon, `7-Day ${dayLabel}`);
      }

      if (chrome.runtime?.id) {
        chrome.runtime.sendMessage({
          action: 'addClaimToHistory',
          claim: {
            type: 'CalendarDay',
            timestamp: Date.now(),
            amount: amountWon,
            id: `Calendar-${Date.now()}`,
            dayLabel
          }
        });
      }

      return true;
    } catch (error) {
      log(`Failed to claim calendar reward: ${error.message}`);
      return false;
    }
  }

  /**
   * Checks all cases, claims if available, and collects statuses.
   */
  async function checkAndClaimCases(autoClaimActive) {
    if (isProcessingClaim) {
      log('Claim processing is already in progress. Skipping check.');
      return;
    }
    
    isProcessingClaim = true;
    log('Starting case check...');

    let newStatuses = {};
    const settings = (await chrome.storage.sync.get('settings')).settings || {};
    
    for (const type of CASE_TYPES) {
      const caseContainer = findCaseContainer(type);
      const { text: statusText, status } = getCaseStatus(caseContainer);
      newStatuses[type] = statusText;

      const shouldClaim = autoClaimActive && settings[`claim${type}`] !== false;

      if (shouldClaim && (status === 'Initial Available' || status === 'Final Available')) {
        log(`${type} case is available. Attempting to claim...`);
        
        const balanceBefore = getGPointsBalance();
        
        const initialButton = caseContainer.querySelector(INITIAL_BUTTON_SELECTOR);
        await clickButton(initialButton);

        // Wait for the final "Open Case" button to appear anywhere on the page
        await new Promise(resolve => setTimeout(resolve, 800));
        const finalButton = document.querySelector(FINAL_BUTTON_SELECTOR);

        if (finalButton) {
          await clickButton(finalButton);
          log(`${type} - Final "Open Case" button clicked.`);
          
          const claimId = `${type}-${Date.now()}`; // Create a unique ID for this specific claim event
          let amountWon = 0;
          
          // Wait for prize modal to appear and extract amount
          try {
            // Wait for prize modal to appear
            await new Promise((resolve, reject) => {
              const checkModal = () => {
                const modal = document.querySelector(PRIZE_MODAL_SELECTOR);
                if (modal) {
                  resolve();
                } else {
                  setTimeout(checkModal, 100);
                }
              };
              checkModal();
              // Timeout after 5 seconds
              setTimeout(() => reject(new Error('Prize modal did not appear')), 5000);
            });
            
            // Extract amount from prize modal
            amountWon = await getPrizeAmount();
            log(`${type} case claimed! Amount won: ${amountWon} G-Points`);
            
            // Show visual notification
            if (amountWon > 0) {
              showPrizeNotification(amountWon, type);
            }
            
          } catch (error) {
            log(`Error getting prize amount: ${error.message}`);
            // Fallback to balance comparison method
            try {
              const balanceAfter = await waitForBalanceUpdate(balanceBefore, 3000);
              amountWon = balanceAfter - balanceBefore;
              log(`Fallback: Amount calculated from balance change: ${amountWon}`);
            } catch (balanceError) {
              log(`Balance comparison also failed: ${balanceError.message}`);
            }
          }

          await closeClaimModal();
          
          // Reset refresh flag since claim was successful
          shouldRefreshPage = false;
          
          newStatuses[type] = 'Claimed!';
          
          // Send claim history to background script
          if (chrome.runtime?.id) {
            chrome.runtime.sendMessage({
              action: 'addClaimToHistory',
              claim: { type: type, timestamp: Date.now(), amount: amountWon, id: claimId }
            });
          }
        } else {
          log(`${type} - Final button did not appear as expected.`);
        }
      }
    }
    
    // Check and claim Daily Claimer if enabled
    const dailyClaimerStatusData = getDailyClaimerStatus();
    dailyClaimerStatus = dailyClaimerStatusData.text;
    newStatuses['DailyClaimer'] = dailyClaimerStatus;
    
    if (autoClaimActive && settings.claimDailyClaimer !== false && dailyClaimerStatusData.status === 'Available') {
      log('Daily Claimer is available. Attempting to claim...');
      const claimed = await claimDailyClaimer();
      if (claimed) {
        dailyClaimerStatus = 'Claimed!';
        newStatuses['DailyClaimer'] = 'Claimed!';
      }
    }

    // Check and claim 7-day calendar reward if enabled
    const calendarStatusData = getCalendarRewardsStatus();
    calendarRewardsStatus = calendarStatusData.text;
    newStatuses['CalendarRewards'] = calendarRewardsStatus;

    if (autoClaimActive && settings.claimCalendarRewards !== false && calendarStatusData.status === 'Available') {
      log('7-Day calendar reward available. Attempting to claim...');
      const claimed = await claimCalendarReward();
      if (claimed) {
        calendarRewardsStatus = 'Claimed!';
        newStatuses['CalendarRewards'] = 'Claimed!';
      }
    }
    
    updateAndSendStatuses(newStatuses);
    isProcessingClaim = false;
  }

  /**
   * Sends the collected statuses to the background script.
   */
  function updateAndSendStatuses(newStatuses) {
    try {
      if (chrome.runtime?.id) { // Check if context is still valid
        log('Sending updated statuses to background:', newStatuses);
        chrome.runtime.sendMessage({ action: 'updateCaseStatus', statuses: newStatuses });
      } else {
        log('Extension context invalidated. Halting message sending.');
      }
    } catch (error) {
      log('Could not send message to background script (context likely invalidated):', error.message);
      // Disconnect the observer to prevent further errors
      if (observer) observer.disconnect();
    }
  }
  
  // --- Event Listeners ---

  /**
   * Listens for requests from the background script.
   */
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'checkForCases') {
      log('Received request from background to check for cases.');
      checkAndClaimCases(request.autoClaimActive);
      sendResponse({ status: 'checking' });
    }
    return true;
  });

  /**
   * Observes the DOM for changes to trigger case checks.
   */
  const observer = new MutationObserver((mutations) => {
    clearTimeout(debounceTimeout);
    debounceTimeout = setTimeout(async () => {
      try {
        if (!chrome.runtime?.id) {
          log('Context invalidated. Disconnecting observer.');
          observer.disconnect();
          return;
        }
        const { autoClaimEnabled } = await chrome.storage.sync.get('autoClaimEnabled');
        checkAndClaimCases(autoClaimEnabled !== false);
      } catch (error) {
        log('Error during mutation observation (context likely invalidated):', error.message);
        observer.disconnect();
      }
    }, DEBOUNCE_DELAY);
  });

  // Start observing
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    setupNetworkInterceptor(); // Set up network interception for cooldown detection
    log('Content script loaded and observer started.');
  } else {
    // If body is not ready, wait for it
    window.addEventListener('DOMContentLoaded', () => {
      observer.observe(document.body, { childList: true, subtree: true, attributes: true });
      setupNetworkInterceptor(); // Set up network interception for cooldown detection
      log('Content script loaded and observer started after DOMContentLoaded.');
    });
  }
  
  // Reset refresh flag when page is refreshed manually
  window.addEventListener('beforeunload', () => {
    shouldRefreshPage = false;
  });

} // --- End of script initialization guard ---