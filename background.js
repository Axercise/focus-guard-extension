// background.js
// จัดการ dynamic rules ของ declarativeNetRequest ตามรายชื่อเว็บที่ถูกบล็อก

const RULE_ID_START = 1000;

async function getBlockedSites() {
  const { blockedSites = [] } = await chrome.storage.sync.get('blockedSites');
  return blockedSites;
}

function normalizeDomain(input) {
  let d = input.trim().toLowerCase();
  d = d.replace(/^https?:\/\//, '');
  d = d.replace(/^www\./, '');
  d = d.split('/')[0];
  return d;
}

async function rebuildRules() {
  const sites = await getBlockedSites();

  // ลบ dynamic rules เก่าทั้งหมดก่อน
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.map((r) => r.id);

  const now = Date.now();
  const addRules = sites
    .filter((s) => s.enabled !== false) // เว็บที่ถูกปิดใช้งานชั่วคราวจะไม่ถูกบล็อก
    .map((s, idx) => ({
      id: RULE_ID_START + idx,
      priority: 1,
      action: {
        type: 'redirect',
        redirect: { extensionPath: '/blocked.html?site=' + encodeURIComponent(s.domain) }
      },
      condition: {
        urlFilter: '||' + s.domain,
        resourceTypes: ['main_frame']
      }
    }));

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds,
    addRules
  });
}

// เรียกใหม่ทุกครั้งที่ extension ถูกติดตั้ง / เบราว์เซอร์เปิดใหม่
chrome.runtime.onInstalled.addListener(rebuildRules);
chrome.runtime.onStartup.addListener(rebuildRules);

// เรียกใหม่ทุกครั้งที่รายการเว็บที่บล็อกเปลี่ยนแปลง (เพิ่ม/ลบ/ล็อก)
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes.blockedSites) {
    rebuildRules();
  }
});

// ใช้ alarms ตรวจสอบว่าโหมดเข้ม (lock) หมดเวลาหรือยัง เพื่อไม่ต้องเปิดหน้าปลดล็อกเอง
chrome.alarms.create('checkLocks', { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'checkLocks') {
    const sites = await getBlockedSites();
    const now = Date.now();
    let changed = false;
    const updated = sites.map((s) => {
      if (s.lockedUntil && s.lockedUntil <= now) {
        changed = true;
        return { ...s, lockedUntil: null };
      }
      return s;
    });
    if (changed) {
      await chrome.storage.sync.set({ blockedSites: updated });
    }
  }
});
