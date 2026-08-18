function normalizeDomain(input) {
  let d = input.trim().toLowerCase();
  d = d.replace(/^https?:\/\//, '');
  d = d.replace(/^www\./, '');
  d = d.split('/')[0];
  return d;
}

async function getBlockedSites() {
  const { blockedSites = [] } = await chrome.storage.sync.get('blockedSites');
  return blockedSites;
}

async function setBlockedSites(sites) {
  await chrome.storage.sync.set({ blockedSites: sites });
}

let currentDomain = null;

async function loadCurrentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const el = document.getElementById('currentDomain');
  const btn = document.getElementById('blockCurrentBtn');
  if (!tab || !tab.url || !/^https?:\/\//.test(tab.url)) {
    el.textContent = 'ไม่รองรับหน้านี้';
    btn.disabled = true;
    return;
  }
  currentDomain = normalizeDomain(new URL(tab.url).hostname);
  el.textContent = currentDomain;

  const sites = await getBlockedSites();
  if (sites.some((s) => s.domain === currentDomain)) {
    btn.textContent = '✓ บล็อกแล้ว';
    btn.disabled = true;
  }
}

async function renderList() {
  const sites = await getBlockedSites();
  const container = document.getElementById('siteList');
  container.innerHTML = '';

  if (sites.length === 0) {
    container.innerHTML = '<p class="empty">ยังไม่มีเว็บที่ถูกบล็อก</p>';
    return;
  }

  const now = Date.now();
  sites.forEach((site) => {
    const locked = site.lockedUntil && site.lockedUntil > now;
    const item = document.createElement('div');
    item.className = 'item';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'name';
    nameSpan.textContent = site.domain;
    if (locked) {
      const badge = document.createElement('span');
      badge.className = 'lock-badge';
      const mins = Math.ceil((site.lockedUntil - now) / 60000);
      badge.textContent = '🔒 ' + mins + ' นาที';
      nameSpan.appendChild(badge);
    }

    const removeBtn = document.createElement('button');
    removeBtn.className = 'remove-btn';
    removeBtn.textContent = '✕';
    removeBtn.disabled = locked;
    removeBtn.title = locked ? 'ล็อกอยู่ ลบไม่ได้จนกว่าจะหมดเวลา' : 'ลบออกจากรายการ';
    removeBtn.addEventListener('click', async () => {
      const updated = (await getBlockedSites()).filter((s) => s.domain !== site.domain);
      await setBlockedSites(updated);
      renderList();
      loadCurrentTab();
    });

    item.appendChild(nameSpan);
    item.appendChild(removeBtn);
    container.appendChild(item);
  });
}

document.getElementById('blockCurrentBtn').addEventListener('click', async () => {
  if (!currentDomain) return;
  const sites = await getBlockedSites();
  if (!sites.some((s) => s.domain === currentDomain)) {
    sites.push({ domain: currentDomain, enabled: true, lockedUntil: null });
    await setBlockedSites(sites);
    renderList();
    loadCurrentTab();
  }
});

document.getElementById('openOptions').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

loadCurrentTab();
renderList();
