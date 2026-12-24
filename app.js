function formatNutrientVal(val) {
  const num = Number(val) || 0;
  const rounded = Math.round(num * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

﻿// 飲食營養菜單設計系統 - 前端核心邏輯

// 全域狀態
let isDiabeticMode = false;
let isDiseaseMode = false;
let lastRatioLimitSignature = "";
let lastRatioLimitSource = "";
let ratioLimitDialogReturnFocus = null;
let lastExchangeRatioLimitSignature = "";
let currentDeviceMode = "auto";
let exchangesData = [];
let activeMealKeys = ["b", "l", "d"];
const mealKeyOrder = ["b", "ms", "l", "as", "d", "ns"];
const mealCountMap = {
  1: ["b"],
  2: ["b", "d"],
  3: ["b", "l", "d"],
  4: ["b", "ms", "l", "d"],
  5: ["b", "ms", "l", "as", "d"],
  6: ["b", "ms", "l", "as", "d", "ns"]
};
let currentMenuDay = 1;
let totalMenuDays = 1;
// 以50大卡為基準：<50捨去，>=50進位至百位
function roundTo50Kcal(val) {
  const num = Math.round(Number(val) || 0);
  const remainder = num % 100;
  const base = Math.floor(num / 100) * 100;
  return remainder >= 50 ? base + 100 : base;
}

// 確保菜單食材依標準餐次順序 (早餐 -> 早點 -> 午餐 -> 午點 -> 晚餐 -> 晚點) 穩定分組排列，避免不同餐次穿插在一起
function sortMenuRecipesByMealOrder() {
  const standardMealOrder = ["早餐", "早點", "午餐", "午點", "晚餐", "晚點"];
  const getMealOrder = (meal) => {
    const idx = standardMealOrder.indexOf(meal);
    return idx !== -1 ? idx : 99;
  };

  menuRecipes.sort((a, b) => {
    const dayA = a.day || 1;
    const dayB = b.day || 1;
    if (dayA !== dayB) return dayA - dayB;
    return getMealOrder(a.meal) - getMealOrder(b.meal);
  });
}

let menuRecipes = [
  { day: 1, meal: "早餐", dish: "香蕉堅果燕麥粥", food: "香蕉", category: "水果類", ex: 1, rawWeight: 70, color: "黃色" },
  { day: 1, meal: "早餐", dish: "", food: "牛奶", category: "乳品類", ex: 1, rawWeight: 240, color: "白色" },
  { day: 1, meal: "早餐", dish: "", food: "燕麥", category: "全穀雜糧", ex: 2, rawWeight: 40, color: "白色" },
  { day: 1, meal: "午餐", dish: "胡蘿蔔炒雞胸肉", food: "胡蘿蔔", category: "蔬菜類", ex: 1, rawWeight: 100, color: "橙色" },
  { day: 1, meal: "午餐", dish: "", food: "雞胸肉", category: "豆魚蛋肉", ex: 2, rawWeight: 60, color: "白色" },
  { day: 1, meal: "午餐", dish: "蒜炒菠菜", food: "菠菜", category: "蔬菜類", ex: 1, rawWeight: 100, color: "綠色" },
  { day: 1, meal: "晚餐", dish: "番茄豆腐湯", food: "番茄", category: "蔬菜類", ex: 1, rawWeight: 100, color: "紅色" },
  { day: 1, meal: "晚餐", dish: "", food: "豆腐", category: "豆魚蛋肉", ex: 1, rawWeight: 110, color: "白色", sampleName: "傳統豆腐" },
  { day: 1, meal: "晚餐", dish: "清炒高麗菜", food: "高麗菜", category: "蔬菜類", ex: 1, rawWeight: 100, color: "粉綠/嫩綠" },
  { day: 1, meal: "晚餐", dish: "紫米飯", food: "紫米", category: "全穀雜糧", ex: 3, rawWeight: 60, color: "紫色/黑色" }
];

document.addEventListener("DOMContentLoaded", () => {
  if (typeof initAuthSession === "function") initAuthSession();
  initDeviceMode();
  initTabs();
  initAssessment();
  initEstimationToggle();
  initExchanges();
  initExchangeTableTouchScroll();
  initMenu();
  initFormulas();
  initFoodExchangeQuery();
  initFoodComposition();
});

function initExchangeTableTouchScroll() {
  const container = document.querySelector(".exchange-table-fixed");
  if (!container) return;
  const scrollbar = document.getElementById("exchangeTableScrollbar");
  const table = document.getElementById("exchangeTable");

  const syncScrollbar = () => {
    if (!scrollbar) return;
    const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
    scrollbar.max = String(maxScroll);
    scrollbar.value = String(Math.min(container.scrollLeft, maxScroll));
    scrollbar.disabled = maxScroll === 0;
    scrollbar.style.setProperty(
      "--scrollbar-thumb-width",
      `${Math.max(44, scrollbar.clientWidth * container.clientWidth / Math.max(container.scrollWidth, 1))}px`
    );
  };

  container.addEventListener("scroll", syncScrollbar, { passive: true });
  scrollbar?.addEventListener("input", () => {
    container.scrollLeft = Number(scrollbar.value);
  });
  window.addEventListener("resize", syncScrollbar);
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(syncScrollbar).observe(container);
    if (table) new ResizeObserver(syncScrollbar).observe(table);
  }
  requestAnimationFrame(syncScrollbar);
  setTimeout(syncScrollbar, 0);

  let scrollbarDragging = false;
  const setScrollFromPointer = clientX => {
    if (!scrollbar || scrollbar.disabled) return;
    const rect = scrollbar.getBoundingClientRect();
    const maxScroll = Number(scrollbar.max) || 0;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    scrollbar.value = String(Math.round(maxScroll * ratio));
    container.scrollLeft = Number(scrollbar.value);
  };
  scrollbar?.addEventListener("pointerdown", event => {
    if (scrollbar.disabled) return;
    scrollbarDragging = true;
    scrollbar.setPointerCapture?.(event.pointerId);
    setScrollFromPointer(event.clientX);
    event.preventDefault();
  });
  scrollbar?.addEventListener("pointermove", event => {
    if (!scrollbarDragging) return;
    setScrollFromPointer(event.clientX);
    event.preventDefault();
  });
  const stopScrollbarDrag = event => {
    if (scrollbarDragging) scrollbar.releasePointerCapture?.(event.pointerId);
    scrollbarDragging = false;
  };
  scrollbar?.addEventListener("pointerup", stopScrollbarDrag);
  scrollbar?.addEventListener("pointercancel", stopScrollbarDrag);
  syncScrollbar();

  let startX = 0;
  let startY = 0;
  let startScrollLeft = 0;
  let isHorizontalDrag = false;

  container.addEventListener("touchstart", event => {
    if (!document.body.classList.contains("mobile-mode") || event.touches.length !== 1) return;
    const touch = event.touches[0];
    startX = touch.clientX;
    startY = touch.clientY;
    startScrollLeft = container.scrollLeft;
    isHorizontalDrag = false;
  }, { passive: true });

  container.addEventListener("touchmove", event => {
    if (!document.body.classList.contains("mobile-mode") || event.touches.length !== 1) return;
    const touch = event.touches[0];
    const deltaX = touch.clientX - startX;
    const deltaY = touch.clientY - startY;

    if (!isHorizontalDrag && Math.abs(deltaX) > 8 && Math.abs(deltaX) > Math.abs(deltaY)) {
      isHorizontalDrag = true;
    }
    if (isHorizontalDrag) {
      event.preventDefault();
      container.scrollLeft = startScrollLeft - deltaX;
    }
  }, { passive: false });

  container.addEventListener("touchend", () => {
    isHorizontalDrag = false;
  }, { passive: true });

  let pointerStartX = 0;
  let pointerStartY = 0;
  let pointerStartScrollLeft = 0;
  let pointerDragging = false;

  container.addEventListener("pointerdown", event => {
    if (!document.body.classList.contains("mobile-mode") || event.pointerType === "mouse") return;
    pointerStartX = event.clientX;
    pointerStartY = event.clientY;
    pointerStartScrollLeft = container.scrollLeft;
    pointerDragging = false;
  });

  container.addEventListener("pointermove", event => {
    if (!document.body.classList.contains("mobile-mode") || event.pointerType === "mouse") return;
    const deltaX = event.clientX - pointerStartX;
    const deltaY = event.clientY - pointerStartY;
    if (!pointerDragging && Math.abs(deltaX) > 8 && Math.abs(deltaX) > Math.abs(deltaY)) {
      pointerDragging = true;
      container.setPointerCapture?.(event.pointerId);
    }
    if (pointerDragging) {
      event.preventDefault();
      container.scrollLeft = pointerStartScrollLeft - deltaX;
    }
  });

  const stopPointerDrag = event => {
    if (pointerDragging) container.releasePointerCapture?.(event.pointerId);
    pointerDragging = false;
  };
  container.addEventListener("pointerup", stopPointerDrag);
  container.addEventListener("pointercancel", stopPointerDrag);
}

function initEstimationToggle() {
  const card = document.getElementById("estimationCard");
  const toggle = document.getElementById("btnToggleEstimation");
  const content = document.getElementById("estimationContent");
  if (!card || !toggle || !content) return;

  const optionalInputs = ["inCreatinine", "inKneeHeight", "inUlnaLength", "inCalfCirc", "inArmCirc"];

  const setEnabled = enabled => {
    card.classList.toggle("estimation-inactive", !enabled);
    content.hidden = !enabled;
    content.setAttribute("aria-hidden", enabled ? "false" : "true");
    toggle.checked = enabled;
    toggle.setAttribute("aria-label", enabled ? "取消勾選以停用身高與腎功能推估" : "勾選以啟用身高與腎功能推估");
    optionalInputs.forEach(id => {
      const input = document.getElementById(id);
      if (input) input.disabled = !enabled;
    });
    if (enabled) calcAssessment();
  };

  toggle.addEventListener("change", () => setEnabled(toggle.checked));
  setEnabled(false);
}

// ==========================================
// 0. 手機版 / 電腦版自動辨識與切換
// ==========================================
function initDeviceMode() {
  const isMobileDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 768;
  setDeviceMode(isMobileDevice ? "mobile" : "desktop", false);

  window.addEventListener("resize", () => {
    if (currentDeviceMode === "auto") {
      const isMobile = window.innerWidth < 768;
      applyDeviceModeClass(isMobile);
    }
  });
}

function setDeviceMode(mode, userExplicit = true) {
  if (userExplicit) currentDeviceMode = mode;
  const isMobile = mode === "mobile";

  applyDeviceModeClass(isMobile);

  const btnDesktop = document.getElementById("btnModeDesktop");
  const btnMobile = document.getElementById("btnModeMobile");
  if (btnDesktop && btnMobile) {
    btnDesktop.classList.toggle("active", !isMobile);
    btnMobile.classList.toggle("active", isMobile);
  }
}

function applyDeviceModeClass(isMobile) {
  if (isMobile) {
    document.body.classList.add("mobile-mode");
  } else {
    document.body.classList.remove("mobile-mode");
  }
  document.querySelectorAll(".row-chart-no").forEach(el => {
    el.style.display = isMobile ? "none" : "";
  });
  if (typeof updateSubtotalColspans === "function") {
    updateSubtotalColspans();
  }
}

// ==========================================
// 1. 頁籤切換 (同步頂部頁籤與電腦版左側導航)
// ==========================================
function switchTab(target) {
  // 同步頂部頁籤
  document.querySelectorAll(".nav-tab").forEach(t => {
    t.classList.toggle("active", t.dataset.tab === target);
  });
  // 同步左側面板頁籤
  document.querySelectorAll(".sidebar-nav-item").forEach(item => {
    item.classList.toggle("active", item.dataset.tab === target);
  });
  // 切換內容容器
  document.querySelectorAll(".tab-content").forEach(content => {
    content.classList.toggle("active", content.id === target);
  });
  if (target === "tab-composition") {
    updateAllCompositionNutrientSummary();
  }
  if (target === "tab-exchange") {
    lastExchangeRatioLimitSignature = "";
    calcExchangeTotals();
  }
}

function initTabs() {
  const tabs = document.querySelectorAll(".nav-tab");
  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      switchTab(tab.dataset.tab);
    });
  });

  const sidebarItems = document.querySelectorAll(".sidebar-nav-item");
  sidebarItems.forEach(item => {
    item.addEventListener("click", () => {
      switchTab(item.dataset.tab);
    });
  });
}

// ==========================================
// 2. 第一頁：個案評估與體位計算
// ==========================================
function initAssessment() {
  const inputs = ["inName", "inChartNo", "inGender", "inAge", "inHeight", "inWeight", "inActivity", "inStress", "inCreatinine", "inKneeHeight", "inUlnaLength", "inCalfCirc", "inArmCirc"];
  inputs.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener("input", () => {
        calcAssessment();
        if (id === "inWeight") calcExchangeTotals();
        syncSidebarClientCard();
      });
      el.addEventListener("change", () => {
        calcAssessment();
        if (id === "inWeight") calcExchangeTotals();
        syncSidebarClientCard();
      });
    }
  });

  const inTargetKcal = document.getElementById("inTargetKcal");
  if (inTargetKcal) {
    inTargetKcal.addEventListener("input", syncSidebarClientCard);
  }



  document.getElementById("btnApplyTdee").addEventListener("click", () => {
    const tdeeText = document.getElementById("valTdee").innerText;
    const tdee = parseFloat(tdeeText) || 2000;
    const roundedTdee = roundTo50Kcal(tdee);
    document.getElementById("inTargetKcal").value = roundedTdee;
    calcMacroTargets();
    calcExchangeTotals();
    syncSidebarClientCard();
    alert(`已將 TDEE (${Math.round(tdee)} kcal → 取整為 ${roundedTdee} kcal) 套用至第 2 頁目標熱量！`);
  });

  calcAssessment();
  syncSidebarClientCard();
}

function syncSidebarClientCard() {
  const name = document.getElementById("inName")?.value || "個案";
  const chartNo = document.getElementById("inChartNo")?.value || "P001";
  const age = document.getElementById("inAge")?.value || "30";
  const gender = document.getElementById("inGender")?.value || "男";
  const targetKcal = document.getElementById("inTargetKcal")?.value || "2000";

  const elName = document.getElementById("sidebarClientName");
  const elKcal = document.getElementById("sidebarTargetKcal");
  if (elName) elName.innerText = `${name} (${chartNo}, ${age}歲 ${gender})`;
  if (elKcal) elKcal.innerText = `${targetKcal} kcal`;
}

function resetNewClient() {
  if (confirm("確定要建立新個案嗎？將會清空當前輸入內容。")) {
    resetMenuPlanningDays();
    document.getElementById("inName").value = "新個案";
    document.getElementById("inChartNo").value = "P002";
    document.getElementById("inAge").value = "30";
    document.getElementById("inHeight").value = "170";
    document.getElementById("inWeight").value = "65";
    document.getElementById("inTargetKcal").value = "1800";
    calcAssessment();
    calcMacroTargets();
    calcExchangeTotals();
    syncSidebarClientCard();
    switchTab("tab-assessment");
  }
}

function saveClientData() {
  const name = document.getElementById("inName")?.value || "個案";
  if (typeof saveUserDataForCurrentUser === "function") {
    const success = saveUserDataForCurrentUser();
    const user = typeof getCurrentAuthUser === "function" ? getCurrentAuthUser() : null;
    const uname = user ? user.username : "當前帳號";
    if (success) {
      if (typeof saveNamedCaseForCurrentUser === "function") {
        const caseResult = saveNamedCaseForCurrentUser(name);
        if (caseResult && caseResult.success) {
          alert(`已成功將個案【${caseResult.name}】的評估與菜單資料儲存至帳號【${uname}】！`);
          return;
        }
        if (caseResult && caseResult.reason === "limit") {
          alert("目前資料已更新，但個案存檔已達 3 筆上限，請先刪除舊存檔再新增。");
          return;
        }
      }
      alert(`已成功將個案【${name}】的評估與菜單資料儲存至帳號【${uname}】！`);
      return;
    }
  }
  alert(`個案【${name}】的評估與菜單資料已儲存！`);
}

function openSavedCasesModal() {
  const user = typeof getCurrentAuthUser === "function" ? getCurrentAuthUser() : null;
  if (!user) {
    alert("請先登入會員帳號，再使用個案存檔功能。");
    return;
  }
  const username = document.getElementById("savedCasesUsername");
  if (username) username.innerText = user.username;
  renderSavedCasesList();
  openModal("modalSavedCases");
}

function renderSavedCasesList() {
  const list = document.getElementById("savedCasesList");
  if (!list || typeof getSavedCasesForCurrentUser !== "function") return;
  const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
  }[char]));
  const cases = getSavedCasesForCurrentUser();
  if (cases.length === 0) {
    list.innerHTML = '<div style="padding:20px;text-align:center;color:#64748b;">目前帳號尚無個案存檔</div>';
    return;
  }
  list.innerHTML = cases.map(savedCase => `
    <div class="saved-case-row">
      <div>
        <strong>${escapeHtml(savedCase.name)}</strong>
        <small>更新時間：${escapeHtml(new Date(savedCase.updatedAt).toLocaleString("zh-TW"))}</small>
      </div>
      <div class="saved-case-actions">
        <button class="btn btn-teal" type="button" onclick="loadSavedCase('${escapeHtml(savedCase.id)}')">載入</button>
        <button class="btn btn-danger" type="button" onclick="deleteSavedCase('${escapeHtml(savedCase.id)}')">刪除</button>
      </div>
    </div>
  `).join("");
}

function saveNamedCase() {
  const input = document.getElementById("savedCaseName");
  const defaultName = document.getElementById("inName")?.value || "未命名個案";
  const caseName = (input?.value || defaultName).trim();
  if (!caseName) {
    alert("請輸入個案存檔名稱。");
    return;
  }
  if (typeof saveNamedCaseForCurrentUser !== "function") {
    alert("個案存檔功能尚未載入，請重新整理頁面後再試。");
    return;
  }
  const result = saveNamedCaseForCurrentUser(caseName);
  if (!result || !result.success) {
    if (result && result.reason === "limit") {
      alert("每個登入帳號最多只能儲存 3 個個案，請先刪除舊存檔再新增。");
    } else {
      alert("個案存檔失敗，請確認目前已登入。");
    }
    return;
  }
  if (input) input.value = "";
  renderSavedCasesList();
  alert(`已儲存個案存檔「${result.name}」。`);
}

function loadSavedCase(caseId) {
  if (typeof loadNamedCaseForCurrentUser !== "function" || !loadNamedCaseForCurrentUser(caseId)) {
    alert("找不到此個案存檔。");
    return;
  }
  closeModal("modalSavedCases");
  switchTab("tab-assessment");
  alert("個案存檔已載入。");
}

function deleteSavedCase(caseId) {
  if (!confirm("確定要刪除此個案存檔嗎？")) return;
  if (typeof deleteNamedCaseForCurrentUser === "function") {
    deleteNamedCaseForCurrentUser(caseId);
    renderSavedCasesList();
  }
}

function calcAssessment() {
  const gender = document.getElementById("inGender").value;
  const age = parseFloat(document.getElementById("inAge").value) || 30;
  const height = parseFloat(document.getElementById("inHeight").value) || 170;
  const weight = parseFloat(document.getElementById("inWeight").value) || 68;
  const cr = parseFloat(document.getElementById("inCreatinine").value) || 0.9;
  const kneeH = parseFloat(document.getElementById("inKneeHeight").value) || 50;
  const ulnaL = parseFloat(document.getElementById("inUlnaLength").value) || 25;
  const calfC = parseFloat(document.getElementById("inCalfCirc").value) || 34;
  const armC = parseFloat(document.getElementById("inArmCirc").value) || 28;

  const hM = height / 100.0;
  const bmi = hM > 0 ? (weight / (hM * hM)) : 0;
  const ibw = 22 * (hM * hM);
  const ibwPercent = ibw > 0 ? (weight / ibw * 100) : 0;
  const minNormalWeight = 18.5 * (hM * hM);
  const maxNormalWeight = 24.0 * (hM * hM);

  // 畫面更新
  document.getElementById("valBmi").innerText = bmi.toFixed(2);
  document.getElementById("valIbw").innerText = `${ibw.toFixed(2)}`;
  document.getElementById("valIbwPercent").innerText = `${Math.round(ibwPercent)} %`;
  document.getElementById("valBmiRange").innerText = `${minNormalWeight.toFixed(1)} ~ ${maxNormalWeight.toFixed(1)} kg`;

  // BMI 數值顏色與分級標籤 (正常不顯示紅色，改為健康深綠色)
  const badge = document.getElementById("badgeBmiStatus");
  const cellBmiVal = document.getElementById("cellBmiVal");
  if (bmi < 18.5) {
    badge.innerText = "體重過輕";
    badge.className = "badge";
    badge.style.background = "#e0f2fe";
    badge.style.color = "#0284c7";
    if (cellBmiVal) { cellBmiVal.className = "val-highlight"; cellBmiVal.querySelector("strong").style.color = "#0284c7"; }
  } else if (bmi < 24) {
    badge.innerText = "體重正常 (理想)";
    badge.className = "badge badge-normal";
    badge.style.background = "";
    badge.style.color = "";
    if (cellBmiVal) { cellBmiVal.className = "val-highlight green"; cellBmiVal.querySelector("strong").style.color = "#16a34a"; }
  } else if (bmi < 27) {
    badge.innerText = "體重過重";
    badge.className = "badge";
    badge.style.background = "#fef3c7";
    badge.style.color = "#d97706";
    if (cellBmiVal) { cellBmiVal.className = "val-highlight"; cellBmiVal.querySelector("strong").style.color = "#d97706"; }
  } else if (bmi < 30) {
    badge.innerText = "輕度肥胖";
    badge.className = "badge";
    badge.style.background = "#ffedd5";
    badge.style.color = "#ea580c";
    if (cellBmiVal) { cellBmiVal.className = "val-highlight"; cellBmiVal.querySelector("strong").style.color = "#ea580c"; }
  } else {
    badge.innerText = "中重度肥胖";
    badge.className = "badge";
    badge.style.background = "#fee2e2";
    badge.style.color = "#dc2626";
    if (cellBmiVal) { cellBmiVal.className = "val-highlight red"; cellBmiVal.querySelector("strong").style.color = "#dc2626"; }
  }

  // BMI 指標尺標滑動位置更新 (5個區塊連續計算)
  updateBmiPointer(bmi);

  // BEE 計算 (Harris-Benedict 公式) 取整數
  let bee = 0;
  if (gender === "男") {
    bee = 66.47 + (13.75 * weight) + (5.0 * height) - (6.76 * age);
  } else {
    bee = 655.1 + (9.56 * weight) + (1.85 * height) - (4.68 * age);
  }
  const beeInt = Math.round(bee);
  document.getElementById("valBee").innerText = `${beeInt} kcal`;

  // TDEE
  const act = parseFloat(document.getElementById("inActivity").value) || 1.3;
  const stress = parseFloat(document.getElementById("inStress").value) || 1.0;
  const tdee = Math.round(bee * act * stress);
  document.getElementById("valTdee").innerText = `${tdee} kcal (${roundTo50Kcal(tdee)})`;

  // 臨床速算按鈕動態熱量生成
  renderQuickCalcButtons(ibw, weight);

  // 腎功能 eGFR (2021 CKD-EPI)
  let egfr = 0;
  if (gender === "女") {
    const minVal = Math.min(cr / 0.7, 1);
    const maxVal = Math.max(cr / 0.7, 1);
    egfr = 142 * Math.pow(minVal, -0.241) * Math.pow(maxVal, -1.2) * Math.pow(0.9938, age) * 1.012;
  } else {
    const minVal = Math.min(cr / 0.9, 1);
    const maxVal = Math.max(cr / 0.9, 1);
    egfr = 142 * Math.pow(minVal, -0.302) * Math.pow(maxVal, -1.2) * Math.pow(0.9938, age);
  }
  document.getElementById("valEgfr").innerText = egfr.toFixed(1);
  const badgeEgfr = document.getElementById("badgeEgfr");
  if (egfr >= 90) { badgeEgfr.innerText = "正常 (G1)"; badgeEgfr.className = "badge badge-normal"; }
  else if (egfr >= 60) { badgeEgfr.innerText = "輕度受損 (G2)"; badgeEgfr.className = "badge"; badgeEgfr.style.background = "#fef3c7"; badgeEgfr.style.color = "#d97706"; }
  else if (egfr >= 45) { badgeEgfr.innerText = "輕中度受損 (G3a)"; badgeEgfr.className = "badge"; badgeEgfr.style.background = "#ffedd5"; badgeEgfr.style.color = "#ea580c"; }
  else if (egfr >= 30) { badgeEgfr.innerText = "中重度受損 (G3b)"; badgeEgfr.className = "badge"; badgeEgfr.style.background = "#fee2e2"; badgeEgfr.style.color = "#dc2626"; }
  else if (egfr >= 15) { badgeEgfr.innerText = "重度衰竭 (G4)"; badgeEgfr.className = "badge"; badgeEgfr.style.background = "#fee2e2"; badgeEgfr.style.color = "#991b1b"; }
  else { badgeEgfr.innerText = "末期腎病 (G5)"; badgeEgfr.className = "badge"; badgeEgfr.style.background = "#7f1d1d"; badgeEgfr.style.color = "#ffffff"; }

  // 膝長估身高 (Chumlea)
  let estKneeH = gender === "男"
    ? 64.19 - (0.04 * age) + (2.02 * kneeH)
    : 84.88 - (0.24 * age) + (1.83 * kneeH);
  document.getElementById("valEstKneeHeight").innerText = estKneeH.toFixed(1);

  // 尺骨長估身高
  let estUlnaH = 0;
  if (gender === "男") {
    estUlnaH = 79.2 + (3.6 * ulnaL);
  } else {
    estUlnaH = 73.5 + (3.75 * ulnaL);
  }
  document.getElementById("valEstUlnaHeight").innerText = estUlnaH.toFixed(1);

  // 圈度估體重 (Chumlea)
  let estW = gender === "男"
    ? (kneeH * 1.1) + (armC * 3.07) - 75.81
    : (kneeH * 1.01) + (armC * 2.81) - 66.04;
  if (estW < 30) estW = 60.0;
  document.getElementById("valEstCircWeight").innerText = estW.toFixed(1);
}

function updateBmiPointer(bmi) {
  // 5 個等寬區塊 (各佔 20%)：
  // 0: < 18.5 (15.0..18.5)
  // 1: 18.5 ~ 24.0 (5.5 範圍)
  // 2: 24.0 ~ 27.0 (3.0 範圍)
  // 3: 27.0 ~ 30.0 (3.0 範圍)
  // 4: >= 30.0 (30.0..35.0)
  let blockIndex = 1;
  let ratioInBlock = 0.5;

  if (bmi < 18.5) {
    blockIndex = 0;
    const clamped = Math.max(15.0, Math.min(18.5, bmi));
    ratioInBlock = (clamped - 15.0) / (18.5 - 15.0);
  } else if (bmi < 24.0) {
    blockIndex = 1;
    ratioInBlock = (bmi - 18.5) / (24.0 - 18.5);
  } else if (bmi < 27.0) {
    blockIndex = 2;
    ratioInBlock = (bmi - 24.0) / (27.0 - 24.0);
  } else if (bmi < 30.0) {
    blockIndex = 3;
    ratioInBlock = (bmi - 27.0) / (30.0 - 27.0);
  } else {
    blockIndex = 4;
    const clamped = Math.min(35.0, bmi);
    ratioInBlock = (clamped - 30.0) / (35.0 - 30.0);
  }

  // 總百分比 = (blockIndex + ratioInBlock) * 20%
  const totalPercent = (blockIndex + ratioInBlock) * 20.0;
  const clampedPercent = Math.max(2, Math.min(98, totalPercent));
  const pointer = document.getElementById("bmiPointer");
  if (pointer) {
    pointer.style.left = `${clampedPercent}%`;
  }
}

function renderQuickCalcButtons(ibw, cbw) {
  const ibwContainer = document.getElementById("ibwQuickBtns");
  const cbwContainer = document.getElementById("cbwQuickBtns");
  const factors = [25, 28, 30, 35, 40, 45];
  const roundToNearestHundred = value => Math.round(value / 100) * 100;

  ibwContainer.innerHTML = [25, 28, 30, 35].map(k => {
    const calculatedKcal = Math.round(ibw * k);
    const appliedKcal = roundToNearestHundred(calculatedKcal);
    return `<button class="btn-quick-ibw" onclick="applyQuickKcal(${appliedKcal})">IBW x ${k} = ${calculatedKcal} (${appliedKcal}) kcal</button>`;
  }).join("");

  cbwContainer.innerHTML = factors.map(k => {
    const calculatedKcal = Math.round(cbw * k);
    const appliedKcal = roundToNearestHundred(calculatedKcal);
    return `<button class="btn-quick-cbw" onclick="applyQuickKcal(${appliedKcal})">CBW x ${k} = ${calculatedKcal} (${appliedKcal}) kcal</button>`;
  }).join("");
}

function applyQuickKcal(kcal) {
  document.getElementById("inTargetKcal").value = kcal;
  calcMacroTargets();
  calcExchangeTotals();
  alert(`已將速算熱量 ${kcal} kcal 套用至目標熱量！`);
}

function applyEstHeight(type) {
  const val = type === "knee"
    ? document.getElementById("valEstKneeHeight").innerText
    : document.getElementById("valEstUlnaHeight").innerText;
  document.getElementById("inHeight").value = parseFloat(val);
  calcAssessment();
}

function applyEstWeight() {
  const val = document.getElementById("valEstCircWeight").innerText;
  document.getElementById("inWeight").value = parseFloat(val);
  calcAssessment();
}

// ==========================================
// 3. 第二頁：六大類食物代換設計
// ==========================================
function initExchanges() {
  exchangesData = getDefaultExchanges(false);
  initMealCountSelector();
  renderExchangeTable();

  // 模式切換按鈕
  const btnDiabetic = document.getElementById("btnDiabeticMode");
  btnDiabetic.addEventListener("click", () => {
    isDiabeticMode = !isDiabeticMode;
    btnDiabetic.classList.toggle("btn-primary", !isDiabeticMode);
    btnDiabetic.classList.toggle("btn-warning", isDiabeticMode);
    exchangesData = getDefaultExchanges(isDiabeticMode);
    renderExchangeTable();
    updateMealChipsBar();
    renderMenuRecipes();
  });

  // 目標熱量與比例監聽
  ["inTargetKcal", "inRatioC", "inRatioP", "inRatioF"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("input", () => {
      calcMacroTargets();
      calcExchangeTotals();
    });
  });

  calcMacroTargets();
}

function toggleDiseaseMode() {
  const button = document.getElementById("btnDiseaseMode");
  isDiseaseMode = !isDiseaseMode;
  if (button) button.classList.toggle("active", isDiseaseMode);
  updateDiseaseModeUI(button);
  calcMacroTargets();
  calcExchangeTotals();
}

function updateDiseaseModeUI(button) {
  const ratioTable = document.querySelector(".ratio-calc-grid");
  const status = document.getElementById("lblDiseaseDietStatus");
  const recommendationCells = document.querySelectorAll(".macro-recommendation");

  if (ratioTable) ratioTable.classList.toggle("disease-mode", isDiseaseMode);
  recommendationCells.forEach(cell => {
    cell.hidden = isDiseaseMode;
    cell.setAttribute("aria-hidden", isDiseaseMode ? "true" : "false");
  });
  if (button) {
    button.innerText = isDiseaseMode
      ? "疾病飲食模式 (已解除百分比限制)"
      : "疾病飲食模式 (解除百分比限制)";
  }
  if (status) {
    status.innerText = isDiseaseMode
      ? "疾病飲食模式：不受熱量百分比建議限制"
      : "";
  }
}

// 快速套用預設比例
function applyRatioPreset(carb, fat, protein) {
  document.getElementById("inRatioC").value = carb;
  document.getElementById("inRatioF").value = fat;
  document.getElementById("inRatioP").value = protein;
  calcMacroTargets();
  calcExchangeTotals();
}

// 計算三大營養素目標克數與檢核 (原系統介面邏輯)
function getMacroRatioLimitWarnings(ratioC, ratioF, ratioP, isDiseaseModeActive) {
  if (isDiseaseModeActive) return [];

  const warnings = [];
  if (ratioC > 60) warnings.push({ key: "carb", label: "醣類", ratio: ratioC, max: 60 });
  if (ratioF > 30) warnings.push({ key: "fat", label: "脂質", ratio: ratioF, max: 30 });
  if (ratioP > 20) warnings.push({ key: "protein", label: "蛋白質", ratio: ratioP, max: 20 });
  return warnings;
}

function calcMacroTargets() {
  const targetKcal = parseFloat(document.getElementById("inTargetKcal").value) || 2000;
  const ratioC = parseFloat(document.getElementById("inRatioC").value) || 0;
  const ratioF = parseFloat(document.getElementById("inRatioF").value) || 0;
  const ratioP = parseFloat(document.getElementById("inRatioP").value) || 0;

  // 同步顯示脂質與蛋白質的目標熱量文字
  const lblSyncF = document.getElementById("lblSyncKcalFat");
  const lblSyncP = document.getElementById("lblSyncKcalProt");
  if (lblSyncF) lblSyncF.innerText = `${Math.round(targetKcal)} kcal`;
  if (lblSyncP) lblSyncP.innerText = `${Math.round(targetKcal)} kcal`;

  // 1. 醣類: kcal * (C%) / 4
  const carbKcal = targetKcal * (ratioC / 100.0);
  const carbGrams = carbKcal / 4.0;
  const elProcC = document.getElementById("lblCalcProcessCarb");
  const elTargetC = document.getElementById("lblTargetCarbGrams");
  if (elProcC) elProcC.innerText = `${Math.round(carbKcal)} ÷ 4 = ${carbGrams.toFixed(1)} g`;
  if (elTargetC) elTargetC.innerText = `${carbGrams.toFixed(1)} g`;

  // 2. 脂質: kcal * (F%) / 9
  const fatKcal = targetKcal * (ratioF / 100.0);
  const fatGrams = fatKcal / 9.0;
  const elProcF = document.getElementById("lblCalcProcessFat");
  const elTargetF = document.getElementById("lblTargetFatGrams");
  if (elProcF) elProcF.innerText = `${Math.round(fatKcal)} ÷ 9 = ${fatGrams.toFixed(1)} g`;
  if (elTargetF) elTargetF.innerText = `${fatGrams.toFixed(1)} g`;

  // 3. 蛋白質: kcal * (P%) / 4
  const protKcal = targetKcal * (ratioP / 100.0);
  const protGrams = protKcal / 4.0;
  const elProcP = document.getElementById("lblCalcProcessProt");
  const elTargetP = document.getElementById("lblTargetProteinGrams");
  if (elProcP) elProcP.innerText = `${Math.round(protKcal)} ÷ 4 = ${protGrams.toFixed(1)} g`;
  if (elTargetP) elTargetP.innerText = `${protGrams.toFixed(1)} g`;

  // 4. 比例總和與超標檢核
  const totalRatio = Math.round(ratioC + ratioF + ratioP);
  const lblWarning = document.getElementById("lblRatioSumWarning");
  
  // 檢查個別營養素是否超出建議區間 (醣類 50~60%, 脂質 20~30%, 蛋白質 10~20%)
  const warnings = [];
  const limitWarnings = [];
  if (!isDiseaseMode) {
    if (ratioC < 50 || ratioC > 60) warnings.push(`醣類 (${ratioC}%) 未達或超出建議區間 50~60%`);
    if (ratioF < 20 || ratioF > 30) warnings.push(`脂質 (${ratioF}%) 未達或超出建議區間 20~30%`);
    if (ratioP < 10 || ratioP > 20) warnings.push(`蛋白質 (${ratioP}%) 未達或超出建議區間 10~20%`);
    limitWarnings.push(...getMacroRatioLimitWarnings(ratioC, ratioF, ratioP, false));
  }

  updateRatioLimitDialog(limitWarnings, "macro");

  if (lblWarning) {
    if (totalRatio === 100 && warnings.length === 0) {
      lblWarning.className = "text-green font-bold";
      lblWarning.innerText = isDiseaseMode
        ? `✨ 比例總和：${totalRatio}% (疾病飲食模式 ｜ 不受標準熱量百分比建議限制)`
        : `✨ 比例總和：${totalRatio}% (正常平衡 ｜ 符合標準熱量百分比建議)`;
      hideRatioAlert();
    } else if (totalRatio !== 100) {
      lblWarning.className = "text-red font-bold";
      lblWarning.innerText = `⚠️ 比例總和：${totalRatio}% (未滿或超出 100%，請調整)`;
      if (limitWarnings.length === 0) {
        showRatioAlert(`比例總和為 ${totalRatio}%（未達或超出 100%），請檢查並重新調整！`);
      } else {
        hideRatioAlert();
      }
    } else {
      lblWarning.className = "text-orange font-bold";
      lblWarning.innerText = `⚠️ 比例總和：100%（但 ${warnings.join('；')}）`;
      if (limitWarnings.length === 0) {
        showRatioAlert(`三大營養素百分比超出標準建議範圍：${warnings.join('、')}`);
      } else {
        hideRatioAlert();
      }
    }
  }
}

function updateRatioLimitDialog(warnings, source = "macro") {
  const dialog = document.getElementById("ratioLimitDialog");
  const list = document.getElementById("ratioLimitList");
  if (!dialog || !list) return;

  const isExchange = source === "exchange";
  const prevSig = isExchange ? lastExchangeRatioLimitSignature : lastRatioLimitSignature;
  const signature = warnings
    .map(warning => `${warning.key}:${warning.ratio}`)
    .join(",");

  if (warnings.length === 0) {
    if (isExchange) {
      lastExchangeRatioLimitSignature = "";
    } else {
      lastRatioLimitSignature = "";
    }
    if (lastRatioLimitSource === source || !lastRatioLimitSource) {
      hideRatioLimitDialog();
      lastRatioLimitSource = "";
    }
    return;
  }

  lastRatioLimitSource = source;
  const msgEl = document.getElementById("ratioLimitMsg");
  if (msgEl) {
    msgEl.innerText = isExchange
      ? "食物代換表設計的三大營養素熱量百分比已超過建議上限，請調整份數："
      : "三大營養素的熱量百分比不可超過建議上限，請調整以下項目：";
  }

  if (signature !== prevSig) {
    if (isExchange) {
      lastExchangeRatioLimitSignature = signature;
    } else {
      lastRatioLimitSignature = signature;
    }
    showRatioLimitDialog();
  }

  if (dialog.classList.contains("show")) {
    list.replaceChildren(...warnings.map(warning => {
      const item = document.createElement("li");
      item.textContent = `${warning.label}目前${isExchange ? "設計為" : "設定"} ${warning.ratio}%；建議上限為 ${warning.max}%`;
      return item;
    }));
  }
}

function showRatioLimitDialog() {
  const dialog = document.getElementById("ratioLimitDialog");
  if (!dialog) return;

  if (!dialog.classList.contains("show")) {
    ratioLimitDialogReturnFocus = document.activeElement;
    dialog.classList.add("show");
    const closeButton = document.getElementById("ratioLimitCloseButton");
    if (closeButton) closeButton.focus();
  }
}

function hideRatioLimitDialog() {
  const dialog = document.getElementById("ratioLimitDialog");
  const wasOpen = dialog && dialog.classList.contains("show");
  if (dialog) dialog.classList.remove("show");

  const returnFocus = ratioLimitDialogReturnFocus;
  ratioLimitDialogReturnFocus = null;
  if (wasOpen && returnFocus && typeof returnFocus.focus === "function") returnFocus.focus();
}

function closeRatioLimitDialog() {
  hideRatioLimitDialog();
}

// 警示橫幅彈窗控制
function showRatioAlert(msg) {
  const banner = document.getElementById("ratioAlertBanner");
  const msgEl = document.getElementById("ratioAlertMsg");
  if (banner && msgEl) {
    msgEl.innerText = msg;
    banner.style.display = "flex";
  }
}

function hideRatioAlert() {
  const banner = document.getElementById("ratioAlertBanner");
  if (banner) banner.style.display = "none";
}

function closeRatioAlert() {
  hideRatioAlert();
}

function renderExchangeTable() {
  const tbody = document.getElementById("exchangeTableBody");
  tbody.innerHTML = exchangesData.map((item, idx) => {
    return `
      <tr data-category="${item.category}" data-row-idx="${idx}">
        <td class="cat-cell">${item.icon} ${getFoodCategoryLabel(item.category)}</td>
        <td class="col-macro-cell">${item.p}</td>
        <td class="col-macro-cell">${item.f}</td>
        <td class="col-macro-cell">${item.c}</td>
        <td class="col-macro-cell">${item.kcal}</td>
        <td class="design-ex-cell">
          <input type="number" class="cell-input design-ex-input" step="any" min="0"
            value="${item.ex}" aria-label="${getFoodCategoryLabel(item.category)}設計份數"
            oninput="onDesignExChanged(${idx}, this.value)">
          <span class="allocation-status" id="row_allocation_status_${idx}" hidden></span>
        </td>
        ${renderMealInput(item, idx, "b")}
        ${renderMealInput(item, idx, "ms")}
        ${renderMealInput(item, idx, "l")}
        ${renderMealInput(item, idx, "as")}
        ${renderMealInput(item, idx, "d")}
        ${renderMealInput(item, idx, "ns")}
        <td class="val-green" id="row_p_${idx}">0</td>
        <td class="val-orange" id="row_f_${idx}">0</td>
        <td class="val-red" id="row_c_${idx}">0</td>
        <td class="val-blue" id="row_kcal_${idx}">0</td>
      </tr>
    `;
  }).join("");

  exchangesData.forEach((_, idx) => validateMealAllocation(idx));
  updateMealCountUI();
  renderMobileMacroSpecsCard();
  updateSubtotalColspans();
  calcExchangeTotals();
}


function updateSubtotalColspans() {
  const isMobile = document.body.classList.contains("mobile-mode");
  const titles = document.querySelectorAll(".subtotal-tbody .subtotal-title");
  titles.forEach(td => {
    td.colSpan = isMobile ? 1 : 5;
  });
  const proteinTitle = document.querySelector(".subtotal-tbody .protein-per-kg-merged");
  if (proteinTitle) {
    proteinTitle.colSpan = 9 + activeMealKeys.length;
  }
}

function renderMobileMacroSpecsCard() {
  const container = document.getElementById("mobileMacroSpecsList");
  if (!container || !Array.isArray(exchangesData)) return;

  container.innerHTML = `
    <div class="mobile-specs-table-wrapper">
      <table class="mobile-specs-table">
        <thead>
          <tr>
            <th class="spec-th-cat">食物大類</th>
            <th class="spec-th-macro th-p">蛋白質 (P) (g)</th>
            <th class="spec-th-macro th-f">脂肪 (F) (g)</th>
            <th class="spec-th-macro th-c">醣類 (C) (g)</th>
            <th class="spec-th-kcal th-k">熱量 (kcal)</th>
          </tr>
        </thead>
        <tbody>
          ${exchangesData.map(item => `
            <tr>
              <td class="spec-td-cat">
                <span class="cat-icon">${item.icon}</span>
                <span class="cat-name">${getFoodCategoryLabel(item.category)}</span>
              </td>
              <td class="spec-td-val val-green font-bold">${item.p}</td>
              <td class="spec-td-val val-orange font-bold">${item.f}</td>
              <td class="spec-td-val val-red font-bold">${item.c}</td>
              <td class="spec-td-val val-blue font-bold">${item.kcal}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderMealInput(item, idx, mealKey) {
  return `<td class="meal-col meal-${mealKey}"><input type="number" class="cell-input meal-ex-input" step="any" min="0" value="${item[mealKey]}" ${item.ex > 0 && activeMealKeys.includes(mealKey) ? "" : "disabled"} oninput="onMealExChanged(${idx}, '${mealKey}', this.value)"></td>`;
}

function initMealCountSelector() {
  const selector = document.getElementById("mealCountSelect");
  if (!selector) return;
  selector.addEventListener("change", () => {
    const count = Number(selector.value);
    activeMealKeys = mealCountMap[count] || mealKeyOrder;
    exchangesData.forEach(item => {
      mealKeyOrder.filter(key => !activeMealKeys.includes(key)).forEach(key => {
        item[key] = 0;
      });
      if (count === 1) {
        item.b = Number(item.ex) || 0;
      }
    });
    renderExchangeTable();
    updateMealChipsBar();
    renderMenuRecipes();
  });
}

function updateMealCountUI() {
  const selector = document.getElementById("mealCountSelect");
  const count = activeMealKeys.length;
  if (selector && Number(selector.value) !== count) selector.value = String(count);
  const mealHeader = document.querySelector("#exchangeTable .col-meals");
  if (mealHeader) {
    mealHeader.colSpan = count;
    mealHeader.closest("table")?.classList.toggle("meal-count-one", count === 1);
  }
  const colgroup = document.querySelector("#exchangeTable colgroup");
  if (colgroup) {
    const mealColsHtml = Array.from({ length: count }, () => '<col class="col-meal-ex">').join("");
    colgroup.innerHTML = `
      <col class="col-category">
      <col class="col-macro col-macro-p-col">
      <col class="col-macro">
      <col class="col-macro">
      <col class="col-macro">
      <col class="col-design-ex">
      ${mealColsHtml}
      <col class="col-total-macro col-total-p-col">
      <col class="col-total-macro">
      <col class="col-total-macro">
      <col class="col-total-kcal">
    `;
  }
  mealKeyOrder.forEach(key => {
    const visible = activeMealKeys.includes(key);
    document.querySelectorAll(`.meal-col.meal-${key}, .meal-summary-${key}`).forEach(el => {
      el.hidden = !visible;
      el.style.display = visible ? "" : "none";
    });
  });
  const placeholder = document.getElementById("mealSummaryPlaceholder") || document.querySelector(".percent-meals-placeholder");
  if (placeholder) placeholder.colSpan = count;
}

function onMealExChanged(idx, mealKey, val) {
  const num = parseFloat(val) || 0;
  exchangesData[idx][mealKey] = num;
  validateMealAllocation(idx);
  calcExchangeTotals();
  updateMealChipsBar();
  if (typeof updateSpotlightLiveHint === "function") updateSpotlightLiveHint();
}

function onDesignExChanged(idx, val) {
  const num = parseFloat(val);
  exchangesData[idx].ex = Number.isFinite(num) && num >= 0 ? num : 0;
  const item = exchangesData[idx];
  const mealKeys = ["b", "ms", "l", "as", "d", "ns"];
  const row = document.querySelectorAll("#exchangeTableBody tr")[idx];
  if (row) {
    row.querySelectorAll(".meal-ex-input").forEach(input => {
      input.disabled = item.ex <= 0;
    });
  }
  if (item.ex <= 0) {
    mealKeys.forEach(key => {
      item[key] = 0;
        const input = row?.querySelector(`input[oninput*="'${key}'"]`);
      if (input) input.value = "0";
    });
  }
  validateMealAllocation(idx);
  calcExchangeTotals();
  updateMealChipsBar();
  renderMenuRecipes();
}

function clearAllDesignPortions() {
  exchangesData.forEach(item => {
    item.ex = 0;
    mealKeyOrder.forEach(key => {
      item[key] = 0;
    });
  });

  renderExchangeTable();
  updateMealChipsBar();
  renderMenuRecipes();
}

function validateMealAllocation(idx) {
  const item = exchangesData[idx];
  const designTotal = Number(item.ex) || 0;
  const mealTotal = activeMealKeys.reduce((total, key) => total + (Number(item[key]) || 0), 0);
  const isValid = designTotal <= 0 || Math.abs(mealTotal - designTotal) < 0.001;
  const row = document.querySelectorAll("#exchangeTableBody tr")[idx];
  const status = document.getElementById(`row_allocation_status_${idx}`);
  if (row) row.classList.toggle("allocation-invalid", !isValid);
  if (status) {
    status.hidden = isValid;
    status.textContent = isValid ? "" : `餐次合計需等於設計份數 ${designTotal}`;
    status.title = "早、早點、午、午點、晚、晚點的合計必須等於設計份數";
  }
  return isValid;
}

function calcExchangeTotals() {
  let totalEx = 0, sumB = 0, sumMs = 0, sumL = 0, sumAs = 0, sumD = 0, sumNs = 0;
  let totalP = 0, totalF = 0, totalC = 0, totalKcal = 0;

  exchangesData.forEach((item, idx) => {
    const rowP = item.ex * item.p;
    const rowF = item.ex * item.f;
    const rowC = item.ex * item.c;
    const rowKcal = item.ex * item.kcal;

    totalEx += item.ex;
    if (activeMealKeys.includes("b")) sumB += item.b;
    if (activeMealKeys.includes("ms")) sumMs += item.ms;
    if (activeMealKeys.includes("l")) sumL += item.l;
    if (activeMealKeys.includes("as")) sumAs += item.as;
    if (activeMealKeys.includes("d")) sumD += item.d;
    if (activeMealKeys.includes("ns")) sumNs += item.ns;

    totalP += rowP;
    totalF += rowF;
    totalC += rowC;
    totalKcal += rowKcal;

    const elP = document.getElementById(`row_p_${idx}`);
    const elF = document.getElementById(`row_f_${idx}`);
    const elC = document.getElementById(`row_c_${idx}`);
    const elK = document.getElementById(`row_kcal_${idx}`);
    if (elP) elP.innerText = formatNutrientVal(rowP);
    if (elF) elF.innerText = formatNutrientVal(rowF);
    if (elC) elC.innerText = formatNutrientVal(rowC);
    if (elK) elK.innerText = formatNutrientVal(rowKcal);
  });

  // 更新下方加總列
  document.getElementById("sumTotalEx").innerText = formatNutrientVal(totalEx);
  document.getElementById("sumB").innerText = formatNutrientVal(sumB);
  document.getElementById("sumMs").innerText = formatNutrientVal(sumMs);
  document.getElementById("sumL").innerText = formatNutrientVal(sumL);
  document.getElementById("sumAs").innerText = formatNutrientVal(sumAs);
  document.getElementById("sumD").innerText = formatNutrientVal(sumD);
  document.getElementById("sumNs").innerText = formatNutrientVal(sumNs);

  document.getElementById("sumProteinGrams").innerText = formatNutrientVal(totalP);
  document.getElementById("sumFatGrams").innerText = formatNutrientVal(totalF);
  document.getElementById("sumCarbGrams").innerText = formatNutrientVal(totalC);
  document.getElementById("sumTotalCalories").innerText = formatNutrientVal(totalKcal);

  // 4-9-4 修正熱量與百分比
  const macroKcal = (totalC * 4) + (totalP * 4) + (totalF * 9);
  const pctC = macroKcal > 0 ? (totalC * 4 / macroKcal * 100) : 0;
  const pctP = macroKcal > 0 ? (totalP * 4 / macroKcal * 100) : 0;
  const pctF = macroKcal > 0 ? (totalF * 9 / macroKcal * 100) : 0;

  const pctCarbEl = document.getElementById("pctCarb");
  const pctProtEl = document.getElementById("pctProtein");
  const pctFatEl = document.getElementById("pctFat");
  const roundedPctC = Number(pctC.toFixed(1));
  const roundedPctP = Number(pctP.toFixed(1));
  const roundedPctF = Number(pctF.toFixed(1));

  if (pctCarbEl) {
    pctCarbEl.innerText = `${pctC.toFixed(1)} %`;
    pctCarbEl.classList.toggle("ratio-over-limit", !isDiseaseMode && macroKcal > 0 && roundedPctC > 60);
  }
  if (pctProtEl) {
    pctProtEl.innerText = `${pctP.toFixed(1)} %`;
    pctProtEl.classList.toggle("ratio-over-limit", !isDiseaseMode && macroKcal > 0 && roundedPctP > 20);
  }
  if (pctFatEl) {
    pctFatEl.innerText = `${pctF.toFixed(1)} %`;
    pctFatEl.classList.toggle("ratio-over-limit", !isDiseaseMode && macroKcal > 0 && roundedPctF > 30);
  }
  const pctTotalEl = document.getElementById("pctTotal");
  if (pctTotalEl) pctTotalEl.innerText = `${Math.round(macroKcal)} kcal`;

  const isExchangeTabActive = document.getElementById("tab-exchange")?.classList.contains("active");
  if (isExchangeTabActive) {
    const exchangeLimitWarnings = (!isDiseaseMode && macroKcal > 0)
      ? getMacroRatioLimitWarnings(roundedPctC, roundedPctF, roundedPctP, false)
      : [];
    updateRatioLimitDialog(exchangeLimitWarnings, "exchange");
  }

  // 計算每公斤體重蛋白質 (蛋白質 g / 實際體重 kg)
  const userWeight = parseFloat(document.getElementById("inWeight")?.value) || 0;
  const proPerKgEl = document.getElementById("valProteinPerKg");

  if (proPerKgEl) {
    if (userWeight > 0) {
      const proPerKg = totalP / userWeight;
      proPerKgEl.innerText = `${proPerKg.toFixed(2)} g/kg`;
    } else {
      proPerKgEl.innerText = "— g/kg";
    }
  }

  const formulaEl = document.getElementById("caloricFormulaDesc");
  if (formulaEl) formulaEl.innerText = "";

  updateMealChipsBar();
  if (typeof updateSpotlightLiveHint === "function") updateSpotlightLiveHint();
}

// ==========================================
// 4. 第三頁：菜單開立與食材辨識
// ==========================================

// ==========================================
// 天數管理與連動邏輯
// ==========================================
function updateMenuDayOptions() {
  const daySelect = document.getElementById("cboMenuDay");
  if (!daySelect) return;
  const currentVal = parseInt(daySelect.value, 10) || currentMenuDay || 1;
  let html = "";
  for (let d = 1; d <= totalMenuDays; d++) {
    html += `<option value="${d}">第 ${d} 天</option>`;
  }
  daySelect.innerHTML = html;
  if (currentVal >= 1 && currentVal <= totalMenuDays) {
    daySelect.value = String(currentVal);
    currentMenuDay = currentVal;
  } else {
    daySelect.value = "1";
    currentMenuDay = 1;
  }
  updateDayStatusBadge();
}

function updateDayStatusBadge() {
  const curEl = document.getElementById("lblCurrentDayText");
  const totEl = document.getElementById("lblTotalDaysText");
  if (curEl) curEl.innerText = `第 ${currentMenuDay} 天`;
  if (totEl) totEl.innerText = `${totalMenuDays}`;
}

function onMenuDayChanged(dayVal) {
  currentMenuDay = parseInt(dayVal, 10) || 1;
  updateDayStatusBadge();
  renderMenuRecipes();
  updateMealChipsBar();
  updateMenuSummaryCards();
  updateAllCompositionNutrientSummary();
}

function resetMenuPlanningDays() {
  totalMenuDays = 1;
  currentMenuDay = 1;
  const daysInput = document.getElementById("inTotalMenuDays");
  if (daysInput) daysInput.value = "1";
  updateMenuDayOptions();
}

function openDaySettingModal() {
  const input = document.getElementById("inTotalMenuDays");
  if (input) input.value = totalMenuDays;
  openModal("modalDaySettings");
}

function quickSetDays(days) {
  const input = document.getElementById("inTotalMenuDays");
  if (input) input.value = days;
  applyDaySettings();
}

function applyDaySettings() {
  const input = document.getElementById("inTotalMenuDays");
  const days = parseInt(input ? input.value : 1, 10);
  if (isNaN(days) || days < 1) {
    alert("請輸入至少 1 天以上的有效天數！");
    return;
  }
  totalMenuDays = days;
  updateMenuDayOptions();
  closeModal("modalDaySettings");
  renderMenuRecipes();
  updateMealChipsBar();
  updateMenuSummaryCards();
  updateAllCompositionNutrientSummary();
}
function initMenu() {
  sortMenuRecipesByMealOrder();
  document.getElementById("cboMealFilter").addEventListener("change", () => {
    renderMenuRecipes();
    updateMealChipsBar();
  });
  document.getElementById("btnOpenExchangeQuery").addEventListener("click", () => {
    openModal("modalExchangeQuery");
  });
  updateMealChipsBar();
  updateMenuMealFilters();
  renderMenuRecipes();
}

function getActiveMealDefinitions() {
  const allMeals = [
    { key: "b", name: "早餐", cls: "b" },
    { key: "ms", name: "早點", cls: "ms" },
    { key: "l", name: "午餐", cls: "l" },
    { key: "as", name: "午點", cls: "as" },
    { key: "d", name: "晚餐", cls: "d" },
    { key: "ns", name: "晚點", cls: "ns" }
  ];
  return allMeals.filter(m => activeMealKeys.includes(m.key));
}

function updateMenuMealFilters() {
  const activeMeals = getActiveMealDefinitions();
  const activeNames = activeMeals.map(m => m.name);

  const filterSelect = document.getElementById("cboMealFilter");
  if (filterSelect) {
    const currentVal = filterSelect.value;
    filterSelect.innerHTML = `
      <option value="全部">全部餐次 (顯示所有)</option>
      ${activeMeals.map(m => `<option value="${m.name}">${m.name}</option>`).join("")}
    `;
    if (activeNames.includes(currentVal) || currentVal === "全部") {
      filterSelect.value = currentVal;
    } else {
      filterSelect.value = activeNames[0] || "全部";
    }
  }

  const wizardSelect = document.getElementById("wizardTargetMeal");
  if (wizardSelect) {
    const currentVal = wizardSelect.value;
    wizardSelect.innerHTML = activeMeals.map(m => `<option value="${m.name}">${m.name}</option>`).join("");
    if (activeNames.includes(currentVal)) {
      wizardSelect.value = currentVal;
    } else {
      wizardSelect.value = activeNames[0] || "早餐";
    }
  }
}

function updateMealChipsBar() {
  const container = document.getElementById("mealChipsBar");
  if (!container) return;

  const activeMeals = getActiveMealDefinitions();

  const proteinGroups = getDesignedProteinCategories().map(category => ({
    key: category,
    label: getFoodCategoryLabel(category),
    matches: itemCategory => itemCategory === category
  }));
  const categoryGroups = [
    { key: "乳品類", label: getDesignedDairyLabel(), matches: category => category.includes("奶") || category.includes("乳") },
    { key: "全穀雜糧", label: "全穀雜糧", matches: category => category.includes("穀") || category.includes("米食") || category.includes("麵食") },
    { key: "低氮澱粉", label: "低氮澱粉", matches: category => category.includes("低氮") },
    ...proteinGroups,
    { key: "蔬菜類", label: "蔬菜類", matches: category => category === "蔬菜類" },
    { key: "水果類", label: "水果類", matches: category => category === "水果類" },
    { key: "油脂與堅果種子", label: "油脂與堅果種子", matches: category => category.includes("油脂") || category.includes("堅果") }
  ];

  const formatPortion = value => {
    const number = Number(value) || 0;
    return Number.isInteger(number)
      ? String(number)
      : number.toFixed(1).replace(/\.0$/, "");
  };

  const issuesByMeal = new Map(
  activeMeals.map(meal => [meal.key, { pending: [], over: [], mismatch: [] }])
  );
  const rows = categoryGroups.map(group => {
    const exchangeItems = exchangesData.filter(item => group.matches(item.category));
    const designPortion = exchangeItems.reduce((sum, item) => sum + (Number(item.ex) || 0), 0);
    if (designPortion <= 0) return "";

    const mealCells = activeMeals.map(meal => {
      const required = exchangeItems.reduce((sum, item) => sum + (Number(item[meal.key]) || 0), 0);
      const opened = menuRecipes.filter(recipe => (recipe.day || 1) === currentMenuDay && recipe.meal === meal.name && getMenuFoodCategoryKey(recipe.category, recipe.food) === group.key).reduce((sum, recipe) => sum + (Number(recipe.ex) || 0), 0);
      const proteinWithoutMealDesign =
        PROTEIN_EXCHANGE_CATEGORIES.includes(group.key) && required <= 0;
      const openedForComparison = proteinWithoutMealDesign ? 0 : opened;
      menuRecipes
        .filter(recipe =>
          recipe.meal === meal.name &&
          getProteinCategoryMismatch(recipe.category, recipe.food, meal.key)
        )
        .forEach(recipe => {
          const existing = issuesByMeal.get(meal.key).mismatch.find(item => item.recipe === recipe);
          if (!existing) {
            issuesByMeal.get(meal.key).mismatch.push({
              recipe,
              detail: getProteinCategoryMismatch(recipe.category, recipe.food, meal.key)
            });
          }
        });
      const isOver = openedForComparison > required + 0.001;
      const isComplete = !isOver && (required <= 0 || openedForComparison + 0.001 >= required);
      const cellClass = isOver
        ? "meal-portion-over"
        : (isComplete ? "meal-portion-complete" : "meal-portion-pending");
      if (isOver) {
        issuesByMeal.get(meal.key).over.push({
          label: group.label,
          portion: openedForComparison - required
        });
      } else if (!isComplete) {
        issuesByMeal.get(meal.key).pending.push({
          label: group.label,
          portion: Math.max(required - openedForComparison, 0)
        });
      }

      return `
        <td class="${cellClass}" onclick="filterByMeal('${meal.name}')" title="${
          isOver
            ? `超過設計 ${formatPortion(openedForComparison - required)} 份`
            : (isComplete ? "已完成開立" : `尚缺 ${formatPortion(Math.max(required - openedForComparison, 0))} 份`)
        }">
          ${formatPortion(required)}
        </td>
      `;
    }).join("");

    return `
      <tr>
        <th scope="row">${group.label}</th>
        <td>${formatPortion(designPortion)}</td>
        ${mealCells}
      </tr>
    `;
  }).join("");

  container.innerHTML = `
    <div class="meal-guidance-wrap">
      <table class="meal-guidance-table">
        <thead>
          <tr>
            <th>食物大類</th>
            <th>設計份數</th>
            ${activeMeals.map(meal => `<th>${meal.name}</th>`).join("")}
          </tr>
        </thead>
        <tbody>
          ${rows || `<tr><td colspan="${activeMeals.length + 2}" class="meal-guidance-empty">尚未設定食物代換份數</td></tr>`}
        </tbody>
      </table>
      <div class="meal-guidance-note">灰色：該餐次已符合食物大類份數；淡紅色：尚未開立完成。點擊餐次欄位可篩選下方菜單。</div>
    </div>
  `;

  updateMenuMealFilters();

  const pendingSummaryEl = document.getElementById("mealPendingSummary");
  if (pendingSummaryEl) {
    const selectedMeal = document.getElementById("cboMealFilter")?.value;
    const selectedDefinition = activeMeals.find(meal => meal.name === selectedMeal);
    const issues = selectedDefinition ? issuesByMeal.get(selectedDefinition.key) : null;
    const pending = issues
      ? issues.pending
        .map(item => `${item.label}${formatPortion(item.portion)}份`)
        .join("、")
      : "";
    const over = issues
      ? issues.over
        .map(item => `${item.label}${formatPortion(item.portion)}份`)
        .join("、")
      : "";
    const mismatch = issues
      ? issues.mismatch
        .map(item => `「${item.recipe.food || "未命名食材"}」${item.detail}`)
        .join("；")
      : "";
    const messages = [];
    if (pending) messages.push(`<span class="meal-status-badge meal-status-pending">尚未開立：${pending}</span>`);
    if (over) messages.push(`<span class="meal-status-badge meal-status-over">超過設計：${over}</span>`);
    if (mismatch) messages.push(`<span class="meal-status-badge meal-status-mismatch">脂肪類型不符：${mismatch}</span>`);
    pendingSummaryEl.innerHTML = messages.join("");
    pendingSummaryEl.className = "meal-pending-toolbar-note";
    pendingSummaryEl.hidden = messages.length === 0;
  }
}

function getMenuFoodCategoryKey(category, foodName = "") {
  if (PROTEIN_EXCHANGE_CATEGORIES.includes(category)) return category;
  const normalized = normalizeFoodCategory(category);
  if (normalized === "乳品類") return "乳品類";
  if (normalized === "全穀雜糧") return "全穀雜糧";
  if (normalized === "低氮澱粉") return "低氮澱粉";
  if (normalized === "豆魚蛋肉") {
    return getProteinExchangeCategory(foodName, category) || getDesignedProteinCategories()[0] || "豆魚蛋肉";
  }
  if (normalized === "蔬菜類") return "蔬菜類";
  if (normalized === "水果類") return "水果類";
  if (normalized === "油脂與堅果種子") return "油脂與堅果種子";
  return normalized;
}

function getOverDesignedMenuCategories(mealName) {
  const meal = getActiveMealDefinitions().find(item => item.name === mealName);
  if (!meal) return new Set();

  const requiredByCategory = new Map();
  exchangesData.forEach(item => {
    const categoryKey = getMenuFoodCategoryKey(item.category);
    const required = Number(item[meal.key]) || 0;
    requiredByCategory.set(
      categoryKey,
      (requiredByCategory.get(categoryKey) || 0) + required
    );
  });

  const openedByCategory = new Map();
  menuRecipes
    .filter(recipe => recipe.meal === mealName)
    .forEach(recipe => {
      if (!String(recipe.food || "").trim()) return;
      const categoryKey = getMenuFoodCategoryKey(recipe.category, recipe.food);
      openedByCategory.set(
        categoryKey,
        (openedByCategory.get(categoryKey) || 0) + (Number(recipe.ex) || 0)
      );
    });

  const overDesigned = new Set();
  openedByCategory.forEach((opened, categoryKey) => {
    const required = requiredByCategory.get(categoryKey) || 0;
    if (PROTEIN_EXCHANGE_CATEGORIES.includes(categoryKey) && required <= 0) return;
    if (opened > required + 0.001) overDesigned.add(categoryKey);
  });
  return overDesigned;
}

function filterByMeal(mealName) {
  document.getElementById("cboMealFilter").value = mealName;
  renderMenuRecipes();
}

function renderMenuRecipes() {
  const filter = document.getElementById("cboMealFilter").value;
  const tbody = document.getElementById("menuRecipeTableBody");
  const dayRecipes = menuRecipes.filter(r => (r.day || 1) === currentMenuDay);
  const filtered = filter === "全部" ? dayRecipes : dayRecipes.filter(r => r.meal === filter);

  const activeMeals = getActiveMealDefinitions();
  const mealOptions = activeMeals.map(m => m.name);
  const overDesignedCategoriesByMeal = new Map(
    activeMeals.map(meal => [meal.name, getOverDesignedMenuCategories(meal.name)])
  );

  let totalEx = 0;
  let totalWeight = 0;
  let totalKcal = 0;
  let totalP = 0;
  let totalF = 0;
  let totalC = 0;
  const colorCountMap = {};

  tbody.innerHTML = filtered.map((r, i) => {
    const realIndex = menuRecipes.indexOf(r);
    const startsNewMealGroup = i > 0 && filtered[i - 1].meal !== r.meal;
    const fixedIngredient = getFixedIngredientOverride(r.food);
    if (fixedIngredient.category) r.category = fixedIngredient.category;
    const normalizedRecipeCategory = normalizeFoodCategory(r.category, r.food);
    const isNonPortionSeasoning = normalizedRecipeCategory === "調味" || normalizedRecipeCategory === "調味蔬菜";
    const mealDefinition = activeMeals.find(meal => meal.name === r.meal);
    const normalizedMenuCategory = getMenuFoodCategoryKey(r.category, r.food);
    const isOverDesigned = overDesignedCategoriesByMeal
      .get(r.meal)
      ?.has(normalizedMenuCategory);
    const proteinCategoryMismatch = getProteinCategoryMismatch(
      r.category,
      r.food,
      mealDefinition?.key
    );
    const categoryOptions = getFoodCategoryOptions(r.category);
    if (isNonPortionSeasoning) {
      r.category = normalizedRecipeCategory;
      r.ex = 0;
    }
    
    // AI 自動辨識顏色（隨食材名稱與類別自動精準推算）
    r.color = detectFoodColor(r.food, r.category);
    const colorClass = r.color ? r.color.replace("/", "\/") : "白色";

    // 依據生重克數比對食品成分資料庫 (每 100g 含量精確換算)
    const nutrient = calculateRecipeNutrients(r.food, r.category, r.rawWeight, r.ex, r.sampleName);
    r._calc = nutrient;

    const rowEx = isNonPortionSeasoning ? 0 : (Number(r.ex) || 0);
    const rowWeight = Number(r.rawWeight) || 0;
    totalEx += rowEx;
    totalWeight += rowWeight;
    totalKcal += nutrient.kcal;
    totalP += nutrient.protein;
    totalF += nutrient.fat;
    totalC += nutrient.carbs;

    if (r.color) {
      colorCountMap[r.color] = (colorCountMap[r.color] || 0) + 1;
    }

    const mealSelectHtml = `
      <select class="form-select" style="padding: 4px 6px; font-size: 13px; font-weight: 600;" onchange="updateRecipeMeal(${realIndex}, this.value)">
        ${mealOptions.map(m => `<option value="${m}" ${m === r.meal ? "selected" : ""}>${m}</option>`).join("")}
      </select>
    `;

    // 食材顏色：先辨識食材名稱，若無法辨識則空白
    const colorTagHtml = renderFoodColorTag(r.food, r.color);

    return `
      <tr id="recipeRow_${realIndex}" data-index="${realIndex}" class="${[
        startsNewMealGroup ? "meal-group-start" : "",
        isOverDesigned ? "recipe-row-over" : ""
      ].filter(Boolean).join(" ")}">
        <td class="col-meal-cell" style="min-width: 120px; width: 125px;">
          <div style="display: flex; align-items: center; gap: 4px;">
            <button type="button" class="btn btn-teal" style="padding: 2px 7px; font-size: 13px; line-height: 1.2; border-radius: 4px; flex-shrink: 0;" title="在下方新增一列餐次/菜名/食材" onclick="insertRecipeItemAfter(${realIndex})">➕</button>
            <div style="flex: 1; min-width: 75px;">${mealSelectHtml}</div>
          </div>
        </td>
        <td class="col-dish-cell" style="min-width: 140px; width: 160px;">
          <input type="text" class="form-input" style="width: 100%; min-width: 120px; padding: 5px 8px; font-size: 13px;" value="${r.dish || ""}" placeholder="輸入菜名" 
            oninput="updateDishName(${realIndex}, this.value)">
        </td>
        <td class="col-food-cell" style="min-width: 130px; width: 140px;">
          <input type="text" class="form-input" style="width: 100%; min-width: 110px; padding: 5px 8px; font-size: 13px; font-weight: 600;" value="${r.food || ""}" placeholder="輸入食材" 
            oninput="updateFoodName(${realIndex}, this.value)" onchange="updateFoodNameAndRender(${realIndex}, this.value)">
        </td>
        <td class="col-ex-cell val-red" style="min-width: 75px; width: 80px;">
          ${isNonPortionSeasoning
            ? `<span class="text-muted" title="調味料與調味蔬菜不計入食物代換份數">不計份數</span>`
            : `<input type="number" class="form-input" style="width: 100%; text-align: center; padding: 4px;" step="any" min="0.1" 
            value="${r.ex}" oninput="updateRecipeEx(${realIndex}, this.value)">`}
        </td>
        <td class="col-weight-cell" style="min-width: 85px; width: 90px;">
          ${(() => {
            const missingSeasoningWeight = normalizedRecipeCategory === "調味蔬菜" && String(r.food || "").trim() && !(Number(r.rawWeight) > 0);
            return `<input type="number" class="form-input${missingSeasoningWeight ? " weight-input-error" : ""}" style="width: 100%; text-align: center; padding: 4px;" step="1" min="1"
            value="${r.rawWeight}" placeholder="${missingSeasoningWeight ? "請輸入克數" : ""}" title="${missingSeasoningWeight ? "調味蔬菜請輸入克數" : ""}" oninput="updateRecipeRawWeight(${realIndex}, this.value)">
          <div class="weight-error-hint" style="display: ${missingSeasoningWeight ? "block" : "none"};">⚠ 請輸入克數</div>`;
          })()}
        </td>
        <td class="col-color-cell" style="min-width: 60px; width: 65px; max-width: 65px; text-align: center;">${colorTagHtml}</td>
        <td class="col-cat-cell${proteinCategoryMismatch ? " protein-category-mismatch" : ""}" style="min-width: 175px; width: 180px;">
          <select class="form-select" style="width: 100%; min-width: 95px; padding: 4px 6px; font-size: 13px; font-weight: 600; color: #0f766e; border-color: #99f6e4; background-color: #f0fdfa;" 
            onchange="updateRecipeCategory(${realIndex}, this.value)" title="${proteinCategoryMismatch ? `脂肪類型不符：${proteinCategoryMismatch}` : "可自由修改食物類別（若代換表無此食物會由 AI 自動辨識）"}">
            ${categoryOptions.map(option => `<option value="${option.value}" ${getRecipeCategoryOptionValue(r.category, categoryOptions) === option.value ? "selected" : ""}>${option.label}</option>`).join("")}
          </select>
          ${proteinCategoryMismatch ? `<div class="protein-category-warning">⚠ 類型不符</div>` : ""}
        </td>
        <td class="col-operation-cell" style="text-align: center;"><button class="btn btn-danger" style="padding: 4px 8px; font-size: 12px;" onclick="deleteRecipeItem(${realIndex})">✖ 刪除</button></td>
      </tr>
    `;
  }).join("");

  if (filtered.length === 0) {
    const currentMealName = document.getElementById("cboMealFilter").value;
    const targetMealText = currentMealName === "全部" ? "當前天數" : `【${currentMealName}】`;
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; padding: 32px 16px; background: #f8fafc; border-radius: 8px;">
          <div style="font-size: 15px; color: #64748b; margin-bottom: 12px;">
            📝 第 ${currentMenuDay} 天 ${targetMealText} 目前尚未開立任何食材
          </div>
          <button type="button" class="btn btn-teal" style="font-size: 14px; padding: 8px 18px; border-radius: 6px; box-shadow: 0 2px 6px rgba(13,148,136,0.25);" onclick="addNewRecipeItem()">
            ➕ 立即新增第一筆餐次與食材
          </button>
        </td>
      </tr>
    `;
  }

  // 更新表格 Footer 加總列
  const elEx = document.getElementById("recipeSumEx");
  const elWeight = document.getElementById("recipeSumWeight");
  const elKcal = document.getElementById("recipeSumCalories");
  const elP = document.getElementById("recipeSumProtein");
  const elF = document.getElementById("recipeSumFat");
  const elC = document.getElementById("recipeSumCarbs");
  const elColorSummary = document.getElementById("recipeColorSummary");

  if (elEx) elEx.innerText = totalEx.toFixed(1);
  if (elWeight) elWeight.innerText = `${Math.round(totalWeight)} g`;
  if (elKcal) elKcal.innerText = totalKcal.toFixed(1);
  if (elP) elP.innerText = `${totalP.toFixed(1)} g`;
  if (elF) elF.innerText = `${totalF.toFixed(1)} g`;
  if (elC) elC.innerText = `${totalC.toFixed(1)} g`;

  const distinctColors = Object.keys(colorCountMap);
  if (elColorSummary) {
    elColorSummary.innerText = distinctColors.length > 0 ? `${distinctColors.length} 種色彩` : "—";
  }

  // 更新下方卡片與熱量佔比
  const cardKcal = document.getElementById("cardRecipeTotalKcal");
  const cardP = document.getElementById("cardRecipeTotalProtein");
  const cardF = document.getElementById("cardRecipeTotalFat");
  const cardC = document.getElementById("cardRecipeTotalCarbs");
  const ratioDesc = document.getElementById("recipeNutrientRatioDesc");

  if (cardKcal) cardKcal.innerText = `${Math.round(totalKcal)} kcal`;
  if (cardP) cardP.innerText = `${totalP.toFixed(1)} g`;
  if (cardF) cardF.innerText = `${totalF.toFixed(1)} g`;
  if (cardC) cardC.innerText = `${totalC.toFixed(1)} g`;

  const macroKcal = (totalC * 4) + (totalP * 4) + (totalF * 9);
  if (ratioDesc) {
    if (macroKcal > 0) {
      const pctC = ((totalC * 4 / macroKcal) * 100).toFixed(1);
      const pctP = ((totalP * 4 / macroKcal) * 100).toFixed(1);
      const pctF = ((totalF * 9 / macroKcal) * 100).toFixed(1);
      ratioDesc.innerText = `三大營養素佔比（${filter}）：碳水化合物 ${pctC}% ｜ 蛋白質 ${pctP}% ｜ 脂肪 ${pctF}% （熱量加總共 ${Math.round(totalKcal)} kcal）`;
    } else {
      ratioDesc.innerText = `三大營養素熱量佔比：碳水化合物 0% ｜ 蛋白質 0% ｜ 脂肪 0%`;
    }
  }

  // 同步加總食品營養成分資料庫中所有的營養素（依菜單開立的所有食材克數進行加總）
  updateAllCompositionNutrientSummary();
  updateMealChipsBar();
  if (typeof updateSpotlightLiveHint === "function") updateSpotlightLiveHint();
}

/**
 * 依據菜單開立的食材(克數)進行加總，並將菜單食材逐一詳細列於營養成分資料庫介面中
 */
function updateAllCompositionNutrientSummary() {
  const dayRecipes = menuRecipes.filter(r => (r.day || 1) === currentMenuDay);

  // 餐次下拉選單：全部餐次（全日合計）或單一餐次；選項含啟用餐次與當日菜單實際出現的餐次
  const mealSelect = document.getElementById("cboCompositionMealFilter");
  let selectedMeal = mealSelect ? mealSelect.value : "全部";
  if (mealSelect) {
    const mealOrder = ["早餐", "早點", "午餐", "午點", "晚餐", "晚點"];
    const optionMeals = mealOrder.filter(name =>
      getActiveMealDefinitions().some(m => m.name === name) ||
      dayRecipes.some(r => r.meal === name)
    );
    dayRecipes.forEach(r => {
      if (r.meal && !optionMeals.includes(r.meal)) optionMeals.push(r.meal);
    });
    const optionsHtml = `<option value="全部">全部餐次（全日合計）</option>` +
      optionMeals.map(name => `<option value="${name}">${name}</option>`).join("");
    if (mealSelect.innerHTML !== optionsHtml) mealSelect.innerHTML = optionsHtml;
    if (selectedMeal !== "全部" && !optionMeals.includes(selectedMeal)) selectedMeal = "全部";
    mealSelect.value = selectedMeal;
  }
  const isAllMeals = !selectedMeal || selectedMeal === "全部";
  const filteredRecipes = isAllMeals ? dayRecipes : dayRecipes.filter(r => r.meal === selectedMeal);

  const sum = {
    count: filteredRecipes.length,
    kcal: 0,
    protein: 0,
    fat: 0,
    saturatedFat: 0,
    carbs: 0,
    fiber: 0,
    sugars: 0,
    water: 0,
    na: 0,
    k: 0,
    ca: 0,
    mg: 0,
    fe: 0,
    zn: 0,
    p: 0,
    cholesterol: 0,
    vitA: 0,
    vitD: 0,
    vitE: 0,
    vitK: 0,
    vitC: 0,
    vitB1: 0,
    vitB2: 0,
    niacin: 0,
    vitB6: 0,
    vitB12: 0,
    folate: 0
  };
  // DRIs 為每日參考攝取量，永遠以全日合計評估，不受餐次篩選影響
  const fullDaySum = { ...sum, count: dayRecipes.length };

  const rowsHtml = dayRecipes.map((r) => {
    const realIdx = menuRecipes.indexOf(r);
    const nut = calculateRecipeNutrients(r.food, r.category, r.rawWeight, r.ex, r.sampleName);
    Object.keys(fullDaySum).forEach(key => {
      if (key !== "count") fullDaySum[key] += (nut[key] || 0);
    });
    if (!isAllMeals && r.meal !== selectedMeal) return "";
    sum.kcal += (nut.kcal || 0);
    sum.protein += (nut.protein || 0);
    sum.fat += (nut.fat || 0);
    sum.saturatedFat += (nut.saturatedFat || 0);
    sum.carbs += (nut.carbs || 0);
    sum.fiber += (nut.fiber || 0);
    sum.sugars += (nut.sugars || 0);
    sum.water += (nut.water || 0);
    sum.na += (nut.na || 0);
    sum.k += (nut.k || 0);
    sum.ca += (nut.ca || 0);
    sum.mg += (nut.mg || 0);
    sum.fe += (nut.fe || 0);
    sum.zn += (nut.zn || 0);
    sum.p += (nut.p || 0);
    sum.cholesterol += (nut.cholesterol || 0);
    sum.vitA += (nut.vitA || 0);
    sum.vitD += (nut.vitD || 0);
    sum.vitE += (nut.vitE || 0);
    sum.vitK += (nut.vitK || 0);
    sum.vitC += (nut.vitC || 0);
    sum.vitB1 += (nut.vitB1 || 0);
    sum.vitB2 += (nut.vitB2 || 0);
    sum.niacin += (nut.niacin || 0);
    sum.vitB6 += (nut.vitB6 || 0);
    sum.vitB12 += (nut.vitB12 || 0);
    sum.folate += (nut.folate || 0);

    return `
            <tr>
        <td class="sticky-col col-meal"><span class="badge" style="background: #e0f2fe; color: #0284c7; padding: 2px 8px; font-size: 11px;">${r.meal}</span></td>
        <td class="sticky-col col-dish"><strong>${r.dish || "—"}</strong></td>
        <td class="sticky-col col-food"><strong style="color: #0f766e;">${r.food}</strong></td>
        <td>
          <div style="display: flex; align-items: center; gap: 6px;">
            <span class="badge" style="background: ${r.sampleName ? '#ecfdf5' : '#f1f5f9'}; color: ${r.sampleName ? '#047857' : '#334155'}; border: 1px solid ${r.sampleName ? '#6ee7b7' : '#cbd5e1'}; font-size: 11px; padding: 2px 6px; white-space: nowrap;" title="${r.sampleName ? '使用者指定選用樣品' : '系統自動智慧比對'}">
              ${r.sampleName ? '🎯 ' : '📖 '}${nut.matchedName || '食物代換估算'}
            </span>
            <button type="button" class="btn btn-outline" style="padding: 1px 7px; font-size: 11px; border-radius: 4px; white-space: nowrap;" onclick="openSampleSelectorModal(${realIdx})" title="搜尋並選取不同的樣品">🔍 選取</button>
          </div>
        </td>
        ${(normalizeFoodCategory(r.category, r.food) === "調味蔬菜" && String(r.food || "").trim() && !(Number(r.rawWeight) > 0))
          ? `<td class="weight-cell-error" title="調味蔬菜請輸入克數">⚠ 請輸入克數</td>`
          : `<td style="text-align: right; font-weight: 600;">${(r.rawWeight === "" || r.rawWeight === null || r.rawWeight === undefined) ? "—" : r.rawWeight}</td>`}
        <td style="text-align: right;" class="val-red font-bold">${Math.round(nut.kcal)}</td>
        <td style="text-align: right;">${nut.water ? nut.water.toFixed(1) : 0}</td>
        <td style="text-align: right;" class="val-green font-bold">${nut.protein.toFixed(1)}</td>
        <td style="text-align: right;" class="val-orange font-bold">${nut.fat.toFixed(1)}</td>
        <td style="text-align: right;">${nut.saturatedFat ? nut.saturatedFat.toFixed(1) : 0}</td>
        <td style="text-align: right;" class="val-blue font-bold">${nut.carbs.toFixed(1)}</td>
        <td style="text-align: right;">${nut.fiber ? nut.fiber.toFixed(1) : 0}</td>
        <td style="text-align: right;">${nut.sugars ? nut.sugars.toFixed(1) : 0}</td>
        <td style="text-align: right;">${nut.na ? nut.na.toFixed(1) : 0}</td>
        <td style="text-align: right;">${nut.k ? nut.k.toFixed(1) : 0}</td>
        <td style="text-align: right;">${nut.ca ? nut.ca.toFixed(1) : 0}</td>
        <td style="text-align: right;">${nut.mg ? nut.mg.toFixed(1) : 0}</td>
        <td style="text-align: right;">${nut.fe ? nut.fe.toFixed(1) : 0}</td>
        <td style="text-align: right;">${nut.zn ? nut.zn.toFixed(1) : 0}</td>
        <td style="text-align: right;">${nut.p ? nut.p.toFixed(1) : 0}</td>
        <td style="text-align: right;">${nut.vitA ? nut.vitA.toFixed(1) : 0}</td>
        <td style="text-align: right;">${nut.vitD ? nut.vitD.toFixed(2) : 0}</td>
        <td style="text-align: right;">${nut.vitE ? nut.vitE.toFixed(2) : 0}</td>
        <td style="text-align: right;">${nut.vitK ? nut.vitK.toFixed(1) : 0}</td>
        <td style="text-align: right;">${nut.vitB1 ? nut.vitB1.toFixed(3) : 0}</td>
        <td style="text-align: right;">${nut.vitB2 ? nut.vitB2.toFixed(3) : 0}</td>
        <td style="text-align: right;">${nut.niacin ? nut.niacin.toFixed(2) : 0}</td>
        <td style="text-align: right;">${nut.vitB6 ? nut.vitB6.toFixed(3) : 0}</td>
        <td style="text-align: right;">${nut.vitB12 ? nut.vitB12.toFixed(2) : 0}</td>
        <td style="text-align: right;">${nut.folate ? nut.folate.toFixed(1) : 0}</td>
        <td style="text-align: right;">${nut.vitC ? nut.vitC.toFixed(1) : 0}</td>
        <td style="text-align: right;">${nut.cholesterol ? nut.cholesterol.toFixed(1) : 0}</td>
      </tr>
    `;
  }).join("");

  const menuTableBody = document.getElementById("menuCompositionItemsBody");
  if (menuTableBody) {
    menuTableBody.innerHTML = rowsHtml || `<tr><td colspan="32" style="text-align:center;color:#94a3b8;padding:16px;">${isAllMeals ? "目前菜單尚未開立食材" : `「${selectedMeal}」尚未開立食材`}</td></tr>`;
  }

  const setVal = (id, val, unit = "") => {
    const el = document.getElementById(id);
    if (el) el.innerText = `${val.toFixed(1)} ${unit}`.trim();
  };

  const elStats = document.getElementById("lblCompMenuStats");
  if (elStats) elStats.innerText = isAllMeals
    ? `全日共 ${sum.count} 項食材`
    : `${selectedMeal}共 ${sum.count} 項食材（全日 ${dayRecipes.length} 項）`;

  const elKcal = document.getElementById("sumCompKcal");
  if (elKcal) elKcal.innerText = `${Math.round(sum.kcal)} kcal`;
  setVal("sumCompProtein", sum.protein, "g");
  setVal("sumCompFat", sum.fat, "g");
  setVal("sumCompSatFat", sum.saturatedFat, "g");
  setVal("sumCompCarbs", sum.carbs, "g");
  setVal("sumCompFiber", sum.fiber, "g");
  setVal("sumCompSugars", sum.sugars, "g");
  setVal("sumCompWater", sum.water, "g");
  setVal("sumCompNa", sum.na, "mg");
  setVal("sumCompK", sum.k, "mg");
  setVal("sumCompCa", sum.ca, "mg");
  setVal("sumCompMg", sum.mg, "mg");
  setVal("sumCompFe", sum.fe, "mg");
  setVal("sumCompZn", sum.zn, "mg");
  setVal("sumCompP", sum.p, "mg");
  setVal("sumCompCholesterol", sum.cholesterol, "mg");
  setVal("sumCompVitA", sum.vitA, "μg RE");
  setVal("sumCompVitD", sum.vitD, "μg");
  setVal("sumCompVitE", sum.vitE, "mg");
  setVal("sumCompVitK", sum.vitK, "μg");
  setVal("sumCompVitC", sum.vitC, "mg");
  setVal("sumCompVitB1", sum.vitB1, "mg");
  setVal("sumCompVitB2", sum.vitB2, "mg");
  setVal("sumCompNiacin", sum.niacin, "mg");
  setVal("sumCompVitB6", sum.vitB6, "mg");
  setVal("sumCompVitB12", sum.vitB12, "μg");
  setVal("sumCompFolate", sum.folate, "μg");

  // 評估國人膳食營養素參考攝取量 (DRIs 第九版草案) 是否符合（以全日合計評估）
  renderDriCompliance(fullDaySum);
}

/**
 * 智慧比對衛福部食品成分資料庫 (2025版，共2,214項)，依據生重克數精確換算完整營養素
 */

/**
 * 食物代換表智慧對應核心引擎 (當食物代換表中有此食物名稱時，自動匹配 1份(Ex)對應之生重克數)
 * 水果類、油脂及堅果種子類嚴格以「可食量」為生重標準（非採購毛重）
 */
function findOfficialFoodExchangeItem(foodName, category = "") {
  if (typeof FOOD_EXCHANGE_DB === "undefined" || !Array.isArray(FOOD_EXCHANGE_DB)) return null;
  const n = (foodName || "").trim().toLowerCase();
  if (!n) return null;

  // 常見別名快速精準映射
  const SPECIAL_ALIASES = {
    "空心菜": "空心菜",
    "香蕉": "香蕉",
    "牛奶": "低脂奶",
    "全脂牛奶": "全脂奶",
    "低脂牛奶": "低脂奶",
    "脫脂牛奶": "脫脂奶",
    "低脂奶": "低脂奶",
    "全脂奶": "全脂奶",
    "脫脂奶": "脫脂奶",
    "低脂鮮乳": "低脂奶",
    "全脂鮮乳": "全脂奶",
    "脫脂鮮乳": "脫脂奶",
    "鮮乳": "低脂奶",
    "鮮奶": "低脂奶",
    "保久乳": "低脂奶",
    "玉米": "玉米、玉米粒",
    "甜玉米": "玉米、玉米粒",
    "黃玉米": "玉米、玉米粒",
    "玉米粒": "玉米、玉米粒",
    "紫米": "米、黑米、小米、糯米",
    "黑米": "米、黑米、小米、糯米",
    "糙米": "糙米、什穀米、胚芽米",
    "白米": "米、黑米、小米、糯米",
    "米飯": "飯 (白飯、糙米飯)",
    "白飯": "飯 (白飯、糙米飯)",
    "豆腐": "傳統豆腐",
    "板豆腐": "傳統豆腐",
    "嫩豆腐": "嫩豆腐",
    "雞肉": "雞里肉、雞胸肉",
    "雞胸肉": "雞里肉、雞胸肉",
    "雞腿肉": "雞腿 (去皮)",
    "去皮雞腿肉": "雞腿 (去皮)",
    "去骨雞腿肉": "雞腿 (去皮)",
    "里肌肉": "豬里肌肉",
    "地瓜": "蕃薯 (地瓜)",
    "馬鈴薯": "馬鈴薯 (洋芋)",
    "芋頭": "芋頭",
    "紅豆": "紅豆、綠豆、花豆、黑豆",
    "綠豆": "紅豆、綠豆、花豆、黑豆",
    "花生": "各式花生仁",
    "油": "大豆油、玉米油、花生油、葵花油、麻油、橄欖油、芥花油",
    "植物油": "大豆油、玉米油、花生油、葵花油、麻油、橄欖油、芥花油",
    "蛤蠣": "文蛤",
    "蛤蜊": "文蛤",
    "文蛤": "文蛤"
  };

  if (SPECIAL_ALIASES[n]) {
    const targetName = SPECIAL_ALIASES[n];
    const found = FOOD_EXCHANGE_DB.find(it => it.foodName === targetName || it.foodName.includes(targetName));
    if (found) return found;
  }

  // 1. 完全相同
  let match = FOOD_EXCHANGE_DB.find(it => it.foodName.toLowerCase() === n);
  if (match) return match;

  // 2. 別名符合 (以頓號、斜線、逗號或括號分割)
  match = FOOD_EXCHANGE_DB.find(it => {
    const parts = it.foodName.replace(/、|\/|，/g, ",").replace(/[()（）]/g, ",").split(",").map(p => p.trim().toLowerCase()).filter(Boolean);
    return parts.includes(n);
  });
  if (match) return match;

  // 3. 包含比對 (若有指定類別則優先同類別)
  const candidates = FOOD_EXCHANGE_DB.filter(it => it.foodName.toLowerCase().includes(n) || n.includes(it.foodName.toLowerCase()));
  if (candidates.length > 0) {
    if (category) {
      const cClean = category.replace(/類/g, "").trim();
      const inCat = candidates.find(it => it.category.includes(cClean) || cClean.includes(it.category.replace(/類/g, "").trim()));
      if (inCat) return inCat;
    }
    return candidates[0];
  }

  return null;
}

function calculateRecipeNutrients(foodName, category, rawWeight, ex, customSampleName = null) {
  const weight = Number(rawWeight) || 0;
  const portions = Number(ex) || 1;
  const name = (foodName || "").trim();

  if (!name && weight <= 0) {
    return {
      kcal: 0, protein: 0, fat: 0, saturatedFat: 0, carbs: 0,
      fiber: 0, sugars: 0, water: 0, na: 0, k: 0, ca: 0, mg: 0,
      fe: 0, zn: 0, p: 0, cholesterol: 0,
      vitA: 0, vitD: 0, vitE: 0, vitK: 0, vitC: 0,
      vitB1: 0, vitB2: 0, niacin: 0, vitB6: 0, vitB12: 0, folate: 0,
      matchedName: ""
    };
  }

  // 1. 優先精準 / 模糊比對 2025版食品成分資料庫 (每 100g 含量)
  if (typeof FOOD_COMPOSITION_2025 !== "undefined" && Array.isArray(FOOD_COMPOSITION_2025) && FOOD_COMPOSITION_2025.length > 0) {
    let matched = null;
    // 1. 若使用者主動指定選取資料庫樣品名稱，最優先使用指定樣品
    if (customSampleName) {
      matched = FOOD_COMPOSITION_2025.find(it => it.Name === customSampleName);
    }

    // 2. 常見日常食材精準官方樣品對應表 (避免如豆腐比對成俗名含芙蓉豆腐的蒸蛋)
    const COMMON_FOOD_SAMPLE_DEFAULTS = {
      "豆腐": "傳統豆腐",
      "板豆腐": "傳統豆腐",
      "嫩豆腐": "嫩豆腐",
      "百頁豆腐": "百頁豆腐",
      "油豆腐": "小三角油豆腐",
      "豆皮": "豆腐皮",
      "高麗菜": "甘藍平均值",
      "香蕉": "北蕉平均值",
      "牛奶": "高脂鮮乳",
      "燕麥": "燕麥",
      "胡蘿蔔": "胡蘿蔔平均值",
      "雞胸肉": "去皮清肉(土雞)",
      "菠菜": "菠菜",
      "番茄": "牛番茄",
      "紫米": "黑秈糯糙米",
      "白飯": "白飯",
      "雞蛋": "雞蛋平均值",
      "蛋": "雞蛋平均值",
      "豬肉": "豬後腿肉",
      "牛肉": "牛肉火鍋片平均值",
      // 鹽類: 資料庫原無一般食鹽,「鹽」會誤配鴨熟鹹蛋(薄鹽)、「鹽巴」配不到變鈉0,故明確對應
      "鹽": "食鹽",
      "鹽巴": "食鹽",
      "食鹽": "食鹽",
      "精鹽": "食鹽",
      "碘鹽": "食鹽",
      "海鹽": "食鹽",
      "粗鹽": "食鹽",
      "桌鹽": "食鹽",
      "玫瑰鹽": "岩鹽",
      "減鈉鹽": "低鈉鹽",
      // 蒜頭是大蒜的俗名,不可誤配蒜頭酥
      "蒜頭": "大蒜",
      "大蒜頭": "大蒜",
      "蒜瓣": "大蒜",
      "蒜球": "大蒜",
      // 雞腿肉配不到樣品會掉進估算值,明確對應去皮去骨雞腿
      "雞腿肉": "去皮去骨雞腿(肉雞)",
      "去皮雞腿肉": "去皮去骨雞腿(肉雞)",
      "去骨雞腿肉": "去皮去骨雞腿(肉雞)",
      // 「油」會誤配油炸脫水甘藷,明確對應大豆油(100%大豆沙拉油)
      "油": "大豆油",
      "食用油": "大豆油",
      "沙拉油": "大豆油",
      "大豆沙拉油": "大豆油",
      "植物油": "大豆油",
      // 2026-12-24 全掃錯配修正: 以下常用名原本誤配同名異物或配不到掉進代換估算
      "排骨": "豬肩胛排",
      "雞肉": "去皮清肉平均值",
      "鴨肉": "櫻桃鴨胸肉片",
      "糖": "方糖",
      "砂糖": "方糖",
      "奶油": "奶油(固態,加鹽)",
      "麻油": "黑芝麻油",
      "胡椒": "黑胡椒粉",
      "蛋黃": "雞蛋黃平均值",
      "黑豆": "青仁黑豆",
      "韭菜": "韮菜",
      "醋": "米醋",
      "米粉": "細米粉",
      "火腿": "切片火腿(豬肉)",
      "肉鬆": "豬肉酥",
      "杏仁": "甘扁桃仁(熟)",
      "麵包": "土司",
      "吐司": "土司",
      "白米": "稉米平均值",
      "蛤蜊": "文蛤",
      "豆腐乳": "麻油辣腐乳"
    };

    if (!matched && COMMON_FOOD_SAMPLE_DEFAULTS[name]) {
      const defaultSample = COMMON_FOOD_SAMPLE_DEFAULTS[name];
      matched = FOOD_COMPOSITION_2025.find(it => it.Name === defaultSample);
    }

    // 3. 樣品名稱完全吻合
    if (!matched) {
      matched = FOOD_COMPOSITION_2025.find(it => it.Name === name);
    }

    // 4. 俗名完全吻合單詞 (須優先於名稱包含比對,否則「蒜頭」會先誤配「蒜頭酥」而非俗名為蒜頭的「大蒜」)
    if (!matched) {
      matched = FOOD_COMPOSITION_2025.find(it => it.CommonName && it.CommonName.split(",").some(c => c.trim() === name));
    }

    // 5. 樣品名稱開頭吻合或包含
    if (!matched) {
      matched = FOOD_COMPOSITION_2025.find(it => it.Name.startsWith(name) || it.Name.includes(name));
    }

    // 6. 俗名包含或反向包含
    if (!matched) {
      matched = FOOD_COMPOSITION_2025.find(it => it.CommonName && it.CommonName.includes(name));
    }
    if (!matched) {
      matched = FOOD_COMPOSITION_2025.find(it => name.includes(it.Name));
    }

    if (matched) {
      // 生重空白/0 時不自動代入營養成分 (不假設 100g),僅顯示配對樣品名稱
      const factor = weight > 0 ? weight / 100.0 : 0;
      return {
        kcal: (matched.Calories || 0) * factor,
        protein: (matched.Protein || 0) * factor,
        fat: (matched.Fat || 0) * factor,
        saturatedFat: (matched.SaturatedFat || 0) * factor,
        carbs: (matched.Carbs || 0) * factor,
        fiber: (matched.DietaryFiber || 0) * factor,
        sugars: (matched.Sugars || 0) * factor,
        water: (matched.Water || 0) * factor,
        na: (matched.Sodium || 0) * factor,
        k: (matched.Potassium || 0) * factor,
        ca: (matched.Calcium || 0) * factor,
        mg: (matched.Magnesium || 0) * factor,
        fe: (matched.Iron || 0) * factor,
        zn: (matched.Zinc || 0) * factor,
        p: (matched.Phosphorus || 0) * factor,
        cholesterol: (matched.Cholesterol || 0) * factor,
        vitA: (matched.VitaminA_RE || 0) * factor,
        vitD: (matched.VitaminD_ug || 0) * factor,
        vitE: (matched.VitaminE_mg || 0) * factor,
        vitK: (matched.VitaminK1_ug || 0) * factor,
        vitC: (matched.VitaminC || 0) * factor,
        vitB1: (matched.VitaminB1 || 0) * factor,
        vitB2: (matched.VitaminB2 || 0) * factor,
        niacin: (matched.Niacin || 0) * factor,
        vitB6: (matched.VitaminB6 || 0) * factor,
        vitB12: (matched.VitaminB12 || 0) * factor,
        folate: (matched.Folate || 0) * factor,
        matchedName: matched.Name
      };
    }
  }

  // 2. 次要比對：衛福部 261 項食物代換表
  if (typeof FOOD_EXCHANGE_DB !== "undefined" && Array.isArray(FOOD_EXCHANGE_DB)) {
    let matchedEx = FOOD_EXCHANGE_DB.find(it => it.foodName === name || name.includes(it.foodName) || it.foodName.includes(name));
    if (matchedEx) {
      const factor = (weight > 0 && matchedEx.rawWeight > 0)
        ? (weight / matchedEx.rawWeight)
        : 0;
      const f = (matchedEx.fat || 0) * factor;
      return {
        kcal: (matchedEx.calories || 0) * factor,
        protein: (matchedEx.protein || 0) * factor,
        fat: f,
        saturatedFat: Number((f * 0.3).toFixed(1)),
        carbs: (matchedEx.carbs || 0) * factor,
        fiber: Number(((category === "蔬菜類" || (category && category.includes("水果")) ? 2 : 1) * factor).toFixed(1)),
        sugars: 0,
        water: Number((weight > 0 ? weight * 0.8 : 0).toFixed(1)),
        na: 0, k: 0, ca: 0, mg: 0, fe: 0, zn: 0, p: 0, cholesterol: 0,
        matchedName: `${matchedEx.foodName} (食物代換)`
      };
    }
  }

  // 3. 通用標準代換大類估算 (保底機制)
  const catDefaults = {
    "全脂奶": { kcal: 150, p: 8, f: 8, c: 12 },
    "低脂奶": { kcal: 120, p: 8, f: 4, c: 12 },
    "脫脂奶": { kcal: 80, p: 8, f: 0, c: 12 },
    "米食類": { kcal: 70, p: 2, f: 0, c: 15 },
    "麵食類": { kcal: 70, p: 2, f: 0, c: 15 },
    "全穀雜糧": { kcal: 70, p: 2, f: 0, c: 15 },
    "穀物類": { kcal: 70, p: 2, f: 0, c: 15 },
    "豆魚蛋肉(低脂)": { kcal: 55, p: 7, f: 3, c: 0 },
    "豆魚蛋肉(中脂)": { kcal: 75, p: 7, f: 5, c: 0 },
    "豆魚蛋肉(高脂)": { kcal: 120, p: 7, f: 10, c: 0 },
    "豆魚蛋肉": { kcal: 75, p: 7, f: 5, c: 0 },
    "蔬菜類": { kcal: 25, p: 1, f: 0, c: 5 },
    "水果類": { kcal: 60, p: 0, f: 0, c: 15 },
    "油脂類": { kcal: 45, p: 0, f: 5, c: 0 },
    "堅果種子類": { kcal: 45, p: 0, f: 5, c: 0 }
  };

  // 生重空白時不自動代入估算營養成分
  if (weight <= 0) {
    return {
      kcal: 0, protein: 0, fat: 0, saturatedFat: 0, carbs: 0,
      fiber: 0, sugars: 0, water: 0, na: 0, k: 0, ca: 0, mg: 0,
      fe: 0, zn: 0, p: 0, cholesterol: 0,
      vitA: 0, vitD: 0, vitE: 0, vitK: 0, vitC: 0,
      vitB1: 0, vitB2: 0, niacin: 0, vitB6: 0, vitB12: 0, folate: 0,
      matchedName: ""
    };
  }
  const def = catDefaults[category] || { kcal: 50, p: 2, f: 1, c: 8 };
  return {
    kcal: def.kcal * portions,
    protein: def.p * portions,
    fat: def.f * portions,
    saturatedFat: Number(((def.f || 0) * 0.3 * portions).toFixed(1)),
    carbs: def.c * portions,
    fiber: Number(((category === "蔬菜類" || (category && category.includes("水果")) ? 2 : 1) * portions).toFixed(1)),
    sugars: 0,
    water: Number((weight * 0.8).toFixed(1)),
    na: 0, k: 0, ca: 0, mg: 0, fe: 0, zn: 0, p: 0, cholesterol: 0,
    matchedName: ""
  };
}


/**
 * 局部更新菜單即時總結卡片與四大營養素佔比（不重繪整張輸入表，輸入極致流暢）
 */
function updateMenuSummaryCards() {
  const filter = document.getElementById("cboMealFilter").value;
  const dayRecipes = menuRecipes.filter(r => (r.day || 1) === currentMenuDay);
  const filtered = filter === "全部" ? dayRecipes : dayRecipes.filter(r => r.meal === filter);

  let totalEx = 0;
  let totalWeight = 0;
  let totalKcal = 0;
  let totalP = 0;
  let totalF = 0;
  let totalC = 0;
  const colorCountMap = {};

  filtered.forEach(r => {
    const nut = calculateRecipeNutrients(r.food, r.category, r.rawWeight, r.ex, r.sampleName);
    r._calc = nut;
    totalEx += Number(r.ex) || 0;
    totalWeight += Number(r.rawWeight) || 0;
    totalKcal += nut.kcal || 0;
    totalP += nut.protein || 0;
    totalF += nut.fat || 0;
    totalC += nut.carbs || 0;
    if (r.color) colorCountMap[r.color] = (colorCountMap[r.color] || 0) + 1;
  });

  const cardKcal = document.getElementById("cardRecipeTotalKcal");
  const cardP = document.getElementById("cardRecipeTotalProtein");
  const cardF = document.getElementById("cardRecipeTotalFat");
  const cardC = document.getElementById("cardRecipeTotalCarbs");
  const ratioDesc = document.getElementById("recipeNutrientRatioDesc");

  if (cardKcal) cardKcal.innerText = `${Math.round(totalKcal)} kcal`;
  if (cardP) cardP.innerText = `${totalP.toFixed(1)} g`;
  if (cardF) cardF.innerText = `${totalF.toFixed(1)} g`;
  if (cardC) cardC.innerText = `${totalC.toFixed(1)} g`;

  if (ratioDesc) {
    const macroKcal = (totalC * 4) + (totalP * 4) + (totalF * 9);
    if (macroKcal > 0) {
      const pctC = ((totalC * 4 / macroKcal) * 100).toFixed(1);
      const pctP = ((totalP * 4 / macroKcal) * 100).toFixed(1);
      const pctF = ((totalF * 9 / macroKcal) * 100).toFixed(1);
      ratioDesc.innerText = `三大營養素佔比（${filter}）：碳水化合物 ${pctC}% ｜ 蛋白質 ${pctP}% ｜ 脂肪 ${pctF}% （熱量加總共 ${Math.round(totalKcal)} kcal）`;
    } else {
      ratioDesc.innerText = `三大營養素熱量佔比：碳水化合物 0% ｜ 蛋白質 0% ｜ 脂肪 0%`;
    }
  }

  // 同步更新菜單表格 Footer 加總列
  const elEx = document.getElementById("recipeSumEx");
  const elWeight = document.getElementById("recipeSumWeight");
  if (elEx) elEx.innerText = totalEx.toFixed(1);
  if (elWeight) elWeight.innerText = `${Math.round(totalWeight)} g`;

  updateMealChipsBar();
  if (typeof updateSpotlightLiveHint === "function") updateSpotlightLiveHint();
}

function updateRecipeMeal(index, val) {
  if (menuRecipes[index]) {
    menuRecipes[index].meal = val;
    sortMenuRecipesByMealOrder();
    renderMenuRecipes();
    updateMealChipsBar();
    updateAllCompositionNutrientSummary();
  }
}

function updateDishName(index, val) {
  if (menuRecipes[index]) menuRecipes[index].dish = val;
}

const LOW_NITROGEN_STARCH_KEYWORDS = [
  "冬粉", "粉絲", "粉條", "粉圓", "珍珠", "西谷米", "西米露",
  "澄粉", "太白粉", "地瓜粉", "樹薯粉", "木薯粉", "玉米粉",
  "馬鈴薯粉", "蓮藕粉", "藕粉", "葛粉", "蕨餅", "涼粉", "粉皮",
  "低氮", "低蛋白米", "低蛋白麵", "低蛋白澱粉"
];

function isLowNitrogenStarchDesigned() {
  return exchangesData.some(item => item.category === "低氮澱粉" && Number(item.ex) > 0);
}

function isLowNitrogenStarchFood(foodName) {
  const n = String(foodName || "").trim().toLowerCase();
  if (!n) return false;
  return LOW_NITROGEN_STARCH_KEYWORDS.some(kw => n.includes(kw));
}

function resolveRecipeCategoryWithLowNitrogen(foodName, fallbackCategory) {
  if (isLowNitrogenStarchDesigned() && isLowNitrogenStarchFood(foodName)) {
    return "低氮澱粉";
  }
  return fallbackCategory;
}

function applyFoodNameAutoDetection(recipe, val) {
  recipe.food = val;
  const fixedIngredient = getFixedIngredientOverride(val);
  const seasoningCategory = getSeasoningCategory(val);
  const matchedEx = findOfficialFoodExchangeItem(val, recipe.category);

  if (fixedIngredient.category) {
    recipe.category = fixedIngredient.category;
    if (fixedIngredient.rawWeight > 0) {
      const exVal = Number(recipe.ex) || 1;
      recipe.rawWeight = Math.round(fixedIngredient.rawWeight * exVal * 10) / 10;
    }
  } else if (seasoningCategory) {
    recipe.category = seasoningCategory;
    recipe.ex = 0;
    recipe.rawWeight = "";
  } else if (matchedEx && matchedEx.category) {
    const resolvedCategory = getProteinExchangeCategory(val, matchedEx.category) || normalizeFoodCategory(matchedEx.category, val);
    recipe.category = resolveRecipeCategoryWithLowNitrogen(val, resolvedCategory);
    if (matchedEx.rawWeight > 0) {
      const exVal = Number(recipe.ex) || 1;
      recipe.rawWeight = Math.round(matchedEx.rawWeight * exVal * 10) / 10;
    }
  } else if (isLowNitrogenStarchDesigned() && isLowNitrogenStarchFood(val)) {
    recipe.category = "低氮澱粉";
    if (!recipe.rawWeight || recipe.rawWeight <= 0) {
      const exVal = Number(recipe.ex) || 1;
      recipe.rawWeight = 15 * exVal;
    }
  } else {
    const aiCat = detectFoodCategory(val);
    if (aiCat && (!recipe.category || recipe.category === "自訂食材")) {
      recipe.category = normalizeFoodCategory(aiCat);
    }
  }

  recipe.color = detectFoodColor(val, recipe.category);
}

function updateFoodName(index, val) {
  if (menuRecipes[index]) {
    applyFoodNameAutoDetection(menuRecipes[index], val);

    // 即時精準同步該列 DOM (使用 id="recipeRow_${index}")
    const row = document.getElementById(`recipeRow_${index}`) || document.querySelectorAll("#menuRecipeTableBody tr")[index];
    if (row) {
      const weightInput = row.querySelector(".col-weight-cell input");
      if (weightInput && menuRecipes[index].rawWeight !== undefined) {
        weightInput.value = menuRecipes[index].rawWeight;
      }
      const exInput = row.querySelector(".col-ex-cell input");
      if (exInput && menuRecipes[index].ex !== undefined) {
        exInput.value = menuRecipes[index].ex;
      }
      const catSelect = row.querySelector(".col-cat-cell select");
      if (catSelect) {
        const categoryOptions = getFoodCategoryOptions();
        catSelect.value = getRecipeCategoryOptionValue(menuRecipes[index].category, categoryOptions);
      }
      const colorCell = row.querySelector(".col-color-cell");
      if (colorCell) {
        colorCell.innerHTML = renderFoodColorTag(menuRecipes[index].food, menuRecipes[index].color);
      }
    }
    refreshSeasoningWeightWarning(index);

    updateMenuSummaryCards();
    updateAllCompositionNutrientSummary();
  }
}

function updateFoodNameAndRender(index, val) {
  if (menuRecipes[index]) {
    applyFoodNameAutoDetection(menuRecipes[index], val);
    renderMenuRecipes();
  }
}

function updateRecipeEx(index, val) {
  const num = parseFloat(val);
  if (menuRecipes[index] && Number.isFinite(num) && num > 0) {
    menuRecipes[index].ex = num;
    
    // 當食物代換表中有此食物名稱時，輸入份數 (EX) 會自動連動顯示後面生重克數
    // 例如：空心菜 0.5 EX => 50g；玉米 (1 EX = 85g) 2 EX => 170g；低脂牛奶 (1 EX = 240g) 0.5 EX => 120g
    const matchedEx = findOfficialFoodExchangeItem(menuRecipes[index].food, menuRecipes[index].category);
    if (matchedEx && matchedEx.rawWeight > 0) {
      const calcWeight = Math.round(matchedEx.rawWeight * num * 10) / 10;
      menuRecipes[index].rawWeight = calcWeight;
      
      const row = document.getElementById(`recipeRow_${index}`) || document.querySelectorAll("#menuRecipeTableBody tr")[index];
      if (row) {
        const weightInput = row.querySelector(".col-weight-cell input");
        if (weightInput) weightInput.value = calcWeight;
      }
    }

    updateMenuSummaryCards();
    updateAllCompositionNutrientSummary();
  }
}

// 調味蔬菜未輸入克數:生重欄紅底錯誤 + 提醒文字 (不重繪整列,輸入時即時切換)
function refreshSeasoningWeightWarning(index) {
  const recipe = menuRecipes[index];
  if (!recipe) return;
  const row = document.getElementById(`recipeRow_${index}`);
  if (!row) return;
  const weightCell = row.querySelector(".col-weight-cell");
  const weightInput = weightCell ? weightCell.querySelector("input") : null;
  if (!weightInput) return;
  const missing = normalizeFoodCategory(recipe.category, recipe.food) === "調味蔬菜"
    && String(recipe.food || "").trim()
    && !(Number(recipe.rawWeight) > 0);
  weightInput.classList.toggle("weight-input-error", !!missing);
  weightInput.placeholder = missing ? "請輸入克數" : "";
  weightInput.title = missing ? "調味蔬菜請輸入克數" : "";
  let hint = weightCell.querySelector(".weight-error-hint");
  if (!hint && missing) {
    hint = document.createElement("div");
    hint.className = "weight-error-hint";
    hint.textContent = "⚠ 請輸入克數";
    weightCell.appendChild(hint);
  }
  if (hint) hint.style.display = missing ? "block" : "none";
}

function updateRecipeRawWeight(index, val) {
  if (!menuRecipes[index]) return;
  const text = String(val ?? "").trim();
  if (text === "") {
    // 清空生重:欄位保持空白,營養成分歸零不自動代入
    menuRecipes[index].rawWeight = "";
  } else {
    const num = parseFloat(text);
    if (!Number.isFinite(num) || num < 0) return;
    menuRecipes[index].rawWeight = num;
  }
  refreshSeasoningWeightWarning(index);
  updateMenuSummaryCards();
  updateAllCompositionNutrientSummary();
}


// ==========================================
// 4.1 AI 食物類別智慧推論引擎 (當食物代換表未直接匹配時自動辨識)
// ==========================================
function getSeasoningCategory(foodName) {
  const n = String(foodName || "").trim().toLowerCase();
  if (!n) return "";
  if (n.includes("洋蔥")) return "";
  if (n.includes("麻油") || n.includes("芝麻油") || n.includes("香油")) return "油脂與堅果種子";

  if (
    n.includes("蔥") || n.includes("青蔥") || n.includes("蔥花") ||
    n.includes("薑") || n.includes("蒜") || n.includes("八角") ||
    n.includes("九層塔") || n.includes("香菜") || n.includes("芫荽")
  ) {
    return "調味蔬菜";
  }
  if (
    n.includes("鹽") || n.includes("醬油") || n.includes("醬") ||
    n.includes("醋") || n.includes("胡椒") || n.includes("辣椒醬") ||
    n.includes("味精") ||
    n.includes("米酒") || n.includes("蠔油") || n.includes("調味")
  ) {
    return "調味";
  }
  return "";
}

function getFixedIngredientOverride(foodName) {
  const name = String(foodName || "").trim().toLowerCase();
  if (!name) return {};
  if (name === "蛤蠣" || name === "蛤蜊" || name === "文蛤" ||
      name.includes("蛤蠣") || name.includes("蛤蜊") || name.includes("文蛤")) {
    return { category: "豆魚蛋肉類(低脂)", color: "白色", rawWeight: 160 };
  }
  if (name === "蝦仁" || name.includes("蝦仁")) {
    return { category: "豆魚蛋肉類(低脂)", color: "橙色/紅色" };
  }
  if (name === "小白菜" || name.includes("小白菜")) {
    return { category: "蔬菜類", color: "嫩綠色/深綠色" };
  }
  if (name === "豬肝" || name.includes("豬肝")) {
    return { category: "豆魚蛋肉類(低脂)", color: "棕褐色" };
  }
  return {};
}

function normalizeFoodCategory(cat, foodName = "") {
  const fixedIngredient = getFixedIngredientOverride(foodName);
  if (fixedIngredient.category) {
    return PROTEIN_EXCHANGE_CATEGORIES.includes(fixedIngredient.category)
      ? "豆魚蛋肉"
      : normalizeFoodCategory(fixedIngredient.category);
  }
  const seasoningCategory = getSeasoningCategory(foodName);
  if (seasoningCategory) return seasoningCategory;
  if (!cat) return "自訂食材";
  const c = String(cat).trim();
  if (c.includes("調味蔬菜")) return "調味蔬菜";
  if (c === "調味" || c.includes("調味料")) return "調味";
  if (c.includes("乳品") || c.includes("奶") || c.includes("乳")) return "乳品類";
  if (c.includes("低氮")) return "低氮澱粉";
  if (c.includes("全穀") || c.includes("雜糧") || c.includes("米") || c.includes("麵") || c.includes("澱粉") || c.includes("根莖")) return "全穀雜糧";
  if (c.includes("豆") || c.includes("魚") || c.includes("蛋") || c.includes("肉") || c.includes("海鮮") || c.includes("家禽")) return "豆魚蛋肉";
  if (c.includes("蔬") || c.includes("菜") || c.includes("菇") || c.includes("藻")) return "蔬菜類";
  if (c.includes("油") || c.includes("堅果") || c.includes("種子")) return "油脂與堅果種子";
  if (c.includes("果")) return "水果類";
  return STANDARD_FOOD_CATEGORIES.includes(c) ? c : "自訂食材";
}

const STANDARD_FOOD_CATEGORIES = [
  "豆魚蛋肉",
  "全穀雜糧",
  "低氮澱粉",
  "蔬菜類",
  "調味",
  "調味蔬菜",
  "水果類",
  "乳品類",
  "油脂與堅果種子",
  "自訂食材"
];

const FOOD_CATEGORY_LABELS = {
  "全脂奶": "乳品類 (全脂)",
  "低脂奶": "乳品類 (低脂)",
  "脫脂奶": "乳品類 (脫脂)",
  "乳品類": "乳品類",
  "調味": "調味料",
  "豆魚蛋肉類(低脂)": "豆魚蛋肉類 (低脂)",
  "豆魚蛋肉類(中脂)": "豆魚蛋肉類 (中脂)",
  "豆魚蛋肉類(高脂)": "豆魚蛋肉類 (高脂)"
};

function getFoodCategoryLabel(category) {
  if (category === "豆魚蛋肉") return getDesignedProteinLabel();
  return FOOD_CATEGORY_LABELS[category] || category;
}

const DAIRY_EXCHANGE_CATEGORIES = ["全脂奶", "低脂奶", "脫脂奶"];

function getDesignedDairyCategories() {
  const designed = exchangesData
    .filter(item => DAIRY_EXCHANGE_CATEGORIES.includes(item.category) && Number(item.ex) > 0)
    .map(item => item.category);
  return designed.length > 0 ? designed : DAIRY_EXCHANGE_CATEGORIES;
}

function getDesignedDairyLabel() {
  const designed = getDesignedDairyCategories();
  return designed.length === 1 ? getFoodCategoryLabel(designed[0]) : getFoodCategoryLabel("乳品類");
}

const PROTEIN_EXCHANGE_CATEGORIES = [
  "豆魚蛋肉類(低脂)",
  "豆魚蛋肉類(中脂)",
  "豆魚蛋肉類(高脂)"
];

function getDesignedProteinCategories(mealKey = "") {
  const designed = exchangesData
    .filter(item =>
      PROTEIN_EXCHANGE_CATEGORIES.includes(item.category) &&
      (mealKey ? Number(item[mealKey]) > 0 : Number(item.ex) > 0)
    )
    .map(item => item.category);
  return designed.length > 0
    ? designed
    : (mealKey ? [] : PROTEIN_EXCHANGE_CATEGORIES);
}

function getProteinExchangeCategory(foodName, category = "") {
  const fixedIngredient = getFixedIngredientOverride(foodName);
  if (PROTEIN_EXCHANGE_CATEGORIES.includes(fixedIngredient.category)) {
    return fixedIngredient.category;
  }
  if (PROTEIN_EXCHANGE_CATEGORIES.includes(category)) return category;
  const matchedEx = findOfficialFoodExchangeItem(foodName, category);
  if (!matchedEx || !String(matchedEx.category || "").includes("豆魚蛋肉")) return "";

  const subCategory = `${matchedEx.subCategory || ""} ${matchedEx.notes || ""}`;
  if (subCategory.includes("低脂")) return "豆魚蛋肉類(低脂)";
  if (subCategory.includes("中脂")) return "豆魚蛋肉類(中脂)";
  if (subCategory.includes("高脂")) return "豆魚蛋肉類(高脂)";
  return "";
}

function getProteinCategoryMismatch(category, foodName = "", mealKey = "") {
  const inferredCategory = getProteinExchangeCategory(foodName, category);
  if (!inferredCategory) return "";
  const designed = getDesignedProteinCategories(mealKey);
  const selectedCategory = PROTEIN_EXCHANGE_CATEGORIES.includes(category)
    ? category
    : inferredCategory;
  const designedLabel = designed.length > 0
    ? designed.map(item => getFoodCategoryLabel(item)).join("、")
    : "未設計";

  if (PROTEIN_EXCHANGE_CATEGORIES.includes(category) && inferredCategory !== category) {
    return `食材辨識為${getFoodCategoryLabel(inferredCategory)}，目前選擇${getFoodCategoryLabel(category)}`;
  }
  if (!designed.includes(selectedCategory)) {
    return `為${getFoodCategoryLabel(selectedCategory)}，設計為${designedLabel}`;
  }
  return "";
}

function getDesignedProteinTypes() {
  return getDesignedProteinCategories()
    .map(category => category.match(/\((低脂|中脂|高脂)\)/)?.[1])
    .filter(Boolean);
}

function getDesignedProteinLabel() {
  const designed = [...new Set(getDesignedProteinTypes())];
  return designed.length > 0
    ? `豆魚蛋肉類 (${designed.join("、")})`
    : "豆魚蛋肉類";
}

function getFoodCategoryOptions(currentCategory = "") {
  return STANDARD_FOOD_CATEGORIES.flatMap(category => {
    if (category === "乳品類") {
      return getDesignedDairyCategories().map(dairyCategory => ({
        value: dairyCategory,
        label: getFoodCategoryLabel(dairyCategory)
      }));
    }
    if (category === "豆魚蛋肉") {
      const proteinCategories = [...getDesignedProteinCategories()];
      if (
        PROTEIN_EXCHANGE_CATEGORIES.includes(currentCategory) &&
        !proteinCategories.includes(currentCategory)
      ) {
        proteinCategories.push(currentCategory);
      }
      return proteinCategories.map(proteinCategory => ({
        value: proteinCategory,
        label: getFoodCategoryLabel(proteinCategory)
      }));
    }
    return [{ value: category, label: getFoodCategoryLabel(category) }];
  });
}

function getRecipeCategoryOptionValue(category, options) {
  if (options.some(option => option.value === category)) return category;
  if (normalizeFoodCategory(category) === "乳品類") {
    return getDesignedDairyCategories()[0];
  }
  if (normalizeFoodCategory(category) === "豆魚蛋肉") {
    return getDesignedProteinCategories()[0];
  }
  return category || "自訂食材";
}
function detectFoodCategory(foodName) {
  if (!foodName) return "自訂食材";
  const n = foodName.trim().toLowerCase();
  if (!n) return "自訂食材";
  const fixedIngredient = getFixedIngredientOverride(n);
  if (fixedIngredient.category) {
    return PROTEIN_EXCHANGE_CATEGORIES.includes(fixedIngredient.category)
      ? "豆魚蛋肉"
      : normalizeFoodCategory(fixedIngredient.category);
  }
  const seasoningCategory = getSeasoningCategory(n);
  if (seasoningCategory) return seasoningCategory;
  if (n.includes("鴻喜菇")) return "蔬菜類";

  // 1. 優先查詢衛福部 261 項食物代換表
  const matchedEx = findOfficialFoodExchangeItem(n);
  if (matchedEx && matchedEx.category) {
    return matchedEx.category;
  }

  // 2. 查詢 2025 年台灣食品營養成分資料庫 (2,214項) 的官方分類
  if (typeof FOOD_COMPOSITION_2025 !== "undefined" && Array.isArray(FOOD_COMPOSITION_2025)) {
    const compMatch = FOOD_COMPOSITION_2025.find(it => 
      it.Name === n || it.Name.startsWith(n) || it.Name.includes(n) || 
      (it.CommonName && it.CommonName.includes(n))
    );
    if (compMatch && compMatch.Category) {
      const c = compMatch.Category;
      if (c.includes("肉") || c.includes("魚") || c.includes("蛋") || c.includes("豆") || c.includes("家禽") || c.includes("水產")) {
        return "豆魚蛋肉";
      }
      if (c.includes("穀") || c.includes("澱粉") || c.includes("米") || c.includes("麥") || c.includes("根莖")) {
        return "全穀雜糧";
      }
      if (c.includes("蔬菜") || c.includes("菇") || c.includes("藻")) {
        return "蔬菜類";
      }
      if (c.includes("水果")) {
        return "水果類";
      }
      if (c.includes("乳") || c.includes("奶")) {
        return "乳品類";
      }
      if (c.includes("油脂") || c.includes("堅果") || c.includes("種子")) {
        return "油脂與堅果種子";
      }
    }
  }

  // 3. 語意關鍵詞 AI 辨識規則
  // (1) 豆魚蛋肉類（如鴨腿、鴨肉、雞肉、豬肉、牛肉、魚排、海鮮、豆腐、雞蛋等）
  if (n.includes("鴨") || n.includes("雞") || n.includes("豬") || n.includes("牛") || n.includes("羊") ||
      n.includes("魚") || n.includes("蝦") || n.includes("蟹") || n.includes("貝") || n.includes("肉") ||
      n.includes("蛋") || n.includes("排") || n.includes("腿") || n.includes("翅") || n.includes("胸") ||
      n.includes("豆腐") || n.includes("豆乾") || n.includes("豆干") || n.includes("豆包") || n.includes("豆漿") ||
      n.includes("毛豆") || n.includes("黑豆") || n.includes("干貝") || n.includes("蚵") || n.includes("蛤") ||
      n.includes("花枝") || n.includes("透抽") || n.includes("魷魚") || n.includes("章魚")) {
    return "豆魚蛋肉";
  }

  // (2) 全穀雜糧類（米、飯、麵、麥、地瓜、南瓜、芋頭、玉米、紅豆、綠豆等）
  if (n.includes("飯") || n.includes("米") || n.includes("麵") || n.includes("麥") || n.includes("地瓜") ||
      n.includes("南瓜") || n.includes("芋頭") || n.includes("馬鈴薯") || n.includes("玉米") || n.includes("冬粉") ||
      n.includes("米粉") || n.includes("紅豆") || n.includes("綠豆") || n.includes("燕麥") || n.includes("薏仁") ||
      n.includes("小米") || n.includes("蕎麥") || n.includes("山藥") || n.includes("栗子") || n.includes("年糕") ||
      n.includes("麵包") || n.includes("吐司") || n.includes("饅頭") || n.includes("粉圓") || n.includes("湯圓")) {
    return "全穀雜糧";
  }

  // (3) 蔬菜類（菜、葉、椒、菇、花椰、瓜類除水果外、筍、蔥蒜等）
  if (n.includes("菜") || n.includes("葉") || n.includes("菇") || n.includes("椒") || n.includes("蘿蔔") ||
      n.includes("花椰") || n.includes("小黃瓜") || n.includes("絲瓜") || n.includes("冬瓜") || n.includes("苦瓜") ||
      n.includes("秋葵") || n.includes("蘆筍") || n.includes("芹菜") || n.includes("茄子") || n.includes("筍") ||
      n.includes("蔥") || n.includes("蒜") || n.includes("洋蔥") || n.includes("韭菜") || n.includes("木耳") ||
      n.includes("番茄") || n.includes("大番茄") || n.includes("海帶") || n.includes("紫菜") || n.includes("豆芽")) {
    return "蔬菜類";
  }

  // (4) 水果類
  if (n.includes("蘋果") || n.includes("香蕉") || n.includes("芭樂") || n.includes("番石榴") || n.includes("柑橘") ||
      n.includes("橘") || n.includes("柳丁") || n.includes("葡萄") || n.includes("西瓜") || n.includes("木瓜") ||
      n.includes("奇異果") || n.includes("芒果") || n.includes("鳳梨") || n.includes("檸檬") || n.includes("草莓") ||
      n.includes("火龍果") || n.includes("哈密瓜") || n.includes("櫻桃") || n.includes("荔枝") || n.includes("龍眼") ||
      n.includes("水梨") || n.includes("梨") || n.includes("桃") || n.includes("李") || n.includes("釋迦") ||
      n.includes("蓮霧") || n.includes("柿") || n.includes("柚") || n.includes("果")) {
    return "水果類";
  }

  // (5) 乳品類
  if (n.includes("奶") || n.includes("乳") || n.includes("起司") || n.includes("優格") || n.includes("優酪乳") || n.includes("乳酪")) {
    return "乳品類";
  }

  // (6) 油脂與堅果種子類
  if (n.includes("油") || n.includes("堅果") || n.includes("花生") || n.includes("核桃") || n.includes("杏仁") ||
      n.includes("腰果") || n.includes("芝麻") || n.includes("葵花子") || n.includes("南瓜子") || n.includes("酪梨")) {
    return "油脂與堅果種子";
  }

  return "自訂食材";
}

function updateRecipeCategory(index, newCategory) {
  if (menuRecipes[index]) {
    const fixedIngredient = getFixedIngredientOverride(menuRecipes[index].food);
    const effectiveCategory = fixedIngredient.category || newCategory;
    menuRecipes[index].category = effectiveCategory;
    const normalizedCategory = normalizeFoodCategory(effectiveCategory, menuRecipes[index].food);
    if (normalizedCategory === "調味" || normalizedCategory === "調味蔬菜") {
      menuRecipes[index].category = normalizedCategory;
      menuRecipes[index].ex = 0;
      menuRecipes[index].rawWeight = "";
    }
    // 重新評估顏色
    menuRecipes[index].color = detectFoodColor(menuRecipes[index].food, effectiveCategory);
    
    // 調味料與調味蔬菜只輸入克數，不自動帶入建議生重。
    const isNonPortionSeasoning = normalizedCategory === "調味" || normalizedCategory === "調味蔬菜";
    // 若該食材在食物代換表有克數，或依新類別自動給予建議基準生重
    const matchedEx = findOfficialFoodExchangeItem(menuRecipes[index].food, effectiveCategory);
    if (!isNonPortionSeasoning && matchedEx && matchedEx.rawWeight > 0) {
      const exVal = Number(menuRecipes[index].ex) || 1;
      menuRecipes[index].rawWeight = Math.round(matchedEx.rawWeight * exVal * 10) / 10;
    } else if (!isNonPortionSeasoning && (!menuRecipes[index].rawWeight || menuRecipes[index].rawWeight <= 0)) {
      const defaultWeights = {
        "豆魚蛋肉": 35,
        "全穀雜糧": 50,
        "蔬菜類": 100,
        "調味": 5,
        "調味蔬菜": 10,
        "水果類": 100,
        "乳品類": 240,
        "油脂與堅果種子": 10,
        "自訂食材": 100
      };
      const normalizedCategory = normalizeFoodCategory(newCategory, menuRecipes[index].food);
      menuRecipes[index].rawWeight = (defaultWeights[normalizedCategory] || 100) * (Number(menuRecipes[index].ex) || 1);
    }

    renderMenuRecipes();
    updateMenuSummaryCards();
    updateAllCompositionNutrientSummary();
  }
}


function getDualFoodColorPalette(foodName) {
  const name = String(foodName || "").trim().toLowerCase();
  if (name.includes("蝦仁")) {
    return { label: "橙色/紅色", colors: ["#F26430", "#D94A2B"] };
  }
  if (name.includes("小白菜")) {
    return { label: "嫩綠色/深綠色", colors: ["#C8DEC0", "#2E7D32"] };
  }
  return null;
}

function renderFoodColorTag(foodName, color) {
  const palette = getDualFoodColorPalette(foodName);
  if (palette) {
    const formattedLabel = String(palette.label || "").replace(/\s*\/\s*/g, "<br>");
    return `<span class="dual-color-tag" title="AI 自動辨識：${palette.label}" aria-label="${palette.label}">
      <span class="dual-color-stack" aria-hidden="true">
        <span class="dual-color-block" style="background:${palette.colors[0]}"></span>
        <span class="dual-color-block" style="background:${palette.colors[1]}"></span>
      </span>
      <span class="dual-color-label">${formattedLabel}</span>
    </span>`;
  }
  if (!color) return `<span style="color: #94a3b8; font-size: 12px;">—</span>`;
  const colorClass = color.replace("/", "\\/");
  return `<span class="color-tag ${colorClass}" title="AI 自動辨識：${color}">${color}</span>`;
}

function detectFoodColor(foodName, category = "") {
  if (!foodName) return "";
  const name = foodName.trim().toLowerCase();
  if (!name) return "";
  const fixedIngredient = getFixedIngredientOverride(name);
  if (fixedIngredient.category) return fixedIngredient.color || "";

  // 0. 特殊蔬菜專用
  if (name.includes("鴻喜菇")) return "白色";
  if (name.includes("蓮霧")) return "紅色";
  if (name.includes("小白菜")) return "嫩綠色";
  if (name.includes("高麗菜") || name.includes("甘藍") || name.includes("包心菜")) return "粉綠/嫩綠";
  if (name.includes("紫洋蔥")) return "紫色/黑色";
  if (name.includes("洋蔥")) return "白色";

  // 1. 橙色 (Orange)
  if (name.includes("胡蘿蔔") || name.includes("紅蘿蔔") || name.includes("南瓜") || 
      name.includes("木瓜") || name.includes("柳丁") || name.includes("橘子") || 
      name.includes("柑橘") || name.includes("柿子") || name.includes("哈密瓜") || 
      name.includes("鮭魚") || name.includes("地瓜") || name.includes("黃肉地瓜") ||
      name.includes("金針花") || name.includes("蛋黃") || name.includes("橙")) {
    return "橙色";
  }

  // 2. 黃色 (Yellow)
  if (name.includes("香蕉") || name.includes("玉米") || name.includes("蛋") || 
      name.includes("起司") || name.includes("黃豆") || name.includes("鳳梨") || 
      name.includes("檸檬") || name.includes("黃椒") || name.includes("黃甜椒") || 
      name.includes("芒果") || name.includes("小米") || name.includes("黃肉") || name.includes("薑黃")) {
    return "黃色";
  }

  // 3. 紅色 (Red)
  if (name.includes("番茄") || name.includes("大番茄") || name.includes("小番茄") || 
      name.includes("紅椒") || name.includes("甜椒") || name.includes("紅甜椒") || 
      name.includes("辣椒") || name.includes("草莓") || name.includes("西瓜") || 
      name.includes("蘋果") || name.includes("牛肉") || name.includes("豬肉") || 
      name.includes("羊肉") || name.includes("紅豆") || name.includes("紅麴") || 
      name.includes("洛神花") || name.includes("蔓越莓") || name.includes("紅棗") || 
      name.includes("火龍果") || name.includes("櫻桃") || name.includes("鴨肉") || name.includes("鴨腿") || name.includes("鴨胸") || name.includes("鴨")) {
    return "紅色";
  }

  // 4. 綠色 (Green)
  if (name.includes("青菜") || name.includes("蔬菜") || name.includes("時蔬") ||
      name.includes("菠菜") || name.includes("青江菜") || name.includes("空心菜") || 
      name.includes("花椰菜") || name.includes("青花菜") || name.includes("小黃瓜") || 
      name.includes("芹菜") || name.includes("萵苣") || name.includes("地瓜葉") || 
      name.includes("青椒") || name.includes("毛豆") || name.includes("綠豆") || 
      name.includes("奇異果") || name.includes("芭樂") || name.includes("蔥") || 
      name.includes("蘆筍") || name.includes("絲瓜") || name.includes("苦瓜") ||
      name.includes("秋葵") || name.includes("酪梨") || name.includes("九層塔") ||
      name.includes("香菜") || name.includes("芫荽") || name.includes("綠") || 
      name.includes("菜") || name.includes("葉") || name.includes("苗")) {
    return "綠色";
  }

  // 5. 紫色/黑/藍 (Purple / Black)
  if (name.includes("茄子") || name.includes("紫甘藍") || name.includes("葡萄") || 
      name.includes("藍莓") || name.includes("紫米") || name.includes("黑米") || 
      name.includes("黑豆") || name.includes("黑木耳") || name.includes("木耳") || 
      name.includes("紫菜") || name.includes("海苔") || name.includes("海帶") || 
      name.includes("黑芝麻") || name.includes("香菇") || name.includes("黑") || name.includes("紫")) {
    return "紫色/黑色";
  }

  // 6. 棕褐色 (Brown)
  if (name.includes("堅果") || name.includes("核桃") || name.includes("杏仁") || 
      name.includes("腰果") || name.includes("花生") || name.includes("全麥") || 
      name.includes("糙米") || name.includes("蕎麥") || name.includes("可可") || 
      name.includes("茶葉蛋")) {
    return "棕褐色";
  }

  // 7. 白色 (White) - 必須有具體白色食材詞彙，不隨便預設
  if (name.includes("白米") || name.includes("白飯") || name.includes("米飯") || name.includes("麵條") || name.includes("白麵") || 
      name.includes("豆腐") || name.includes("豆漿") || name.includes("牛奶") || name.includes("鮮奶") ||
      name.includes("白蘿蔔") || name.includes("洋蔥") || name.includes("大蒜") || 
      name.includes("蒜") || name.includes("山藥") || name.includes("白花椰") || 
      name.includes("冬瓜") || name.includes("竹筍") || name.includes("筊白筍") || 
      name.includes("雞肉") || name.includes("雞胸") || name.includes("魚") || 
      name.includes("蛋白") || name.includes("燕麥") || name.includes("水梨") || 
      name.includes("馬鈴薯") || name.includes("白肉") || name.includes("花枝") || name.includes("透抽")) {
    return "白色";
  }

  if (category === "蔬菜類" || category === "調味蔬菜") return "綠色";
  
  // 若食材名稱無法明確辨識出色彩特徵，依要求顯示空白（不強加預設白色）
  return "";
}

function deleteRecipeItem(index) {
  menuRecipes.splice(index, 1);
  renderMenuRecipes();
}

function addCustomRecipeItem() {
  const currentMeal = document.getElementById("cboMealFilter").value;
  const activeMeals = getActiveMealDefinitions();
  const defaultMealName = activeMeals[0]?.name || "早餐";
  const meal = currentMeal === "全部" ? defaultMealName : currentMeal;

  // 新增一列可自由輸入菜名與食材名稱的空白列
  const newItem = {
    day: currentMenuDay,
    meal: meal,
    dish: "",
    food: "",
    category: "自訂食材",
    ex: 1,
    rawWeight: "",
    color: ""
  };

  menuRecipes.push(newItem);
  sortMenuRecipesByMealOrder();
  renderMenuRecipes();
}

// ==========================================
// 5. 衛福部 261 項食物代換表彈窗查詢
// ==========================================
function initFoodExchangeQuery() {
  const inSearch = document.getElementById("inFoodSearch");
  const cboCat = document.getElementById("cboCategoryFilter");

  inSearch.addEventListener("input", filterFoodQuery);
  cboCat.addEventListener("change", filterFoodQuery);

  filterFoodQuery();
}

function filterFoodQuery() {
  if (typeof FOOD_EXCHANGE_DB === "undefined") return;

  const keyword = document.getElementById("inFoodSearch").value.trim().toLowerCase();
  const cat = document.getElementById("cboCategoryFilter").value;

  const filtered = FOOD_EXCHANGE_DB.filter(item => {
    const matchCat = cat === "全部" || item.category === cat || item.subCategory.includes(cat);
    const matchText = !keyword || item.foodName.toLowerCase().includes(keyword) || item.subCategory.toLowerCase().includes(keyword) || item.notes.toLowerCase().includes(keyword);
    return matchCat && matchText;
  });

  document.getElementById("lblQueryCount").innerText = filtered.length;
  const tbody = document.getElementById("queryResultBody");

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="11" style="text-align: center; color: #94a3b8; padding: 36px 16px; font-size: 14px;">查無符合的食物代換項目，請更換搜尋關鍵字或分類</td></tr>';
    return;
  }

  // 呈現前 150 筆以保證極致流暢度與穩定度
  const displayItems = filtered.slice(0, 150);

  tbody.innerHTML = displayItems.map(item => {
    const cooked = item.cookedWeight ? ` (熟 ${item.cookedWeight}g)` : "";
    return `
      <tr ondblclick="addQueryItemToMenu('${item.foodName}', '${item.category}', ${item.rawWeight})">
        <td><strong>${item.category}</strong></td>
        <td>${item.subCategory}</td>
        <td><strong>${item.foodName}</strong></td>
        <td>${item.portionDesc}</td>
        <td class="val-blue">${item.rawWeight} g${cooked}</td>
        <td class="val-red">${item.calories}</td>
        <td>${item.protein}</td>
        <td>${item.fat}</td>
        <td>${item.carbs}</td>
        <td class="text-muted">${item.notes || "—"}</td>
        <td><button class="btn btn-outline" onclick="addQueryItemToMenu('${item.foodName}', '${item.category}', ${item.rawWeight})">加入菜單</button></td>
      </tr>
    `;
  }).join("");
}

function clearFoodSearch() {
  document.getElementById("inFoodSearch").value = "";
  document.getElementById("cboCategoryFilter").value = "全部";
  filterFoodQuery();
}

function addQueryItemToMenu(foodName, category, rawWeight) {
  let meal = document.getElementById("cboMealFilter").value;
  if (meal === "全部") meal = "早餐";
  const fixedIngredient = getFixedIngredientOverride(foodName);
  if (fixedIngredient.category) category = fixedIngredient.category;

  // AI 顏色自動推估
  let color = fixedIngredient.color || detectFoodColor(foodName, category);
  if (color === undefined) color = "";

  menuRecipes.push({
    day: currentMenuDay,
    meal: meal,
    dish: "",
    food: foodName,
    category: getProteinExchangeCategory(foodName, category) || category,
    ex: 1,
    rawWeight: rawWeight,
    color: color
  });

  renderMenuRecipes();
  closeModal("modalExchangeQuery");
  alert(`已將「${foodName}」成功加入【${meal}】菜單！`);
}

// ==========================================
// 6. 商業配方庫彈窗
// ==========================================
const formulaQuantities = {};

function initFormulas() {
  const btn = document.getElementById("btnOpenFormulaWindow");
  if (btn) {
    btn.addEventListener("click", () => {
      openModal("modalFormulas");
    });
  }

  // 渲染獨立頁面配方庫與彈窗
  renderFormulasTable(COMMERCIAL_FORMULAS_DB);
}

function renderFormulasTable(list) {
  if (!Array.isArray(list)) return;

  const rowHtml = list.map((f, index) => {
    const formulaKey = String(f.name).replace(/"/g, "&quot;");
    const quantity = Math.max(0, Math.floor(Number(formulaQuantities[f.name]) || 0));
    return `
    <tr>
      <td><strong style="color: #4338ca; font-size: 14px;">${f.name}</strong></td>
      <td>
        <input class="formula-quantity-input" type="number" min="0" step="1"
          value="${quantity}" aria-label="${formulaKey}數量"
          oninput="updateFormulaQuantity('${formulaKey}', this.value, this)">
      </td>
      <td><span class="badge" style="background:#e0e7ff; color:#3730a3; font-weight:600;">${f.spec}</span></td>
      <td class="val-green" style="font-weight:700;">${f.p}</td>
      <td class="val-orange" style="font-weight:700;">${f.f}</td>
      <td class="val-red" style="font-weight:700;">${f.c}</td>
      <td class="val-blue" style="font-weight:700; font-size: 13px;">${f.kcal}</td>
      <td class="text-muted" style="font-size: 12px;">${f.note}</td>
    </tr>
  `;
  }).join("");

  // 渲染第 5 頁主畫面表格
  const pageTbody = document.getElementById("pageFormulaTableBody");
  if (pageTbody) {
    pageTbody.innerHTML = rowHtml || `<tr><td colspan="8" class="text-center text-muted" style="padding: 24px;">查無符合的商業配方</td></tr>`;
    renderFormulaSummary("pageFormulaSummary");
  }

  // 同步彈窗表格 (若彈窗仍被調用)
  const modalTbody = document.getElementById("formulaTableBody");
  if (modalTbody) {
    modalTbody.innerHTML = rowHtml;
    renderFormulaSummary("formulaSummary");
  }
}

function updateFormulaQuantity(name, value, input) {
  const quantity = Math.max(0, Math.floor(Number(value) || 0));
  formulaQuantities[name] = quantity;
  if (input) input.value = quantity;
  renderFormulaSummary("pageFormulaSummary");
  renderFormulaSummary("formulaSummary");
}

function renderFormulaSummary(elementId) {
  const summary = document.getElementById(elementId);
  if (!summary || typeof COMMERCIAL_FORMULAS_DB === "undefined") return;

  const totals = COMMERCIAL_FORMULAS_DB.reduce((result, formula) => {
    const quantity = Number(formulaQuantities[formula.name]) || 0;
    result.kcal += formula.kcal * quantity;
    result.p += formula.p * quantity;
    result.f += formula.f * quantity;
    result.c += formula.c * quantity;
    return result;
  }, { kcal: 0, p: 0, f: 0, c: 0 });

  const proteinKcal = totals.p * 4;
  const fatKcal = totals.f * 9;
  const carbKcal = totals.c * 4;
  const macroKcal = proteinKcal + fatKcal + carbKcal;
  const percent = value => macroKcal > 0 ? `${(value / macroKcal * 100).toFixed(1)}%` : "0.0%";

  summary.innerHTML = `
    <tr>
      <td colspan="3" class="formula-summary-title">數量加總營養摘要</td>
      <td class="formula-total-protein">蛋白質：${totals.p.toFixed(1)} g（${percent(proteinKcal)}）</td>
      <td class="formula-total-fat">脂肪：${totals.f.toFixed(1)} g（${percent(fatKcal)}）</td>
      <td class="formula-total-carb">醣類：${totals.c.toFixed(1)} g（${percent(carbKcal)}）</td>
      <td class="formula-total-kcal">總熱量：${totals.kcal.toFixed(1)} kcal</td>
      <td></td>
    </tr>
  `;
}

function filterFormulasPage() {
  if (typeof COMMERCIAL_FORMULAS_DB === "undefined") return;

  const keyword = (document.getElementById("inFormulaSearch")?.value || "").trim().toLowerCase();
  const cat = document.getElementById("cboFormulaCategory")?.value || "全部";

  const filtered = COMMERCIAL_FORMULAS_DB.filter(item => {
    let matchCat = true;
    if (cat === "均衡營養") {
      matchCat = item.note.includes("均衡") || item.note.includes("等滲透") || item.note.includes("纖維") || item.name.includes("安素") || item.name.includes("愛速康") || item.name.includes("健力體") || item.name.includes("愛美力") || item.name.includes("完膳");
    } else if (cat === "糖尿病") {
      matchCat = item.note.includes("糖尿病") || item.note.includes("穩醣") || item.note.includes("低GI") || item.name.includes("糖尿") || item.name.includes("葡勝納");
    } else if (cat === "腎臟病") {
      matchCat = item.note.includes("腎") || item.name.includes("腎") || item.name.includes("LPF");
    } else if (cat === "腫瘤重症") {
      matchCat = item.note.includes("腫瘤") || item.note.includes("癌症") || item.note.includes("重症") || item.note.includes("高蛋白") || item.name.includes("倍力素") || item.name.includes("諾沛") || item.name.includes("雙卡") || item.name.includes("創快復");
    } else if (cat === "其他特殊") {
      matchCat = item.note.includes("低氮") || item.name.includes("低氮") || item.note.includes("分離乳清") || item.note.includes("胜肽");
    }

    const matchText = !keyword ||
      item.name.toLowerCase().includes(keyword) ||
      item.spec.toLowerCase().includes(keyword) ||
      item.note.toLowerCase().includes(keyword);

    return matchCat && matchText;
  });

  renderFormulasTable(filtered);
}

function clearFormulaSearch() {
  const inSearch = document.getElementById("inFormulaSearch");
  const cboCat = document.getElementById("cboFormulaCategory");
  if (inSearch) inSearch.value = "";
  if (cboCat) cboCat.value = "全部";
  filterFormulasPage();
}

// 通用 Modal
function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add("show");
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove("show");
}


// ==========================================
// 7. 台灣食品營養成分資料庫 (2025版，共2,214項)
// ==========================================
function initFoodComposition() {
  const inSearch = document.getElementById("inCompositionSearch");
  const cboCat = document.getElementById("cboCompositionCategory");
  if (!inSearch || !cboCat) return;

  inSearch.addEventListener("input", filterFoodComposition);
  cboCat.addEventListener("change", filterFoodComposition);

  filterFoodComposition();
}

function filterFoodComposition() {
  if (typeof FOOD_COMPOSITION_2025 === "undefined") return;

  const keyword = (document.getElementById("inCompositionSearch").value || "").trim().toLowerCase();
  const cat = document.getElementById("cboCompositionCategory").value;

  const filtered = FOOD_COMPOSITION_2025.filter(item => {
    const matchCat = cat === "全部" || item.Category === cat;
    const matchText = !keyword || 
      (item.Name && item.Name.toLowerCase().includes(keyword)) ||
      (item.CommonName && item.CommonName.toLowerCase().includes(keyword)) ||
      (item.Code && item.Code.toLowerCase().includes(keyword));
    return matchCat && matchText;
  });

  const countEl = document.getElementById("lblCompositionCount");
  if (countEl) countEl.innerText = filtered.length.toLocaleString();

  const tbody = document.getElementById("compositionTableBody");
  if (!tbody) return;

  // 渲染前 200 筆以保證極致流暢度
  const displayItems = filtered.slice(0, 200);

  tbody.innerHTML = displayItems.map(item => `
    <tr>
      <td><code>${item.Code}</code></td>
      <td class="text-teal font-bold">${item.Category}</td>
      <td><strong>${item.Name}</strong></td>
      <td class="text-muted">${item.CommonName || "—"}</td>
      <td class="val-red font-bold">${item.Calories ? item.Calories.toFixed(1) : 0}</td>
      <td class="val-green font-bold">${item.Protein ? item.Protein.toFixed(1) : 0}</td>
      <td class="val-orange font-bold">${item.Fat ? item.Fat.toFixed(1) : 0}</td>
      <td>${item.SaturatedFat ? item.SaturatedFat.toFixed(1) : 0}</td>
      <td class="font-blue font-bold">${item.Carbs ? item.Carbs.toFixed(1) : 0}</td>
      <td>${item.DietaryFiber ? item.DietaryFiber.toFixed(1) : 0}</td>
      <td>${item.Sugars ? item.Sugars.toFixed(1) : 0}</td>
      <td>${item.Water ? item.Water.toFixed(1) : 0}</td>
      <td>
        <button class="btn btn-outline" onclick="addCompositionToMenu('${item.Name.replace(/'/g, "\\'")}', '${item.Category}')">加菜單</button>
      </td>
    </tr>
  `).join("");
}

function clearCompositionSearch() {
  const inSearch = document.getElementById("inCompositionSearch");
  const cboCat = document.getElementById("cboCompositionCategory");
  if (inSearch) inSearch.value = "";
  if (cboCat) cboCat.value = "全部";
  filterFoodComposition();
}

function addCompositionToMenu(name, category) {
  let meal = document.getElementById("cboMealFilter").value;
  if (meal === "全部") meal = "午餐";
  const fixedIngredient = getFixedIngredientOverride(name);
  if (fixedIngredient.category) category = fixedIngredient.category;

  menuRecipes.push({
    day: currentMenuDay,
    meal: meal,
    dish: "",
    food: name,
    category: resolveRecipeCategoryWithLowNitrogen(name, category),
    ex: 1,
    rawWeight: 100,
    color: fixedIngredient.color || detectFoodColor(name, category)
  });

  renderMenuRecipes();
  alert(`已將「${name}」加入【${meal}】菜單！`);
}

// ==========================================
// 8. 列印衛教處方單張功能 (Print Report)
// ==========================================
// 8. 列印衛教處方單張功能 (相容手機與桌面端)
// ==========================================
function groupPrintableMenuItems(items) {
  const groups = [];
  let currentGroup = null;

  items.forEach(item => {
    const explicitDishName = String(item.dish || "").trim();
    const dishName = explicitDishName || (currentGroup ? currentGroup.name : "");

    if (!currentGroup || (explicitDishName && explicitDishName !== currentGroup.name)) {
      currentGroup = { name: dishName, items: [] };
      groups.push(currentGroup);
    }
    currentGroup.items.push(item);
  });

  return groups;
}

function getPrescriptionReportHtml() {
  // 1. 個案基本體位與生理評估
  const name = document.getElementById("inName")?.value || "個案";
  const chartNo = document.getElementById("inChartNo")?.value || "—";
  const gender = document.getElementById("inGender")?.value || "—";
  const age = document.getElementById("inAge")?.value || "—";
  const height = document.getElementById("inHeight")?.value || "—";
  const weight = document.getElementById("inWeight")?.value || "—";
  const bmi = document.getElementById("valBmi")?.innerText || "—";
  const ibw = document.getElementById("valIbw")?.innerText || "—";
  const estimationEnabled = document.getElementById("btnToggleEstimation")?.checked === true;
  const egfr = estimationEnabled
    ? (document.getElementById("valEgfr")?.innerText || "—")
    : "";
  const actLevel = document.getElementById("cboActivity")?.options[document.getElementById("cboActivity")?.selectedIndex]?.text || "輕度工作";
  const diseaseNote = isDiseaseMode ? "疾病飲食模式 (自由調配)" : "標準健康平衡模式";

  // 2. 三大營養素目標設定 vs 食物代換實際設計
  const targetKcal = document.getElementById("inTargetKcal")?.value || "—";
  const targetCarbGrams = parseFloat(document.getElementById("lblTargetCarbGrams")?.innerText) || 0;
  const targetFatGrams = parseFloat(document.getElementById("lblTargetFatGrams")?.innerText) || 0;
  const targetProtGrams = parseFloat(document.getElementById("lblTargetProteinGrams")?.innerText) || 0;
  const targetCarbPct = document.getElementById("inRatioC")?.value || "0";
  const targetFatPct = document.getElementById("inRatioF")?.value || "0";
  const targetProtPct = document.getElementById("inRatioP")?.value || "0";

  // 食物代換表實際設計數值
  const actualProtGrams = parseFloat(document.getElementById("sumProteinGrams")?.innerText) || 0;
  const actualFatGrams = parseFloat(document.getElementById("sumFatGrams")?.innerText) || 0;
  const actualCarbGrams = parseFloat(document.getElementById("sumCarbGrams")?.innerText) || 0;
  const actualTotalKcal = document.getElementById("sumTotalCalories")?.innerText || "0";
  const actualProtPct = document.getElementById("pctProtein")?.innerText || "0%";
  const actualFatPct = document.getElementById("pctFat")?.innerText || "0%";
  const actualCarbPct = document.getElementById("pctCarb")?.innerText || "0%";

  // 3. 食物代換表設計份數與餐次分配
  const activeMeals = getActiveMealDefinitions();
  const mealThs = activeMeals.map(m => `<th style="text-align:center;min-width:40px;">${m.name}</th>`).join("");
  
  const exchangeRowsHtml = exchangesData.map(item => {
    const mealTds = activeMeals.map(m => `<td style="text-align:center;">${item[m.key] > 0 ? item[m.key] : "—"}</td>`).join("");
    return `
      <tr>
        <td style="font-weight:600;">${item.icon} ${getFoodCategoryLabel(item.category)}</td>
        <td style="text-align:center;">${item.p}</td>
        <td style="text-align:center;">${item.f}</td>
        <td style="text-align:center;">${item.c}</td>
        <td style="text-align:center;">${item.kcal}</td>
        <td style="text-align:center;font-weight:bold;color:#0f766e;">${item.ex > 0 ? item.ex : "—"}</td>
        ${mealTds}
      </tr>
    `;
  }).join("");

  // 4. 客製化菜單開立明細（依天數、餐次分組，含生重克數與份數）
  const formatMenuPortion = (value) => {
    const number = Number(value) || 0;
    return Number.isInteger(number) ? String(number) : number.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  };
  const formatMenuWeight = (value) => String(Math.ceil(Number(value) || 0));
  const reportDayCount = Math.max(
    Number(totalMenuDays) || 1,
    ...menuRecipes.map(item => Number(item.day) || 1)
  );
  const menuDetailsHtml = Array.from({ length: reportDayCount }, (_, index) => {
    const day = index + 1;
    const dayRecipes = menuRecipes.filter(item => (Number(item.day) || 1) === day);
    const mealGroups = {};
    dayRecipes.forEach(item => {
      const meal = item.meal || "其他";
      if (!mealGroups[meal]) mealGroups[meal] = [];
      mealGroups[meal].push(item);
    });

    let menuRowsHtml = "";
    activeMeals.forEach(mealDefinition => {
      const items = mealGroups[mealDefinition.name] || [];
      if (items.length === 0) return;

      let rowIndex = 0;
      groupPrintableMenuItems(items).forEach(group => {
        group.items.forEach((item, groupIndex) => {
          menuRowsHtml += `
            <tr>
              ${rowIndex === 0 ? `<td rowspan="${items.length}" style="padding:6px 8px;border:1px solid #cbd5e1;font-weight:600;vertical-align:middle;">${mealDefinition.name}</td>` : ""}
              ${groupIndex === 0 ? `<td rowspan="${group.items.length}" style="padding:6px 8px;border:1px solid #cbd5e1;vertical-align:middle;">${group.name || "—"}</td>` : ""}
              <td style="padding:6px 8px;border:1px solid #cbd5e1;">${item.food || ""}</td>
              <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;white-space:nowrap;">${formatMenuPortion(item.ex)}</td>
              <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;white-space:nowrap;">${formatMenuWeight(item.rawWeight)}</td>
            </tr>
          `;
          rowIndex += 1;
        });
      });
    });

    const dayContent = menuRowsHtml
      ? `
        <table style="width:100%;border-collapse:collapse;margin-bottom:12px;font-size:12px;">
          <thead>
            <tr style="background:#f1f5f9;">
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:left;">餐次</th>
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:left;">菜名</th>
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:left;">食材名稱</th>
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;">份數 (Ex)</th>
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;">克數 (g)</th>
            </tr>
          </thead>
          <tbody>${menuRowsHtml}</tbody>
        </table>
      `
      : '<div style="text-align:center;color:#94a3b8;padding:16px;">本日尚未開立食材</div>';

    return `
      <div style="font-size:13px;font-weight:bold;color:#0f766e;margin:10px 0 6px;">第 ${day} 天</div>
      ${dayContent}
    `;
  }).join("");

  // 5. 食品營養成分資料庫加總 (2025 官方資料庫依生重精確換算)
  const compSum = {
    kcal: 0, water: 0, protein: 0, fat: 0, saturatedFat: 0, carbs: 0, fiber: 0, sugars: 0,
    na: 0, k: 0, ca: 0, mg: 0, fe: 0, zn: 0, p: 0,
    vitA: 0, vitD: 0, vitE: 0, vitK: 0, vitB1: 0, vitB2: 0, niacin: 0, vitB6: 0, vitB12: 0, folate: 0, vitC: 0,
    cholesterol: 0
  };

  menuRecipes.forEach(r => {
    const nut = calculateRecipeNutrients(r.food, r.category, r.rawWeight, r.ex, r.sampleName);
    compSum.kcal += (nut.kcal || 0);
    compSum.water += (nut.water || 0);
    compSum.protein += (nut.protein || 0);
    compSum.fat += (nut.fat || 0);
    compSum.saturatedFat += (nut.saturatedFat || 0);
    compSum.carbs += (nut.carbs || 0);
    compSum.fiber += (nut.fiber || 0);
    compSum.sugars += (nut.sugars || 0);
    compSum.na += (nut.na || 0);
    compSum.k += (nut.k || 0);
    compSum.ca += (nut.ca || 0);
    compSum.mg += (nut.mg || 0);
    compSum.fe += (nut.fe || 0);
    compSum.zn += (nut.zn || 0);
    compSum.p += (nut.p || 0);
    compSum.vitA += (nut.vitA || 0);
    compSum.vitD += (nut.vitD || 0);
    compSum.vitE += (nut.vitE || 0);
    compSum.vitK += (nut.vitK || 0);
    compSum.vitB1 += (nut.vitB1 || 0);
    compSum.vitB2 += (nut.vitB2 || 0);
    compSum.niacin += (nut.niacin || 0);
    compSum.vitB6 += (nut.vitB6 || 0);
    compSum.vitB12 += (nut.vitB12 || 0);
    compSum.folate += (nut.folate || 0);
    compSum.vitC += (nut.vitC || 0);
    compSum.cholesterol += (nut.cholesterol || 0);
  });

  // DRIs 第九版草案符合度評估
  const driAgeGroup = document.getElementById("cboDriAgeGroup")?.options[document.getElementById("cboDriAgeGroup")?.selectedIndex]?.text || "19-30 歲 (成年，男)";
  const dri = (typeof DRIS_NINTH_EDITION !== "undefined" && Array.isArray(DRIS_NINTH_EDITION))
    ? (DRIS_NINTH_EDITION.find(d => d.id === currentSelectedDriId) || DRIS_NINTH_EDITION[12])
    : null;

  const getDriStatusBadge = (val, target, isLimit = false, max = null) => {
    if (isLimit) {
      if (val <= max) return '<span style="color:#16a34a;font-weight:600;">適量安全</span>';
      return '<span style="color:#dc2626;font-weight:600;">超標注意</span>';
    }
    if (!target) return '<span style="color:#64748b;">—</span>';
    const pct = Math.round((val / target) * 100);
    if (pct >= 100) return `<span style="color:#16a34a;font-weight:600;">達成 ${pct}%</span>`;
    if (pct >= 70) return `<span style="color:#d97706;font-weight:600;">接近 ${pct}%</span>`;
    return `<span style="color:#dc2626;font-weight:600;">偏低 ${pct}%</span>`;
  };

  return `
    <div class="prescription-sheet" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Microsoft JhengHei',sans-serif;color:#1e293b;line-height:1.5;">
      <!-- 表頭 -->
      <div class="report-header" style="text-align:center;border-bottom:2px solid #0d9488;padding-bottom:10px;margin-bottom:14px;">
        <h2 style="margin:0;color:#0f766e;font-size:20px;letter-spacing:1px;">🏥 飲食營養諮詢評估與菜單處方單</h2>
        <div style="font-size:12px;color:#64748b;margin-top:4px;">專業臨床營養照護記錄 ｜ 衛教指導單張 ｜ 個案客製化飲食計畫</div>
      </div>

      <!-- 一、個案基本體位與生理評估 -->
      <div style="font-size:14px;font-weight:bold;color:#0f766e;margin:12px 0 6px;border-left:4px solid #0d9488;padding-left:8px;">一、個案基本體位與生理評估</div>
      <table style="width:100%;border-collapse:collapse;margin-bottom:12px;font-size:12px;">
        <tr>
          <th style="background:#f1f5f9;padding:6px 8px;border:1px solid #cbd5e1;width:13%;">姓名 / 暱稱</th>
          <td style="padding:6px 8px;border:1px solid #cbd5e1;width:20%;font-weight:600;">${name}</td>
          <th style="background:#f1f5f9;padding:6px 8px;border:1px solid #cbd5e1;width:13%;">編號</th>
          <td style="padding:6px 8px;border:1px solid #cbd5e1;width:20%;">${chartNo}</td>
          <th style="background:#f1f5f9;padding:6px 8px;border:1px solid #cbd5e1;width:14%;">性別 / 年齡</th>
          <td style="padding:6px 8px;border:1px solid #cbd5e1;width:20%;">${gender} / ${age} 歲</td>
        </tr>
        <tr>
          <th style="background:#f1f5f9;padding:6px 8px;border:1px solid #cbd5e1;">身高 / 體重</th>
          <td style="padding:6px 8px;border:1px solid #cbd5e1;">${height} cm / ${weight} kg</td>
          <th style="background:#f1f5f9;padding:6px 8px;border:1px solid #cbd5e1;">BMI 指數</th>
          <td style="padding:6px 8px;border:1px solid #cbd5e1;font-weight:bold;color:#16a34a;">${bmi}</td>
          <th style="background:#f1f5f9;padding:6px 8px;border:1px solid #cbd5e1;">理想體重 (IBW)</th>
          <td style="padding:6px 8px;border:1px solid #cbd5e1;">${ibw} kg</td>
        </tr>
        <tr>
          <th style="background:#f1f5f9;padding:6px 8px;border:1px solid #cbd5e1;">活動量度</th>
          <td style="padding:6px 8px;border:1px solid #cbd5e1;">${actLevel}</td>
          <th style="background:#f1f5f9;padding:6px 8px;border:1px solid #cbd5e1;">${estimationEnabled ? "腎功能 (eGFR)" : ""}</th>
          <td style="padding:6px 8px;border:1px solid #cbd5e1;">${estimationEnabled ? `${egfr} ml/min` : ""}</td>
          <th style="background:#f1f5f9;padding:6px 8px;border:1px solid #cbd5e1;">飲食模式</th>
          <td style="padding:6px 8px;border:1px solid #cbd5e1;font-size:11.5px;color:#0f766e;">${diseaseNote}</td>
        </tr>
      </table>

      <!-- 二、三大營養素目標熱量與食物代換實際達成對照 -->
      <div style="font-size:14px;font-weight:bold;color:#0f766e;margin:12px 0 6px;border-left:4px solid #0d9488;padding-left:8px;">二、三大營養素目標熱量與實際達成對照</div>
      <table style="width:100%;border-collapse:collapse;margin-bottom:12px;font-size:12px;text-align:center;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="padding:6px;border:1px solid #cbd5e1;text-align:left;">營養素項目</th>
            <th style="padding:6px;border:1px solid #cbd5e1;">目標設定克數</th>
            <th style="padding:6px;border:1px solid #cbd5e1;">目標熱量佔比</th>
            <th style="padding:6px;border:1px solid #cbd5e1;">食物代換實際克數</th>
            <th style="padding:6px;border:1px solid #cbd5e1;">食物代換實際熱量</th>
            <th style="padding:6px;border:1px solid #cbd5e1;">代換實際熱量佔比</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="padding:6px;border:1px solid #cbd5e1;text-align:left;font-weight:600;color:#16a34a;">蛋白質 (Protein)</td>
            <td style="padding:6px;border:1px solid #cbd5e1;font-weight:bold;">${targetProtGrams.toFixed(1)} g</td>
            <td style="padding:6px;border:1px solid #cbd5e1;">${targetProtPct}%</td>
            <td style="padding:6px;border:1px solid #cbd5e1;font-weight:bold;color:#16a34a;">${actualProtGrams.toFixed(1)} g</td>
            <td style="padding:6px;border:1px solid #cbd5e1;">${(actualProtGrams * 4).toFixed(0)} kcal</td>
            <td style="padding:6px;border:1px solid #cbd5e1;font-weight:600;color:#16a34a;">${actualProtPct}</td>
          </tr>
          <tr>
            <td style="padding:6px;border:1px solid #cbd5e1;text-align:left;font-weight:600;color:#d97706;">脂質 (Fat / Lipids)</td>
            <td style="padding:6px;border:1px solid #cbd5e1;font-weight:bold;">${targetFatGrams.toFixed(1)} g</td>
            <td style="padding:6px;border:1px solid #cbd5e1;">${targetFatPct}%</td>
            <td style="padding:6px;border:1px solid #cbd5e1;font-weight:bold;color:#d97706;">${actualFatGrams.toFixed(1)} g</td>
            <td style="padding:6px;border:1px solid #cbd5e1;">${(actualFatGrams * 9).toFixed(0)} kcal</td>
            <td style="padding:6px;border:1px solid #cbd5e1;font-weight:600;color:#d97706;">${actualFatPct}</td>
          </tr>
          <tr>
            <td style="padding:6px;border:1px solid #cbd5e1;text-align:left;font-weight:600;color:#dc2626;">總碳水化合物 (Carbohydrate)</td>
            <td style="padding:6px;border:1px solid #cbd5e1;font-weight:bold;">${targetCarbGrams.toFixed(1)} g</td>
            <td style="padding:6px;border:1px solid #cbd5e1;">${targetCarbPct}%</td>
            <td style="padding:6px;border:1px solid #cbd5e1;font-weight:bold;color:#dc2626;">${actualCarbGrams.toFixed(1)} g</td>
            <td style="padding:6px;border:1px solid #cbd5e1;">${(actualCarbGrams * 4).toFixed(0)} kcal</td>
            <td style="padding:6px;border:1px solid #cbd5e1;font-weight:600;color:#dc2626;">${actualCarbPct}</td>
          </tr>
          <tr style="background:#f0fdf4;font-weight:bold;">
            <td style="padding:6px;border:1px solid #cbd5e1;text-align:left;color:#0f766e;">總熱量加總 (Total Calories)</td>
            <td colspan="2" style="padding:6px;border:1px solid #cbd5e1;color:#0284c7;font-size:13px;">目標規劃：${targetKcal} kcal</td>
            <td colspan="3" style="padding:6px;border:1px solid #cbd5e1;color:#16a34a;font-size:13px;">實際規劃：${actualTotalKcal} kcal</td>
          </tr>
        </tbody>
      </table>

      <!-- 三、六大類食物代換設計與各餐次分配 -->
      <div style="font-size:14px;font-weight:bold;color:#0f766e;margin:12px 0 6px;border-left:4px solid #0d9488;padding-left:8px;">三、六大類食物代換設計份數與餐次分配</div>
      <table style="width:100%;border-collapse:collapse;margin-bottom:12px;font-size:11.5px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="padding:5px;border:1px solid #cbd5e1;text-align:left;">食物大類</th>
            <th style="padding:5px;border:1px solid #cbd5e1;text-align:center;">蛋白(g)</th>
            <th style="padding:5px;border:1px solid #cbd5e1;text-align:center;">脂肪(g)</th>
            <th style="padding:5px;border:1px solid #cbd5e1;text-align:center;">醣類(g)</th>
            <th style="padding:5px;border:1px solid #cbd5e1;text-align:center;">熱量(k)</th>
            <th style="padding:5px;border:1px solid #cbd5e1;text-align:center;background:#e6fffa;">設計份數</th>
            ${mealThs}
          </tr>
        </thead>
        <tbody>
          ${exchangeRowsHtml}
        </tbody>
      </table>

      <!-- 四、客製化飲食菜單規劃（食材克數明細） -->
      <div style="font-size:14px;font-weight:bold;color:#0f766e;margin:12px 0 6px;border-left:4px solid #0d9488;padding-left:8px;">四、客製化飲食菜單規劃（各餐開立食材與生重克數）</div>
      ${menuDetailsHtml}

      <!-- 五、菜單食品營養成分加總與 DRIs 達成分析 -->
      <div style="font-size:14px;font-weight:bold;color:#0f766e;margin:14px 0 6px;border-left:4px solid #0d9488;padding-left:8px;">
        五、菜單食品營養成分總計與 DRIs 符合度分析
        <span style="font-size:11px;font-weight:normal;color:#64748b;margin-left:6px;">(對照年齡標準：${driAgeGroup})</span>
      </div>
      
      <!-- 營養素加總摘要網格 -->
      <table style="width:100%;border-collapse:collapse;margin-bottom:12px;font-size:11.5px;text-align:center;">
        <tr style="background:#f8fafc;">
          <th style="padding:4px;border:1px solid #cbd5e1;">總熱量</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">水分</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">粗蛋白</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">粗脂肪</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">飽和脂肪</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">總碳水化合物</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">膳食纖維</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">糖質總量</th>
        </tr>
        <tr>
          <td style="padding:4px;border:1px solid #cbd5e1;font-weight:bold;color:#dc2626;">${Math.round(compSum.kcal)} kcal</td>
          <td style="padding:4px;border:1px solid #cbd5e1;">${compSum.water.toFixed(1)} g</td>
          <td style="padding:4px;border:1px solid #cbd5e1;font-weight:bold;color:#16a34a;">${compSum.protein.toFixed(1)} g</td>
          <td style="padding:4px;border:1px solid #cbd5e1;font-weight:bold;color:#d97706;">${compSum.fat.toFixed(1)} g</td>
          <td style="padding:4px;border:1px solid #cbd5e1;">${compSum.saturatedFat.toFixed(1)} g</td>
          <td style="padding:4px;border:1px solid #cbd5e1;font-weight:bold;color:#2563eb;">${compSum.carbs.toFixed(1)} g</td>
          <td style="padding:4px;border:1px solid #cbd5e1;color:#059669;">${compSum.fiber.toFixed(1)} g</td>
          <td style="padding:4px;border:1px solid #cbd5e1;">${compSum.sugars.toFixed(1)} g</td>
        </tr>
        <tr style="background:#f8fafc;">
          <th style="padding:4px;border:1px solid #cbd5e1;">鈉 (Na)</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">鉀 (K)</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">鈣 (Ca)</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">鎂 (Mg)</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">鐵 (Fe)</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">鋅 (Zn)</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">磷 (P)</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">膽固醇</th>
        </tr>
        <tr>
          <td style="padding:4px;border:1px solid #cbd5e1;">${compSum.na.toFixed(1)} mg</td>
          <td style="padding:4px;border:1px solid #cbd5e1;">${compSum.k.toFixed(1)} mg</td>
          <td style="padding:4px;border:1px solid #cbd5e1;">${compSum.ca.toFixed(1)} mg</td>
          <td style="padding:4px;border:1px solid #cbd5e1;">${compSum.mg.toFixed(1)} mg</td>
          <td style="padding:4px;border:1px solid #cbd5e1;">${compSum.fe.toFixed(1)} mg</td>
          <td style="padding:4px;border:1px solid #cbd5e1;">${compSum.zn.toFixed(1)} mg</td>
          <td style="padding:4px;border:1px solid #cbd5e1;">${compSum.p.toFixed(1)} mg</td>
          <td style="padding:4px;border:1px solid #cbd5e1;color:#e11d48;">${compSum.cholesterol.toFixed(1)} mg</td>
        </tr>
        <tr style="background:#f8fafc;">
          <th style="padding:4px;border:1px solid #cbd5e1;">維生素 A</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">維生素 D</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">維生素 E</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">維生素 K1</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">維生素 B1</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">維生素 B2</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">菸鹼素</th>
          <th style="padding:4px;border:1px solid #cbd5e1;">維生素 C</th>
        </tr>
        <tr>
          <td style="padding:4px;border:1px solid #cbd5e1;">${compSum.vitA.toFixed(1)} μg RE</td>
          <td style="padding:4px;border:1px solid #cbd5e1;font-weight:bold;color:#ea580c;">${compSum.vitD.toFixed(2)} μg</td>
          <td style="padding:4px;border:1px solid #cbd5e1;">${compSum.vitE.toFixed(2)} mg</td>
          <td style="padding:4px;border:1px solid #cbd5e1;">${compSum.vitK.toFixed(1)} μg</td>
          <td style="padding:4px;border:1px solid #cbd5e1;">${compSum.vitB1.toFixed(3)} mg</td>
          <td style="padding:4px;border:1px solid #cbd5e1;">${compSum.vitB2.toFixed(3)} mg</td>
          <td style="padding:4px;border:1px solid #cbd5e1;">${compSum.niacin.toFixed(2)} mg</td>
          <td style="padding:4px;border:1px solid #cbd5e1;font-weight:bold;color:#ea580c;">${compSum.vitC.toFixed(1)} mg</td>
        </tr>
      </table>

      <!-- DRIs 符合度速覽清單 -->
      ${dri ? `
        <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:6px;padding:8px 12px;margin-bottom:12px;font-size:11.5px;">
          <strong style="color:#166534;font-size:12px;">🎯 DRIs 第九版草案關鍵指標評估：</strong>
          <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(170px, 1fr));gap:6px;margin-top:6px;">
            <div>熱量：${Math.round(compSum.kcal)} kcal (${getDriStatusBadge(compSum.kcal, dri.kcal?.min)})</div>
            <div>蛋白質：${compSum.protein.toFixed(1)} g (${getDriStatusBadge(compSum.protein, dri.protein?.val)})</div>
            <div>總碳水化合物：${compSum.carbs.toFixed(1)} g (${getDriStatusBadge(compSum.carbs, dri.carbs?.val)})</div>
            <div>膳食纖維：${compSum.fiber.toFixed(1)} g (${getDriStatusBadge(compSum.fiber, dri.fiber?.val)})</div>
            <div>鈣 (Ca)：${compSum.ca.toFixed(1)} mg (${getDriStatusBadge(compSum.ca, dri.ca?.val)})</div>
            <div>鐵 (Fe)：${compSum.fe.toFixed(1)} mg (${getDriStatusBadge(compSum.fe, dri.fe?.val)})</div>
            <div>維生素 D：${compSum.vitD.toFixed(1)} μg (${getDriStatusBadge(compSum.vitD, dri.vitD?.val)})</div>
            <div>維生素 C：${compSum.vitC.toFixed(1)} mg (${getDriStatusBadge(compSum.vitC, dri.vitC?.val)})</div>
            <div>鈉 (Na)：${compSum.na.toFixed(1)} mg (${getDriStatusBadge(compSum.na, null, true, dri.na?.max || 2300)})</div>
          </div>
        </div>
      ` : ''}

      <!-- 六、營養師專業指導與衛教叮嚀 -->
      <div style="font-size:14px;font-weight:bold;color:#0f766e;margin:12px 0 6px;border-left:4px solid #0d9488;padding-left:8px;">六、營養師專業指導與生活衛教叮嚀</div>
      <div class="advice-box" style="border:1px solid #cbd5e1;padding:10px 14px;border-radius:6px;background:#f8fafc;font-size:12px;line-height:1.7;">
        1. <strong>規律飲食與份量控制</strong>：請依據上述各餐食物代換份數與開立克數進食，避免暴飲暴食，三餐定時定量。<br>
        2. <strong>充足水分攝取</strong>：建議每日補充飲水量至少 2000 ~ 2500 ml（或體重 × 30~35 ml），有助維持正常代謝。<br>
        3. <strong>清淡烹調與原型食物</strong>：多選擇全穀未精製雜糧、豐富色彩之多樣化蔬果；以低溫蒸、煮、滷、涼拌為主，少油炸與加工高鈉食品。<br>
        4. <strong>個人化回饋追蹤</strong>：若體重有急遽波動或身體不適，請及時與臨床專業營養團隊聯絡諮詢。
      </div>

      <!-- 頁尾 -->
      <div class="report-footer" style="margin-top:20px;padding-top:10px;border-top:1px dashed #cbd5e1;display:flex;justify-content:space-between;font-size:12px;color:#64748b;">
        <div>製表評估日期：${new Date().toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' })}</div>
        <div>諮詢專業營養師簽章：___________________________</div>
      </div>
    </div>
  `;
}

function printPrescriptionReport() {
  const contentHtml = getPrescriptionReportHtml();
  const modal = document.getElementById("modalPrescriptionReport");
  const modalBody = document.getElementById("prescriptionReportModalBody");

  // 無論在手機、平板或電腦，一律開啟高質感頁面內預覽 Modal，徹底解決彈窗阻擋與 blank 頁面問題
  if (modalBody && modal) {
    modalBody.innerHTML = contentHtml;
    const lineNotice = document.getElementById("lineInAppNotice");
    if (lineNotice) {
      lineNotice.style.display = isInAppBrowser() ? "flex" : "none";
    }
    openModal("modalPrescriptionReport");
    return;
  }

  // 若極端情況找不到 modal，才以原視窗備援
  let printWindow = window.open("", "_blank");
  if (printWindow) {
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>臨床營養諮詢衛教處方單</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Microsoft JhengHei", sans-serif; padding: 20px; color: #1e293b; line-height: 1.6; }
          .report-header { text-align: center; border-bottom: 2px solid #0d9488; padding-bottom: 12px; margin-bottom: 16px; }
          .report-header h2 { margin: 0; color: #0f766e; font-size: 20px; }
          .section-title { font-size: 15px; font-weight: bold; color: #0d9488; margin: 16px 0 8px; border-left: 4px solid #0d9488; padding-left: 8px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
          th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; font-size: 13px; }
          th { background: #f1f5f9; }
          .highlight-green { font-weight: bold; color: #16a34a; }
          .highlight-red { font-weight: bold; color: #e11d48; }
          .highlight-orange { font-weight: bold; color: #d97706; }
          .advice-box { border: 1px solid #cbd5e1; padding: 12px; border-radius: 6px; background: #f8fafc; font-size: 13px; line-height: 1.8; }
          .report-footer { margin-top: 24px; padding-top: 10px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; font-size: 13px; color: #64748b; }
        </style>
      </head>
      <body>
        ${contentHtml}
        <script>
          window.onload = function() {
            setTimeout(function() { window.print(); }, 300);
          };
        </script>
      </body>
      </html>
    `);
    printWindow.document.close();
  }
}

// 判斷是否處於 LINE, FB, IG, WeChat 等 App 內嵌瀏覽器 (In-App WebView)
function isInAppBrowser() {
  const ua = navigator.userAgent || navigator.vendor || window.opera || "";
  return /Line|FBAN|FBAV|Instagram|MicroMessenger/i.test(ua);
}

// Modal 內執行列印（相容手機列印、LINE 內嵌瀏覽器相容性引導與另存 PDF）
function doPrintPrescriptionModal() {
  // 檢測是否在 LINE 內嵌瀏覽器中，LINE In-App WebView 禁用了 window.print()
  if (isInAppBrowser()) {
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    const msg = isIOS
      ? "💡 提示：LINE 內建瀏覽器不支援直接列印功能！\n\n請點擊 LINE 畫面右下角的「...」或分享圖示，選擇【以 Safari 瀏覽器開啟】，即可正常列印或儲存為 PDF！"
      : "💡 提示：LINE 內建瀏覽器不支援直接列印功能！\n\n請點擊 LINE 畫面右上角的「⋮」選單，選擇【在 Chrome 中開啟】，即可正常列印或儲存為 PDF！";
    alert(msg);
    return;
  }

  try {
    document.body.classList.add("printing-prescription");
    window.print();
  } catch (err) {
    alert("列印功能受瀏覽器限制，請以 Safari 或 Chrome 開啟網頁列印。");
  } finally {
    setTimeout(() => {
      document.body.classList.remove("printing-prescription");
    }, 1200);
  }
}

/**
 * 國人膳食營養素參考攝取量 (DRIs) 第九版草案 比對與達成率分析
 */
let currentSelectedDriId = "19_30y_m";

function onDriAgeGroupChange(newId) {
  currentSelectedDriId = newId;
  updateAllCompositionNutrientSummary();
}

function renderDriCompliance(sum) {
  if (typeof DRIS_NINTH_EDITION === "undefined" || !Array.isArray(DRIS_NINTH_EDITION)) return;

  const select = document.getElementById("cboDriAgeGroup");
  if (select && select.children.length === 0) {
    select.innerHTML = DRIS_NINTH_EDITION.map(d => `<option value="${d.id}" ${d.id === currentSelectedDriId ? "selected" : ""}>${d.label}</option>`).join("");
  }
  if (select) {
    currentSelectedDriId = select.value || currentSelectedDriId;
  }

  const dri = DRIS_NINTH_EDITION.find(d => d.id === currentSelectedDriId) || DRIS_NINTH_EDITION[12]; // 預設 19-30 歲男
  const container = document.getElementById("driComplianceContainer");
  if (!container) return;

  // 核心指標檢核清單（涵蓋宏量、礦物質與 DRIs 所有維生素）
  const items = [
    { name: "總熱量", val: Math.round(sum.kcal), target: dri.kcal?.min, targetMax: dri.kcal?.max, unit: "kcal", note: dri.kcal?.note },
    { name: "蛋白質", val: sum.protein, target: dri.protein?.val, unit: dri.protein?.unit || "g", type: dri.protein?.type, max: dri.protein?.max },
    { name: "總碳水化合物", val: sum.carbs, target: dri.carbs?.val, unit: dri.carbs?.unit || "g", note: `${dri.carbs?.minPct || 50}-${dri.carbs?.maxPct || 65}%` },
    { name: "膳食纖維", val: sum.fiber, target: dri.fiber?.val, unit: dri.fiber?.unit || "g", type: dri.fiber?.type },
    { name: "鈉 (Sodium)", val: sum.na, max: dri.na?.max || 2300, unit: "mg", isLimit: true, type: dri.na?.type },
    { name: "鉀 (Potassium)", val: sum.k, target: dri.k?.val, unit: "mg", type: dri.k?.type },
    { name: "鈣 (Calcium)", val: sum.ca, target: dri.ca?.val, unit: "mg", type: dri.ca?.type, max: dri.ca?.max },
    { name: "鎂 (Magnesium)", val: sum.mg, target: dri.mg?.val, unit: "mg", type: dri.mg?.type, max: dri.mg?.max },
    { name: "鐵 (Iron)", val: sum.fe, target: dri.fe?.val, unit: "mg", type: dri.fe?.type, max: dri.fe?.max },
    { name: "鋅 (Zinc)", val: sum.zn, target: dri.zn?.val, unit: "mg", type: dri.zn?.type, max: dri.zn?.max },
    { name: "磷 (Phosphorus)", val: sum.p, target: dri.p?.val, unit: "mg", type: dri.p?.type, max: dri.p?.max },
    { name: "維生素 A", val: sum.vitA, target: dri.vitA?.val, unit: dri.vitA?.unit || "μg RE", type: dri.vitA?.type, max: dri.vitA?.max },
    { name: "維生素 D", val: sum.vitD, target: dri.vitD?.val, unit: dri.vitD?.unit || "μg", type: dri.vitD?.type, max: dri.vitD?.max },
    { name: "維生素 E", val: sum.vitE, target: dri.vitE?.val, unit: dri.vitE?.unit || "mg α-TE", type: dri.vitE?.type, max: dri.vitE?.max },
    { name: "維生素 K1", val: sum.vitK, target: dri.vitK?.val, unit: dri.vitK?.unit || "μg", type: dri.vitK?.type },
    { name: "維生素 C", val: sum.vitC, target: dri.vitC?.val, unit: dri.vitC?.unit || "mg", type: dri.vitC?.type, max: dri.vitC?.max },
    { name: "維生素 B1", val: sum.vitB1, target: dri.vitB1?.val, unit: dri.vitB1?.unit || "mg", type: dri.vitB1?.type },
    { name: "維生素 B2", val: sum.vitB2, target: dri.vitB2?.val, unit: dri.vitB2?.unit || "mg", type: dri.vitB2?.type },
    { name: "菸鹼素", val: sum.niacin, target: dri.niacin?.val, unit: dri.niacin?.unit || "mg NE", type: dri.niacin?.type, max: dri.niacin?.max },
    { name: "維生素 B6", val: sum.vitB6, target: dri.vitB6?.val, unit: dri.vitB6?.unit || "mg", type: dri.vitB6?.type, max: dri.vitB6?.max },
    { name: "維生素 B12", val: sum.vitB12, target: dri.vitB12?.val, unit: dri.vitB12?.unit || "μg", type: dri.vitB12?.type },
    { name: "葉酸", val: sum.folate, target: dri.folate?.val, unit: dri.folate?.unit || "μg", type: dri.folate?.type, max: dri.folate?.max }
  ];

  const cardsHtml = items.map(it => {
    const val = Number(it.val) || 0;
    let statusBadge = "";
    let rateText = "";
    let barColor = "#0d9488";
    let pct = 0;

    if (it.isLimit) {
      // 限制型營養素（如鈉）
      pct = Math.round((val / it.max) * 100);
      if (val === 0) {
        statusBadge = '<span class="badge" style="background:#f1f5f9;color:#64748b;">未計算</span>';
      } else if (val <= it.max) {
        statusBadge = '<span class="badge" style="background:#dcfce7;color:#166534;">✔ 適量安全</span>';
        barColor = "#16a34a";
      } else {
        statusBadge = '<span class="badge" style="background:#fee2e2;color:#991b1b;">⚠️ 超標注意</span>';
        barColor = "#dc2626";
      }
      rateText = `上限 ${it.max} ${it.unit} (已達 ${pct}%)`;
    } else if (it.targetMax && it.target) {
      // 區間型（如熱量）
      pct = Math.round((val / it.target) * 100);
      if (val === 0) {
        statusBadge = '<span class="badge" style="background:#f1f5f9;color:#64748b;">未計算</span>';
      } else if (val >= it.target && val <= it.targetMax) {
        statusBadge = '<span class="badge" style="background:#dcfce7;color:#166534;">✔ 符合建議</span>';
        barColor = "#16a34a";
      } else if (val < it.target) {
        statusBadge = '<span class="badge" style="background:#fef3c7;color:#92400e;">⚡ 攝取不足</span>';
        barColor = "#f59e0b";
      } else {
        statusBadge = '<span class="badge" style="background:#e0f2fe;color:#0369a1;">充足高於目標</span>';
        barColor = "#0284c7";
      }
      rateText = `目標 ${it.target}-${it.targetMax} ${it.unit} (${pct}%)`;
    } else if (it.target) {
      // 一般建議量 (RDA/AI)
      pct = Math.round((val / it.target) * 100);
      if (val === 0) {
        statusBadge = '<span class="badge" style="background:#f1f5f9;color:#64748b;">未開立</span>';
      } else if (pct >= 100) {
        statusBadge = '<span class="badge" style="background:#dcfce7;color:#166534;">✔ 達成標準</span>';
        barColor = "#16a34a";
      } else if (pct >= 70) {
        statusBadge = '<span class="badge" style="background:#fef3c7;color:#92400e;">接近標準</span>';
        barColor = "#f59e0b";
      } else {
        statusBadge = '<span class="badge" style="background:#fee2e2;color:#991b1b;">需補充</span>';
        barColor = "#ef4444";
      }
      rateText = `建議 ${it.target} ${it.unit} (${pct}%)`;
    }

    const clampedPct = Math.min(Math.max(pct, 0), 100);

    return `
      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; display: flex; flex-direction: column; justify-content: space-between; gap: 6px;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <strong style="color: #1e293b; font-size: 13px;">${it.name}</strong>
          ${statusBadge}
        </div>
        <div style="display: flex; justify-content: space-between; align-items: baseline;">
          <span style="font-size: 16px; font-weight: 800; color: #0f172a;">${typeof val === 'number' && val % 1 !== 0 ? val.toFixed(1) : val} <small style="font-size: 11px; font-weight: 500; color: #64748b;">${it.unit}</small></span>
          <span style="font-size: 11px; color: #64748b;">${rateText}</span>
        </div>
        <div style="width: 100%; background: #e2e8f0; height: 6px; border-radius: 3px; overflow: hidden;">
          <div style="width: ${clampedPct}%; background: ${barColor}; height: 100%; border-radius: 3px; transition: width 0.3s ease;"></div>
        </div>
      </div>
    `;
  }).join("");

  container.innerHTML = cardsHtml;
}

/**
 * 在指定行下方快速插入新的一列（繼承當前餐次與菜名，方便連續新增食材或菜式）
 */
function insertRecipeItemAfter(index) {
  const current = menuRecipes[index];
  const meal = current ? current.meal : (document.getElementById("cboMealFilter").value === "全部" ? "早餐" : document.getElementById("cboMealFilter").value);
  const dish = current ? current.dish : "";

  const newItem = {
    day: current?.day || currentMenuDay,
    meal: meal,
    dish: dish,
    food: "",
    category: "自訂食材",
    ex: 1,
    rawWeight: 100,
    color: "白色",
    sampleName: null
  };

  menuRecipes.splice(index + 1, 0, newItem);
  sortMenuRecipesByMealOrder();
  renderMenuRecipes();
  updateMealChipsBar();
  updateAllCompositionNutrientSummary();
}

/**
 * ==========================================
 * 食品成分資料庫樣品選取彈窗 (Sample Selector)
 * ==========================================
 */
let targetRecipeItemIndex = null;

function openSampleSelectorModal(recipeIndex) {
  targetRecipeItemIndex = recipeIndex;
  const item = menuRecipes[recipeIndex];
  if (!item) return;

  const badgeEl = document.getElementById("lblTargetMealBadge");
  const titleEl = document.getElementById("lblTargetFoodTitle");
  if (badgeEl) badgeEl.innerText = item.meal || "餐次";
  if (titleEl) titleEl.innerText = `${item.dish ? item.dish + ' — ' : ''}${item.food || '未命名食材'}`;

  const searchInput = document.getElementById("inSampleSearch");
  const catSelect = document.getElementById("cboSampleCategory");

  // 預設搜尋關鍵字為食材名稱（若包含多餘烹調字詞則精簡）
  if (searchInput) {
    searchInput.value = item.food ? item.food.replace(/炒|湯|飯|麵|清蒸|紅燒|烤|煎/g, "").trim() : "";
  }
  if (catSelect) {
    catSelect.value = "全部";
  }

  openModal("modalSampleSelector");
  filterSampleSelectorList();
}

function filterSampleSelectorList() {
  if (typeof FOOD_COMPOSITION_2025 === "undefined" || !Array.isArray(FOOD_COMPOSITION_2025)) return;

  const keyword = (document.getElementById("inSampleSearch").value || "").trim().toLowerCase();
  const cat = document.getElementById("cboSampleCategory").value;

  const filtered = FOOD_COMPOSITION_2025.filter(item => {
    const matchCat = cat === "全部" || item.Category === cat;
    const matchText = !keyword || 
      (item.Name && item.Name.toLowerCase().includes(keyword)) ||
      (item.CommonName && item.CommonName.toLowerCase().includes(keyword)) ||
      (item.Code && item.Code.toLowerCase().includes(keyword));
    return matchCat && matchText;
  });

  const countEl = document.getElementById("lblSampleCount");
  if (countEl) countEl.innerText = filtered.length.toLocaleString();

  const tbody = document.getElementById("sampleSelectorTableBody");
  if (!tbody) return;

  const currentItem = targetRecipeItemIndex !== null ? menuRecipes[targetRecipeItemIndex] : null;
  const currentSelectedSample = currentItem ? currentItem.sampleName : null;

  // 呈現前 150 筆以保證極致流暢度
  const displayItems = filtered.slice(0, 150);

  if (displayItems.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; color: #94a3b8; padding: 24px;">查無符合的樣品，請更換關鍵字或類別</td></tr>';
    return;
  }

  tbody.innerHTML = displayItems.map(item => {
    const isSelected = currentSelectedSample === item.Name;
    return `
      <tr style="${isSelected ? 'background: #f0fdf4;' : ''}">
        <td><code style="font-size: 11px;">${item.Code}</code></td>
        <td><span class="text-teal font-bold">${item.Category}</span></td>
        <td>
          <strong style="color: #0f172a;">${item.Name}</strong>
          ${isSelected ? ' <span class="badge" style="background:#10b981; color:#fff; font-size:10px; padding:1px 4px;">當前選定</span>' : ''}
        </td>
        <td class="text-muted" style="font-size: 12px;">${item.CommonName || "—"}</td>
        <td style="text-align: right;" class="val-red font-bold">${Math.round(item.Calories || 0)}</td>
        <td style="text-align: right;" class="val-green font-bold">${item.Protein ? item.Protein.toFixed(1) : 0}</td>
        <td style="text-align: right;" class="val-orange font-bold">${item.Fat ? item.Fat.toFixed(1) : 0}</td>
        <td style="text-align: right;" class="val-blue font-bold">${item.Carbs ? item.Carbs.toFixed(1) : 0}</td>
        <td style="text-align: center;">
          <button type="button" class="btn ${isSelected ? 'btn-teal' : 'btn-outline'}" style="padding: 3px 8px; font-size: 11px;" onclick="applySampleToTargetRecipe('${item.Name.replace(/'/g, "\\'")}')">
            ${isSelected ? '✔ 已選用' : '選用此樣品'}
          </button>
        </td>
      </tr>
    `;
  }).join("");
}

function clearSampleSearch() {
  const inSearch = document.getElementById("inSampleSearch");
  const cboCat = document.getElementById("cboSampleCategory");
  if (inSearch) inSearch.value = "";
  if (cboCat) cboCat.value = "全部";
  filterSampleSelectorList();
}

function applySampleToTargetRecipe(sampleName) {
  if (targetRecipeItemIndex !== null && menuRecipes[targetRecipeItemIndex]) {
    menuRecipes[targetRecipeItemIndex].sampleName = sampleName;
    updateAllCompositionNutrientSummary();
    closeModal("modalSampleSelector");
  }
}

function resetTargetSampleToAuto() {
  if (targetRecipeItemIndex !== null && menuRecipes[targetRecipeItemIndex]) {
    menuRecipes[targetRecipeItemIndex].sampleName = null;
    updateAllCompositionNutrientSummary();
    closeModal("modalSampleSelector");
  }
}


// ==========================================
// 6. 「請引導我」智慧菜單設計嚮導 (Guided Menu Wizard)
// 順序：乳製品 ➔ 蔬菜 ➔ 水果 ➔ 豆魚蛋肉類、油脂類及堅果種子
// ==========================================

const GUIDED_STEPS = [
  {
    stepIndex: 0,
    title: "開立乳製品",
    badge: "第 1 步：乳製品",
    subtitle: "步驟引導 1/4：開立乳製品（每天建議 1~2 杯優質乳品，補充蛋白質與鈣質）",
    desc: "請選擇適合的乳製品（全脂奶、低脂奶、脫脂奶、起司、乳酪等），為早餐或點心注入鈣質與優質蛋白質。",
    defaultMeal: "早餐",
    categoryFilter: (item) => {
      return item.category === "乳品類" || (item.category && item.category.includes("奶"));
    }
  },
  {
    stepIndex: 1,
    title: "開立蔬菜類",
    badge: "第 2 步：蔬菜類",
    subtitle: "步驟引導 2/4：開立蔬菜類（每餐至少 1~2 份各色蔬菜，補充膳食纖維與植化素）",
    desc: "開立深綠色與各色彩色蔬菜（如菠菜、甘藍/高麗菜、胡蘿蔔、花椰菜、菇類等），促進腸道健康並穩定血糖。",
    defaultMeal: "午餐",
    categoryFilter: (item) => {
      return item.category === "蔬菜類";
    }
  },
  {
    stepIndex: 2,
    title: "開立水果類",
    badge: "第 3 步：水果類",
    subtitle: "步驟引導 3/4：開立水果類（每天建議 2 份新鮮水果，補充維生素 C 與多酚）",
    desc: "選擇新鮮季節水果（如蘋果、奇異果、香蕉、芭樂、柑橘等），可規劃於早點、午點或隨餐食用。",
    defaultMeal: "早點",
    categoryFilter: (item) => {
      return item.category === "水果類" || (item.category && item.category.includes("水果"));
    }
  },
  {
    stepIndex: 3,
    title: "豆魚蛋肉類、油脂類及堅果種子",
    badge: "第 4 步：蛋白質與好油堅果",
    subtitle: "步驟引導 4/4：開立豆魚蛋肉類、油脂類及堅果種子（建構肌肉組織與優質脂肪酸）",
    desc: "先豆、次魚、後蛋、再肉，搭配健康植物油脂（橄欖油、芥花油）與堅果種子（核桃、杏仁等），完成全日健康營養平衡！",
    defaultMeal: "午餐",
    categoryFilter: (item) => {
      return item.category === "豆魚蛋肉" || 
             item.category === "油脂與堅果種子" || 
             (item.category && (item.category.includes("肉") || item.category.includes("豆") || item.category.includes("魚") || item.category.includes("蛋") || item.category.includes("油") || item.category.includes("堅果")));
    }
  }
];

let currentGuidedStepIndex = 0;
let wizardAddedItems = [];

function startGuidedMenuWizard() {
  startExchangeSpotlightGuide(0);
}

function renderGuidedStep() {
  const step = GUIDED_STEPS[currentGuidedStepIndex];
  if (!step) return;

  // 更新頂部步驟資訊
  const titleEl = document.getElementById("wizardStepTitleText");
  const descEl = document.getElementById("wizardStepDescText");
  const subEl = document.getElementById("wizardStepSubtitle");
  const mealSelect = document.getElementById("wizardTargetMeal");

  if (titleEl) titleEl.innerText = step.badge;
  if (descEl) descEl.innerText = step.desc;
  if (subEl) subEl.innerText = step.subtitle;
  if (mealSelect) {
    // 預設切換為該步驟推薦餐次
    mealSelect.value = step.defaultMeal;
  }

  // 渲染步驟導航進度標籤
  const navContainer = document.getElementById("wizardStepperNav");
  if (navContainer) {
    navContainer.innerHTML = GUIDED_STEPS.map((s, idx) => {
      let stateCls = "";
      if (idx === currentGuidedStepIndex) stateCls = "active";
      else if (idx < currentGuidedStepIndex) stateCls = "completed";

      return `
        <div class="wizard-step-item ${stateCls}" onclick="jumpToGuidedStep(${idx})">
          <div class="wizard-step-number">${idx < currentGuidedStepIndex ? "✓" : (idx + 1)}</div>
          <div class="wizard-step-label">${s.title}</div>
        </div>
      `;
    }).join("");
  }

  // 底部按鈕狀態
  const btnPrev = document.getElementById("btnWizardPrev");
  const btnNext = document.getElementById("btnWizardNext");

  if (btnPrev) {
    btnPrev.style.display = currentGuidedStepIndex > 0 ? "inline-block" : "none";
  }

  if (btnNext) {
    if (currentGuidedStepIndex === GUIDED_STEPS.length - 1) {
      btnNext.innerText = "🎉 完成並前往菜單開立";
      btnNext.className = "btn btn-teal";
    } else {
      btnNext.innerText = "下一步 ➔";
      btnNext.className = "btn btn-teal";
    }
  }

  // 清空搜尋框並渲染食材列表
  const searchIn = document.getElementById("wizardSearchInput");
  if (searchIn) searchIn.value = "";
  filterWizardFoodList();
  renderWizardAddedItems();
}

function filterWizardFoodList() {
  const step = GUIDED_STEPS[currentGuidedStepIndex];
  if (!step) return;

  const container = document.getElementById("wizardFoodListContainer");
  if (!container) return;

  if (typeof FOOD_EXCHANGE_DB === "undefined" || !Array.isArray(FOOD_EXCHANGE_DB)) {
    container.innerHTML = '<div style="color: #ef4444; padding: 20px;">食物代換資料庫載入中，請稍候...</div>';
    return;
  }

  const keyword = (document.getElementById("wizardSearchInput")?.value || "").trim().toLowerCase();

  const filtered = FOOD_EXCHANGE_DB.filter(item => {
    const matchCat = step.categoryFilter(item);
    if (!matchCat) return false;
    if (!keyword) return true;
    return (item.foodName && item.foodName.toLowerCase().includes(keyword)) ||
           (item.subCategory && item.subCategory.toLowerCase().includes(keyword)) ||
           (item.notes && item.notes.toLowerCase().includes(keyword));
  });

  if (filtered.length === 0) {
    container.innerHTML = '<div style="color: #94a3b8; grid-column: 1/-1; text-align: center; padding: 30px;">查無符合的食物，請嘗試其他關鍵字</div>';
    return;
  }

  container.innerHTML = filtered.map(item => {
    const p = item.protein || 0;
    const f = item.fat || 0;
    const c = item.carbs || 0;
    const kcal = item.calories || (p * 4 + f * 9 + c * 4);

    return `
      <div class="wizard-food-card" onclick="addFoodFromWizard('${item.foodName.replace(/'/g, "\\'")}', '${(item.category || "自訂").replace(/'/g, "\\'")}', ${item.rawWeight || 100})">
        <div class="wizard-food-header">
          <div class="wizard-food-name">${item.foodName}</div>
          <span class="wizard-food-badge">${item.subCategory || item.category}</span>
        </div>
        <div class="wizard-food-portion">每份份量：${item.portionDesc || (item.rawWeight + 'g')}</div>
        <div class="wizard-food-macros">
          <span>🔥 <strong>${kcal}</strong> kcal</span>
          <span>蛋 ${p}g</span>
          <span>脂 ${f}g</span>
          <span>醣 ${c}g</span>
          <span style="margin-left: auto; color: #0d9488; font-weight: 700;">➕ 加入</span>
        </div>
      </div>
    `;
  }).join("");
}

function addFoodFromWizard(foodName, category, rawWeight) {
  const mealSelect = document.getElementById("wizardTargetMeal");
  const meal = mealSelect ? mealSelect.value : "午餐";
  const fixedIngredient = getFixedIngredientOverride(foodName);
  if (fixedIngredient.category) category = fixedIngredient.category;

  // 計算顏色
  let color = fixedIngredient.color || detectFoodColor(foodName, category);

  const newRecipe = {
    meal: meal,
    dish: "",
    food: foodName,
    category: resolveRecipeCategoryWithLowNitrogen(foodName, category),
    ex: 1,
    rawWeight: rawWeight || 100,
    color: color
  };

  // 加入全域菜單
  menuRecipes.push(newRecipe);

  // 記錄於嚮導本輪加入紀錄
  wizardAddedItems.push(newRecipe);

  // 即時更新介面
  renderWizardAddedItems();
  renderMenuRecipes();
}

function renderWizardAddedItems() {
  const container = document.getElementById("wizardAddedItemsList");
  const countBadge = document.getElementById("wizardAddedCount");
  if (countBadge) countBadge.innerText = wizardAddedItems.length;

  if (!container) return;

  if (wizardAddedItems.length === 0) {
    container.innerHTML = '<div style="color: #94a3b8; text-align: center; padding: 10px;">尚未加入任何食材，請從上方點選食物加入。</div>';
    return;
  }

  container.innerHTML = wizardAddedItems.map((r, idx) => {
    return `
      <span style="display: inline-flex; align-items: center; gap: 4px; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 14px; padding: 3px 10px; margin: 3px; font-size: 12px;">
        <span style="color: #0369a1; font-weight: 600;">[${r.meal}]</span>
        <strong>${r.food}</strong> (${r.rawWeight}g)
        <button type="button" onclick="removeWizardAddedItem(${idx})" style="background: none; border: none; color: #ef4444; cursor: pointer; font-weight: bold; margin-left: 2px;">×</button>
      </span>
    `;
  }).join("");
}

function removeWizardAddedItem(idx) {
  const target = wizardAddedItems[idx];
  if (!target) return;

  // 從 menuRecipes 中移除
  const recIndex = menuRecipes.lastIndexOf(target);
  if (recIndex !== -1) {
    menuRecipes.splice(recIndex, 1);
  }

  wizardAddedItems.splice(idx, 1);
  renderWizardAddedItems();
  renderMenuRecipes();
}

function clearWizardAddedItems() {
  if (wizardAddedItems.length === 0) return;
  if (!confirm("確定要清空本次引導所加入的所有食材嗎？")) return;

  wizardAddedItems.forEach(target => {
    const recIndex = menuRecipes.lastIndexOf(target);
    if (recIndex !== -1) {
      menuRecipes.splice(recIndex, 1);
    }
  });

  wizardAddedItems = [];
  renderWizardAddedItems();
  renderMenuRecipes();
}

function jumpToGuidedStep(idx) {
  if (idx >= 0 && idx < GUIDED_STEPS.length) {
    currentGuidedStepIndex = idx;
    renderGuidedStep();
  }
}

function prevGuidedStep() {
  if (currentGuidedStepIndex > 0) {
    currentGuidedStepIndex--;
    renderGuidedStep();
  }
}

function nextGuidedStep() {
  if (currentGuidedStepIndex < GUIDED_STEPS.length - 1) {
    currentGuidedStepIndex++;
    renderGuidedStep();
  } else {
    // 完成所有引導步驟
    closeModal("modalGuidedMenuWizard");
    // 平滑切換至「菜單開立」分頁
    switchTab("tab-menu");
    alert("🎉 恭喜！引導式菜單設計已順序完成！\n\n已為您切換至「菜單開立」分頁，您可檢視完整菜單、調整克數與菜名，或查看營養素比對。");
  }
}


function addNewRecipeItem() {
  let meal = document.getElementById("cboMealFilter") ? document.getElementById("cboMealFilter").value : "早餐";
  if (meal === "全部") meal = "早餐";

  const newItem = {
    day: currentMenuDay,
    meal: meal,
    dish: "",
    food: "",
    category: "自訂食材",
    ex: 1,
    rawWeight: 100,
    color: "白色",
    sampleName: null
  };

  menuRecipes.push(newItem);
  sortMenuRecipesByMealOrder();
  renderMenuRecipes();
  updateMealChipsBar();
  updateAllCompositionNutrientSummary();
}

// ==========================================
// 遊戲式聚光燈開菜單引導 (Exchange Table Spotlight Guide)
// ==========================================
const EXCHANGE_SPOTLIGHT_STEPS = [
  {
    key: "dairy",
    icon: "🥛",
    title: "第 1 步：設定乳品類",
    categories: ["全脂奶", "低脂奶", "脫脂奶"],
    desc: "請先在亮起的「乳品類」選擇適合的種類（建議優先低脂或脫脂奶），填入每日「設計份數」與「各餐份數」。每日飲食指南建議每天 1 杯（240 毫升）。",
    nutrientFocus: "dairy"
  },
  {
    key: "vegetable",
    icon: "🥦",
    title: "第 2 步：設定蔬菜類",
    categories: ["蔬菜類"],
    desc: "接著在亮起的「蔬菜類」填入每日設計份數（建議每天 3 ～ 8 份），並分配到午、晚餐或其他餐次。每份蔬菜含 5g 醣類與 1g 蛋白質。",
    nutrientFocus: "vegetable"
  },
  {
    key: "fruit",
    icon: "🍎",
    title: "第 3 步：設定水果類",
    categories: ["水果類"],
    desc: "接著在亮起的「水果類」填入每日設計份數（建議每天 2 ～ 6 份，控糖個案通常設計 2 份），每份含 15g 醣類。",
    nutrientFocus: "fruit"
  },
  {
    key: "grain",
    icon: "🍚",
    title: "第 4 步：設定全穀雜糧類",
    categories: ["穀物雜糧類", "米食類", "麵食類", "低氮澱粉"],
    desc: "扣除前三步（乳品、蔬菜、水果）已提供的醣類後，將剩餘的目標醣類克數除以 15g，即可填入「全穀雜糧類」的設計份數並分配各餐！",
    nutrientFocus: "carb"
  },
  {
    key: "protein",
    icon: "🍗",
    title: "第 5 步：設定豆魚蛋肉類",
    categories: ["豆魚蛋肉類(低脂)", "豆魚蛋肉類(中脂)", "豆魚蛋肉類(高脂)"],
    desc: "扣除乳品、蔬菜與全穀雜糧已提供的蛋白質後，將剩餘的目標蛋白質克數除以 7g，優先分配至「低脂」與「中脂」豆魚蛋肉類！",
    nutrientFocus: "protein"
  },
  {
    key: "oil",
    icon: "🫒",
    title: "第 6 步：設定油脂與堅果種子類",
    categories: ["油脂類", "堅果種子類"],
    desc: "最後扣除乳品與豆魚蛋肉類已提供的脂肪後，將剩餘目標脂肪克數除以 5g，建議先配置堅果種子類 1 ～ 2 份，其餘分配至烹調油脂類！",
    nutrientFocus: "fat"
  }
];

let exchangeSpotlightActive = false;
let exchangeSpotlightStepIdx = 0;
let exchangeSpotlightRaf = null;

function ensureExchangeSpotlightDom() {
  if (document.getElementById("exchangeSpotlightRoot")) return;
  const root = document.createElement("div");
  root.id = "exchangeSpotlightRoot";
  root.className = "guide-spotlight-root";
  root.innerHTML = `
    <div class="guide-mask-panel" id="guideMaskTop"></div>
    <div class="guide-mask-panel" id="guideMaskBottom"></div>
    <div class="guide-mask-panel" id="guideMaskLeft"></div>
    <div class="guide-mask-panel" id="guideMaskRight"></div>
    <div class="guide-spotlight-ring" id="guideSpotlightRing"></div>
    <div class="guide-pointer-arrow" id="guidePointerArrow">
      <div class="guide-pointer-badge">👆 請在此填入份數</div>
      <div class="guide-pointer-icon">⬇</div>
    </div>
    <div class="guide-coachmark-card" id="guideCoachmarkCard" role="dialog" aria-live="polite">
      <div class="guide-coachmark-header">
        <div class="guide-step-pill" id="guideStepPill">步驟 1 / 6</div>
        <div class="guide-step-dots" id="guideStepDots"></div>
        <button type="button" class="guide-close-btn" onclick="closeExchangeSpotlight()" title="結束引導 (Esc)">✕</button>
      </div>
      <div class="guide-coachmark-title" id="guideCoachmarkTitle"></div>
      <div class="guide-coachmark-desc" id="guideCoachmarkDesc"></div>
      <div class="guide-live-hint" id="guideLiveHint"></div>
      <div class="guide-coachmark-footer">
        <button type="button" class="guide-btn guide-btn-ghost" id="guideBtnPrev" onclick="prevExchangeSpotlightStep()">← 上一步</button>
        <div class="guide-footer-right">
          <button type="button" class="guide-btn guide-btn-skip" onclick="closeExchangeSpotlight()">結束引導</button>
          <button type="button" class="guide-btn guide-btn-next" id="guideBtnNext" onclick="nextExchangeSpotlightStep()">下一步 →</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  // 點擊暗處遮罩不關閉（避免誤觸），但支援 Esc 關閉
  window.addEventListener("keydown", (e) => {
    if (exchangeSpotlightActive && e.key === "Escape") {
      closeExchangeSpotlight();
    }
  });
  window.addEventListener("scroll", scheduleExchangeSpotlightReposition, true);
  window.addEventListener("resize", scheduleExchangeSpotlightReposition);
}

function scheduleExchangeSpotlightReposition() {
  if (!exchangeSpotlightActive) return;
  if (exchangeSpotlightRaf) cancelAnimationFrame(exchangeSpotlightRaf);
  exchangeSpotlightRaf = requestAnimationFrame(() => {
    positionExchangeSpotlight();
  });
}

function getSpotlightTargetRows(step) {
  if (!step) return [];
  const allRows = Array.from(document.querySelectorAll("#exchangeTableBody tr"));
  return allRows.filter(tr => {
    const cat = tr.getAttribute("data-category") || "";
    return step.categories.includes(cat);
  });
}

function startExchangeSpotlightGuide(startIdx = 0) {
  // 確保切換到第 2 頁「食物代換表」
  if (typeof switchTab === "function") {
    switchTab("tab-exchange");
  }
  ensureExchangeSpotlightDom();
  exchangeSpotlightActive = true;
  exchangeSpotlightStepIdx = Math.max(0, Math.min(startIdx, EXCHANGE_SPOTLIGHT_STEPS.length - 1));

  const root = document.getElementById("exchangeSpotlightRoot");
  if (root) root.classList.add("active");

  renderExchangeSpotlightStep(true);
}

function closeExchangeSpotlight(goToMenuTab = false) {
  exchangeSpotlightActive = false;
  const root = document.getElementById("exchangeSpotlightRoot");
  if (root) root.classList.remove("active");
  document.querySelectorAll("#exchangeTableBody tr.guide-active-row").forEach(tr => {
    tr.classList.remove("guide-active-row");
  });
  if (goToMenuTab && typeof switchTab === "function") {
    switchTab("tab-menu");
  }
}

function prevExchangeSpotlightStep() {
  if (exchangeSpotlightStepIdx > 0) {
    exchangeSpotlightStepIdx--;
    renderExchangeSpotlightStep(true);
  }
}

function nextExchangeSpotlightStep() {
  if (exchangeSpotlightStepIdx < EXCHANGE_SPOTLIGHT_STEPS.length - 1) {
    exchangeSpotlightStepIdx++;
    renderExchangeSpotlightStep(true);
  } else {
    closeExchangeSpotlight(false);
  }
}

function jumpExchangeSpotlightStep(idx) {
  if (idx >= 0 && idx < EXCHANGE_SPOTLIGHT_STEPS.length) {
    exchangeSpotlightStepIdx = idx;
    renderExchangeSpotlightStep(true);
  }
}

function renderExchangeSpotlightStep(shouldScroll = false) {
  if (!exchangeSpotlightActive) return;
  const step = EXCHANGE_SPOTLIGHT_STEPS[exchangeSpotlightStepIdx];
  if (!step) return;

  // 高亮目前步驟的表格列
  document.querySelectorAll("#exchangeTableBody tr.guide-active-row").forEach(tr => {
    tr.classList.remove("guide-active-row");
  });
  const targetRows = getSpotlightTargetRows(step);
  targetRows.forEach(tr => tr.classList.add("guide-active-row"));

  // 更新卡片文字與進度點點
  const pill = document.getElementById("guideStepPill");
  const title = document.getElementById("guideCoachmarkTitle");
  const desc = document.getElementById("guideCoachmarkDesc");
  const dots = document.getElementById("guideStepDots");
  const btnPrev = document.getElementById("guideBtnPrev");
  const btnNext = document.getElementById("guideBtnNext");

  if (pill) pill.innerText = `步驟 ${exchangeSpotlightStepIdx + 1} / ${EXCHANGE_SPOTLIGHT_STEPS.length}`;
  if (title) title.innerText = `${step.icon} ${step.title}`;
  if (desc) desc.innerText = step.desc;
  if (dots) {
    dots.innerHTML = EXCHANGE_SPOTLIGHT_STEPS.map((s, idx) => {
      const cls = idx === exchangeSpotlightStepIdx ? "active" : (idx < exchangeSpotlightStepIdx ? "done" : "");
      return `<button type="button" class="guide-dot ${cls}" title="${s.title}" onclick="jumpExchangeSpotlightStep(${idx})"></button>`;
    }).join("");
  }
  if (btnPrev) btnPrev.style.visibility = exchangeSpotlightStepIdx === 0 ? "hidden" : "visible";
  if (btnNext) {
    btnNext.innerText = exchangeSpotlightStepIdx === EXCHANGE_SPOTLIGHT_STEPS.length - 1
      ? "🎉 完成菜單設計"
      : "下一步 →";
  }

  updateSpotlightLiveHint();

  if (shouldScroll && targetRows.length > 0) {
    targetRows[0].scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => {
      positionExchangeSpotlight();
      // 自動聚焦到第一個輸入框，方便直接鍵盤輸入
      const preferredRow = targetRows.find(tr => {
        const inp = tr.querySelector(".design-ex-input");
        return inp && parseFloat(inp.value) > 0;
      }) || targetRows[0];
      const input = preferredRow?.querySelector(".design-ex-input");
      if (input) {
        input.focus({ preventScroll: true });
        input.select?.();
      }
    }, 320);
  }
  positionExchangeSpotlight();
}

function updateSpotlightLiveHint() {
  if (!exchangeSpotlightActive) return;
  const hintEl = document.getElementById("guideLiveHint");
  const step = EXCHANGE_SPOTLIGHT_STEPS[exchangeSpotlightStepIdx];
  if (!hintEl || !step) return;

  const targetKcal = parseFloat(document.getElementById("inTargetKcal")?.value) || 2000;
  const ratioC = parseFloat(document.getElementById("inRatioC")?.value) || 55;
  const ratioP = parseFloat(document.getElementById("inRatioP")?.value) || 15;
  const ratioF = parseFloat(document.getElementById("inRatioF")?.value) || 30;

  const targetC = (targetKcal * ratioC / 100) / 4;
  const targetP = (targetKcal * ratioP / 100) / 4;
  const targetF = (targetKcal * ratioF / 100) / 9;

  // 計算目前全表與「非本步驟」已用克數
  let stepEx = 0;
  let otherC = 0, otherP = 0, otherF = 0;
  let totalC = 0, totalP = 0, totalF = 0, totalKcal = 0;

  exchangesData.forEach(item => {
    const ex = Number(item.ex) || 0;
    const c = ex * item.c;
    const p = ex * item.p;
    const f = ex * item.f;
    totalC += c;
    totalP += p;
    totalF += f;
    totalKcal += ex * item.kcal;

    if (step.categories.includes(item.category)) {
      stepEx += ex;
    } else {
      otherC += c;
      otherP += p;
      otherF += f;
    }
  });

  const fmt = (v) => Number.isInteger(v) ? String(v) : v.toFixed(1).replace(/\.0$/, "");
  let html = "";

  if (step.nutrientFocus === "dairy") {
    html = `<span>📊 目前已設定乳品類：<strong>${fmt(stepEx)} 份</strong></span><span>🎯 建議：1 ～ 2 份（目標熱量 ${Math.round(targetKcal)} kcal）</span>`;
  } else if (step.nutrientFocus === "vegetable") {
    html = `<span>📊 目前已設定蔬菜類：<strong>${fmt(stepEx)} 份</strong></span><span>🎯 建議：3 ～ 8 份（已累計熱量 ${Math.round(totalKcal)} kcal）</span>`;
  } else if (step.nutrientFocus === "fruit") {
    html = `<span>📊 目前已設定水果類：<strong>${fmt(stepEx)} 份</strong></span><span>🎯 建議：2 ～ 6 份（目前已設計醣類 ${totalC.toFixed(0)} / ${targetC.toFixed(0)} g）</span>`;
  } else if (step.nutrientFocus === "carb") {
    const remC = Math.max(0, targetC - otherC);
    const sugEx = Math.round((remC / 15) * 2) / 2;
    const diffC = targetC - totalC;
    html = `<span>🧮 剩餘可分配醣類：<strong>${remC.toFixed(1)} g</strong>（建議約 <strong>${fmt(sugEx)} 份</strong>全穀雜糧）</span><span>📊 目前本類已填 ${fmt(stepEx)} 份（醣類差額 ${diffC >= 0 ? "+" : ""}${diffC.toFixed(1)} g）</span>`;
  } else if (step.nutrientFocus === "protein") {
    const remP = Math.max(0, targetP - otherP);
    const sugEx = Math.round((remP / 7) * 2) / 2;
    const diffP = targetP - totalP;
    html = `<span>🧮 剩餘可分配蛋白質：<strong>${remP.toFixed(1)} g</strong>（建議約 <strong>${fmt(sugEx)} 份</strong>豆魚蛋肉）</span><span>📊 目前本類已填 ${fmt(stepEx)} 份（蛋白質差額 ${diffP >= 0 ? "+" : ""}${diffP.toFixed(1)} g）</span>`;
  } else if (step.nutrientFocus === "fat") {
    const remF = Math.max(0, targetF - otherF);
    const sugEx = Math.round((remF / 5) * 2) / 2;
    const diffF = targetF - totalF;
    html = `<span>🧮 剩餘可分配脂肪：<strong>${remF.toFixed(1)} g</strong>（建議約 <strong>${fmt(sugEx)} 份</strong>油脂與堅果）</span><span>📊 目前總熱量：<strong>${Math.round(totalKcal)} / ${Math.round(targetKcal)} kcal</strong>（脂肪差額 ${diffF >= 0 ? "+" : ""}${diffF.toFixed(1)} g）</span>`;
  }

  hintEl.innerHTML = html;
}

function positionExchangeSpotlight() {
  if (!exchangeSpotlightActive) return;
  const step = EXCHANGE_SPOTLIGHT_STEPS[exchangeSpotlightStepIdx];
  const rows = getSpotlightTargetRows(step);
  if (rows.length === 0) return;

  const firstRect = rows[0].getBoundingClientRect();
  const lastRect = rows[rows.length - 1].getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 4;

  const top = Math.max(0, firstRect.top - pad);
  const left = Math.max(0, firstRect.left - pad);
  const right = Math.min(vw, firstRect.right + pad);
  const bottom = Math.min(vh, lastRect.bottom + pad);
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);

  const maskTop = document.getElementById("guideMaskTop");
  const maskBottom = document.getElementById("guideMaskBottom");
  const maskLeft = document.getElementById("guideMaskLeft");
  const maskRight = document.getElementById("guideMaskRight");
  const ring = document.getElementById("guideSpotlightRing");
  const arrow = document.getElementById("guidePointerArrow");
  const card = document.getElementById("guideCoachmarkCard");

  if (maskTop) {
    maskTop.style.top = "0px";
    maskTop.style.left = "0px";
    maskTop.style.width = `${vw}px`;
    maskTop.style.height = `${top}px`;
  }
  if (maskBottom) {
    maskBottom.style.top = `${bottom}px`;
    maskBottom.style.left = "0px";
    maskBottom.style.width = `${vw}px`;
    maskBottom.style.height = `${Math.max(0, vh - bottom)}px`;
  }
  if (maskLeft) {
    maskLeft.style.top = `${top}px`;
    maskLeft.style.left = "0px";
    maskLeft.style.width = `${left}px`;
    maskLeft.style.height = `${height}px`;
  }
  if (maskRight) {
    maskRight.style.top = `${top}px`;
    maskRight.style.left = `${right}px`;
    maskRight.style.width = `${Math.max(0, vw - right)}px`;
    maskRight.style.height = `${height}px`;
  }
  if (ring) {
    ring.style.top = `${top}px`;
    ring.style.left = `${left}px`;
    ring.style.width = `${width}px`;
    ring.style.height = `${height}px`;
  }

  // 指示箭頭指向亮起區域的設計份數輸入框上方
  const designInput = rows[0].querySelector(".design-ex-input");
  if (arrow && designInput) {
    const inpRect = designInput.getBoundingClientRect();
    const arrowLeft = inpRect.left + inpRect.width / 2;
    const arrowTop = Math.max(12, top - 54);
    arrow.style.left = `${arrowLeft}px`;
    arrow.style.top = `${arrowTop}px`;
    arrow.style.display = "flex";
  }

  // 遊戲提示卡自動選擇放在亮起區下方或上方
  if (card) {
    const cardWidth = Math.min(540, vw - 24);
    card.style.width = `${cardWidth}px`;
    const cardHeight = card.offsetHeight || 200;
    const spaceBelow = vh - bottom;
    const spaceAbove = top;

    let cardTop;
    if (spaceBelow >= cardHeight + 18) {
      cardTop = bottom + 14;
    } else if (spaceAbove >= cardHeight + 68) {
      cardTop = top - cardHeight - 62;
    } else {
      cardTop = Math.max(12, Math.min(vh - cardHeight - 12, bottom + 12));
    }

    const centerLeft = left + (width - cardWidth) / 2;
    const cardLeft = Math.max(12, Math.min(vw - cardWidth - 12, centerLeft));
    card.style.top = `${cardTop}px`;
    card.style.left = `${cardLeft}px`;
  }
}
