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

const LOCK_OPTIONS = [
  { label: 'ไม่ล็อก', minutes: 0 },
  { label: 'ล็อก 30 นาที', minutes: 30 },
  { label: 'ล็อก 1 ชั่วโมง', minutes: 60 },
  { label: 'ล็อก 4 ชั่วโมง', minutes: 240 },
  { label: 'ล็อก 24 ชั่วโมง', minutes: 1440 }
];

async function render() {
  const sites = await getBlockedSites();
  const tbody = document.getElementById('siteTableBody');
  const emptyMsg = document.getElementById('emptyMsg');
  tbody.innerHTML = '';

  if (sites.length === 0) {
    emptyMsg.style.display = 'block';
    return;
  }
  emptyMsg.style.display = 'none';

  const now = Date.now();

  sites.forEach((site) => {
    const locked = site.lockedUntil && site.lockedUntil > now;
    const tr = document.createElement('tr');

    // Domain
    const tdName = document.createElement('td');
    tdName.textContent = site.domain;
    tr.appendChild(tdName);

    // Status
    const tdStatus = document.createElement('td');
    if (locked) {
      const mins = Math.ceil((site.lockedUntil - now) / 60000);
      const badge = document.createElement('span');
      badge.className = 'lock-badge';
      badge.textContent = '🔒 เหลือ ' + mins + ' นาที';
      tdStatus.appendChild(badge);
    } else {
      tdStatus.textContent = 'บล็อกอยู่';
    }
    tr.appendChild(tdStatus);

    // Lock select
    const tdLock = document.createElement('td');
    const select = document.createElement('select');
    select.disabled = locked;
    LOCK_OPTIONS.forEach((opt) => {
      const o = document.createElement('option');
      o.value = opt.minutes;
      o.textContent = opt.label;
      select.appendChild(o);
    });
    select.addEventListener('change', async () => {
      const minutes = parseInt(select.value, 10);
      if (minutes > 0) {
        const updated = (await getBlockedSites()).map((s) =>
          s.domain === site.domain
            ? { ...s, lockedUntil: Date.now() + minutes * 60000 }
            : s
        );
        await setBlockedSites(updated);
        render();
      }
    });
    tdLock.appendChild(select);
    tr.appendChild(tdLock);

    // Remove button
    const tdAction = document.createElement('td');
    const removeBtn = document.createElement('button');
    removeBtn.className = 'action-btn remove-btn';
    removeBtn.textContent = 'ลบ';
    removeBtn.disabled = locked;
    removeBtn.title = locked ? 'ล็อกอยู่ ลบไม่ได้จนกว่าจะหมดเวลา' : '';
    removeBtn.addEventListener('click', async () => {
      const updated = (await getBlockedSites()).filter((s) => s.domain !== site.domain);
      await setBlockedSites(updated);
      render();
    });
    tdAction.appendChild(removeBtn);
    tr.appendChild(tdAction);

    tbody.appendChild(tr);
  });
}

document.getElementById('addBtn').addEventListener('click', addDomain);
document.getElementById('domainInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') addDomain();
});

async function addDomain() {
  const input = document.getElementById('domainInput');
  const raw = input.value;
  if (!raw.trim()) return;
  const domain = normalizeDomain(raw);
  if (!domain) return;

  const sites = await getBlockedSites();
  if (!sites.some((s) => s.domain === domain)) {
    sites.push({ domain, enabled: true, lockedUntil: null });
    await setBlockedSites(sites);
    render();
  }
  input.value = '';
  input.focus();
}

// รีเฟรชทุก 30 วินาที เพื่ออัปเดตเวลานับถอยหลังของโหมดเข้ม
setInterval(render, 30000);

render();
