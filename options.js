document.addEventListener('DOMContentLoaded', () => {
  const pollingFrequencyInput = document.getElementById('pollingFrequency');
  const claimMinuteToggle = document.getElementById('claimMinute');
  const claimHourlyToggle = document.getElementById('claimHourly');
  const claimDailyToggle = document.getElementById('claimDaily');
  const claimWeeklyToggle = document.getElementById('claimWeekly');
  const claimDailyClaimerToggle = document.getElementById('claimDailyClaimer');
  const claimCalendarRewardsToggle = document.getElementById('claimCalendarRewards');
  const enableNotificationsToggle = document.getElementById('enableNotifications');
  const enableSoundToggle = document.getElementById('enableSound');
  const saveSettingsButton = document.getElementById('saveSettings');
  const exportSettingsButton = document.getElementById('exportSettings');
  const importSettingsButton = document.getElementById('importSettings');
  const importFileInput = document.getElementById('importFile');
  const messageDiv = document.getElementById('message');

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

  function loadSettings(settings) {
    const s = settings || defaultSettings;
    pollingFrequencyInput.value = s.pollingFrequency ?? 10;
    claimMinuteToggle.checked = s.claimMinute !== false;
    claimHourlyToggle.checked = s.claimHourly !== false;
    claimDailyToggle.checked = s.claimDaily !== false;
    claimWeeklyToggle.checked = s.claimWeekly !== false;
    claimDailyClaimerToggle.checked = s.claimDailyClaimer !== false;
    claimCalendarRewardsToggle.checked = s.claimCalendarRewards !== false;
    enableNotificationsToggle.checked = s.enableNotifications !== false;
    enableSoundToggle.checked = s.enableSound === true;
  }

  function showMessage(text, isError = false) {
    messageDiv.textContent = text;
    messageDiv.style.color = isError ? '#e06c75' : '#98c379';
    messageDiv.style.display = 'block';
    setTimeout(() => { messageDiv.textContent = ''; messageDiv.style.display = 'none'; }, isError ? 5000 : 3000);
  }

  chrome.storage.sync.get('settings', ({ settings }) => loadSettings(settings));

  saveSettingsButton.addEventListener('click', () => {
    const settings = {
      pollingFrequency: parseInt(pollingFrequencyInput.value, 10) || 10,
      claimMinute: claimMinuteToggle.checked,
      claimHourly: claimHourlyToggle.checked,
      claimDaily: claimDailyToggle.checked,
      claimWeekly: claimWeeklyToggle.checked,
      claimDailyClaimer: claimDailyClaimerToggle.checked,
      claimCalendarRewards: claimCalendarRewardsToggle.checked,
      enableNotifications: enableNotificationsToggle.checked,
      enableSound: enableSoundToggle.checked
    };
    chrome.storage.sync.set({ settings }, () => {
      showMessage('Settings saved!');
      chrome.runtime.sendMessage({ action: 'updateSettings', settings });
    });
  });

  exportSettingsButton.addEventListener('click', () => {
    chrome.storage.sync.get('settings', (result) => {
      const settings = result.settings || defaultSettings;
      const dataStr = JSON.stringify(settings, null, 2);
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'wrewards-settings.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showMessage('Settings exported!');
    });
  });

  importSettingsButton.addEventListener('click', () => importFileInput.click());

  importFileInput.addEventListener('change', (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const imported = JSON.parse(e.target.result);
        const settings = {
          pollingFrequency: typeof imported.pollingFrequency === 'number' ? imported.pollingFrequency : defaultSettings.pollingFrequency,
          claimMinute: typeof imported.claimMinute === 'boolean' ? imported.claimMinute : defaultSettings.claimMinute,
          claimHourly: typeof imported.claimHourly === 'boolean' ? imported.claimHourly : defaultSettings.claimHourly,
          claimDaily: typeof imported.claimDaily === 'boolean' ? imported.claimDaily : defaultSettings.claimDaily,
          claimWeekly: typeof imported.claimWeekly === 'boolean' ? imported.claimWeekly : defaultSettings.claimWeekly,
          claimDailyClaimer: typeof imported.claimDailyClaimer === 'boolean' ? imported.claimDailyClaimer : defaultSettings.claimDailyClaimer,
          claimCalendarRewards: typeof imported.claimCalendarRewards === 'boolean' ? imported.claimCalendarRewards : defaultSettings.claimCalendarRewards,
          enableNotifications: typeof imported.enableNotifications === 'boolean' ? imported.enableNotifications : defaultSettings.enableNotifications,
          enableSound: typeof imported.enableSound === 'boolean' ? imported.enableSound : defaultSettings.enableSound
        };
        chrome.storage.sync.set({ settings }, () => {
          loadSettings(settings);
          showMessage('Settings imported successfully!');
          chrome.runtime.sendMessage({ action: 'updateSettings', settings });
        });
      } catch {
        showMessage('Error importing settings: Invalid JSON file.', true);
      }
    };
    reader.readAsText(file);
  });
});
