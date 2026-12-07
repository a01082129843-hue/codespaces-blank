import {
  BUILDINGS,
  MANUAL_PARTS,
  PRODUCTS,
  SKILLS,
  WORKBENCH,
  beginConstruction,
  buyMaterials,
  cancelConstruction,
  cancelManualAssembly,
  createInitialState,
  hasSkill,
  installManualPart,
  isProductUnlocked,
  placeBuilding,
  restoreState,
  selectManualPart,
  selectProduct,
  sellStock,
  startManualAssembly,
  tick,
  unlockSkill
} from "./game-engine.mjs";
import { createFactoryWorld } from "./factory-world.mjs";

const SAVE_KEY = "gpu-factory-save-v2";
const tabContent = document.getElementById("tab-content");
const toast = document.getElementById("toast");
const tabs = [...document.querySelectorAll("[data-tab]")];
let state = loadGame();
let activeTab = "work";
let world;
let toastTimer = 0;
let saveWarningShown = false;
let autoSaveCounter = 0;

function money(amount) {
  return `₩${new Intl.NumberFormat("ko-KR").format(amount)}`;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("show"), 2600);
}

function loadGame() {
  try {
    const saved = localStorage.getItem(SAVE_KEY);
    return saved ? restoreState(JSON.parse(saved)) : createInitialState();
  } catch (error) {
    console.error("Could not load the saved factory.", error);
    window.setTimeout(() => showToast("저장 데이터를 읽지 못해 새 공장으로 시작합니다."), 0);
    return createInitialState();
  }
}

function saveGame() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    saveWarningShown = false;
  } catch (error) {
    console.error("Could not save the factory.", error);
    if (!saveWarningShown) {
      saveWarningShown = true;
      showToast("공장 저장에 실패했습니다. 브라우저 저장 공간을 확인해 주세요.");
    }
  }
}

function getSelectedProduct() {
  return PRODUCTS.find((product) => product.id === state.selectedProduct) || PRODUCTS[0];
}

function getBuilding(id) {
  return BUILDINGS.find((building) => building.id === id);
}

function getSkill(id) {
  return SKILLS.find((skill) => skill.id === id);
}

function renderAll() {
  updateHud();
  renderTabs();
  renderPanel();
  updatePlacementHint();
  updateProximity();
  saveGame();
}

function updateHud() {
  document.getElementById("cash-value").textContent = money(state.cash);
  document.getElementById("research-value").textContent = `${state.skillPoints} SP`;
  document.getElementById("made-value").textContent = `${new Intl.NumberFormat("ko-KR").format(state.totalMade)} 대`;
  document.getElementById("building-count").textContent = `설비 ${state.buildings.length}개`;

  const isRobotWorking = state.buildings.some((building) => building.type === "pick-place" && building.job);
  const hasPrinter = state.buildings.some((building) => building.type === "parts-printer");
  const status = state.placement
    ? "건설 위치 선택 중"
    : state.buildings.length === 0
      ? "수제작 작업장"
      : isRobotWorking
        ? "GPU 자동 생산 중"
        : hasPrinter
          ? "부품 자동 발주 중"
          : "공장 가동 대기";
  document.getElementById("factory-status").textContent = status;
}

function renderTabs() {
  for (const tab of tabs) {
    const selected = tab.dataset.tab === activeTab;
    tab.classList.toggle("active", selected);
    tab.setAttribute("aria-selected", String(selected));
  }
}

function renderPanel() {
  if (activeTab === "work") renderWorkPanel();
  else if (activeTab === "research") renderResearchPanel();
  else renderBuildPanel();
}

function renderManualAssembly(job, product) {
  const currentPart = MANUAL_PARTS[job.stepIndex];
  const isSelected = job.selectedPart === currentPart.id;
  const hitAreas = [
    { x: 65, y: 48, width: 400, height: 140 },
    { x: 222, y: 88, width: 94, height: 70 },
    { x: 142, y: 63, width: 58, height: 33 },
    { x: 141, y: 139, width: 58, height: 31 },
    { x: 194, y: 56, width: 197, height: 26 },
    { x: 202, y: 76, width: 178, height: 103 },
    { x: 385, y: 39, width: 77, height: 38 }
  ];
  const target = hitAreas[job.stepIndex];
  const installed = (step) => job.stepIndex > step;
  const partsList = MANUAL_PARTS.map((part, index) => {
    const done = index < job.stepIndex;
    const current = index === job.stepIndex;
    return `
      <button class="assembly-part${done ? " done" : ""}${current ? " current" : ""}" type="button"
        data-action="select-part" data-id="${part.id}" data-key="part-${part.id}" ${current ? "" : "disabled"}>
        <span class="assembly-check">${done ? "✓" : String(index + 1).padStart(2, "0")}</span>
        <span><strong>${product.parts[index]}</strong><small>${part.label}</small></span>
        <span class="part-action">${done ? "장착됨" : current ? isSelected ? "선택됨" : "선택" : "대기"}</span>
      </button>`;
  }).join("");

  return `
    <div class="manual-build">
      <div class="manual-heading">
        <div><span class="micro-label">HAND ASSEMBLY · ${String(job.stepIndex + 1).padStart(2, "0")} / ${MANUAL_PARTS.length}</span>
          <h3>${product.name} 수제작</h3></div>
        <button class="text-button" type="button" data-action="cancel-manual" data-key="cancel-manual">취소</button>
      </div>
      <p class="manual-instruction">${isSelected ? "그래픽카드 그림의 초록색 표시 위치를 클릭하세요." : `다음 부품을 선택하세요: ${product.parts[job.stepIndex]}`}</p>
      <svg class="assembly-board" viewBox="0 0 520 230" role="img" aria-label="그래픽카드 부품을 한 단계씩 장착하는 작업대">
        <defs>
          <linearGradient id="manual-pcb" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#285b49"/><stop offset="1" stop-color="#132c28"/></linearGradient>
          <linearGradient id="manual-metal" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#75838b"/><stop offset="1" stop-color="#252e36"/></linearGradient>
          <radialGradient id="manual-fan"><stop stop-color="#a8f17a"/><stop offset=".18" stop-color="#435b4c"/><stop offset="1" stop-color="#182229"/></radialGradient>
        </defs>
        <ellipse cx="263" cy="197" rx="206" ry="15" fill="#05090b" opacity=".55"/>
        <path d="M75 64 414 48 463 70 447 169 111 185 63 162Z" fill="#0c1215" stroke="#718178" stroke-width="3"/>
        <path d="M81 69 407 54 452 74 436 162 115 178 72 157Z" fill="url(#manual-pcb)" stroke="#85a58b" stroke-width="2"/>
        <path d="M88 76h325m-321 8h90m142 0h101M80 151h78m185 0h87" fill="none" stroke="#87c38b" stroke-opacity=".23" stroke-width="2"/>
        <path d="M208 182h120v10H208z" fill="#c6b67d"/>
        <path d="M217 182v10m12-10v10m12-10v10m12-10v10m12-10v10m12-10v10m12-10v10m12-10v10m12-10v10" stroke="#6b6549" stroke-width="2"/>
        <g opacity="${installed(0) ? 1 : .08}">
          <path d="M83 70h322" fill="none" stroke="#d7e3c9" stroke-width="2"/>
          <text x="105" y="106" fill="#e1ead7" font-size="8" font-family="sans-serif" letter-spacing="2">PCB · ${product.name}</text>
        </g>
        <g opacity="${installed(1) ? 1 : .08}">
          <rect x="229" y="91" width="83" height="62" rx="6" fill="#b6ae82" stroke="#efe2b6" stroke-width="3"/>
          <rect x="237" y="99" width="67" height="46" rx="4" fill="#26302d"/>
          <text x="270" y="127" text-anchor="middle" fill="#e1e9d8" font-size="10" font-family="sans-serif" font-weight="700">GPU CORE</text>
        </g>
        <g opacity="${installed(2) ? 1 : .08}" fill="#242c30" stroke="#c1b27b" stroke-width="2">
          <rect x="151" y="72" width="48" height="27" rx="3"/><rect x="324" y="72" width="48" height="27" rx="3"/>
          <rect x="151" y="145" width="48" height="27" rx="3"/><rect x="324" y="145" width="48" height="27" rx="3"/>
          <text x="175" y="89" fill="#e2e7d8" stroke="none" text-anchor="middle" font-size="7" font-family="sans-serif">VRAM</text>
          <text x="348" y="89" fill="#e2e7d8" stroke="none" text-anchor="middle" font-size="7" font-family="sans-serif">VRAM</text>
        </g>
        <g opacity="${installed(3) ? .78 : .08}" fill="#b1ef78">
          <rect x="147" y="68" width="57" height="6" rx="2"/><rect x="320" y="68" width="57" height="6" rx="2"/>
          <rect x="147" y="170" width="57" height="5" rx="2"/><rect x="320" y="170" width="57" height="5" rx="2"/>
        </g>
        <g opacity="${installed(4) ? 1 : .08}" fill="url(#manual-metal)" stroke="#9eaaab" stroke-width="2">
          <path d="M192 60h204v18H192zM192 158h204v17H192z"/>
          <path d="M199 62v14m12-14v14m12-14v14m12-14v14m12-14v14m12-14v14m12-14v14m12-14v14m12-14v14m12-14v14m12-14v14m12-14v14m12-14v14m12-14v14m12-14v14"/>
        </g>
        <g opacity="${installed(5) ? 1 : .08}" stroke="#8b9b9e" stroke-width="2">
          <circle cx="247" cy="115" r="43" fill="url(#manual-fan)"/><circle cx="350" cy="115" r="43" fill="url(#manual-fan)"/>
          <path d="M247 78v74m-37-37h74m66-37v74m-37-37h74" stroke="#d4e5cf" stroke-opacity=".45"/>
          <circle cx="247" cy="115" r="8" fill="#a4ef75" stroke="#e0ffc5"/><circle cx="350" cy="115" r="8" fill="#a4ef75" stroke="#e0ffc5"/>
        </g>
        <g opacity="${installed(6) ? 1 : .08}">
          <path d="M382 47h69v30h-69z" fill="#141b20" stroke="#d5ddcf" stroke-width="2"/>
          <path d="M391 54h52v15h-52z" fill="#b9ad79"/>
          <path d="M398 57v9m10-9v9m10-9v9m10-9v9m9-9v9" stroke="#373d31" stroke-width="2"/>
        </g>
        <g class="assembly-target${isSelected ? " active" : ""}" data-action="install-part" data-id="${currentPart.id}" role="button" tabindex="0" aria-label="${product.parts[job.stepIndex]} 장착 위치">
          <rect x="${target.x}" y="${target.y}" width="${target.width}" height="${target.height}" rx="7"/>
        </g>
        <text x="75" y="217" fill="#bac8bf" font-size="8" font-family="sans-serif" letter-spacing="1.5">${product.name} · CUSTOM BUILD</text>
      </svg>
      <div class="assembly-parts">${partsList}</div>
      <p class="small-note">왼쪽에서 현재 부품을 선택한 뒤, 그래픽카드의 초록색 장착 영역을 클릭하세요.</p>
    </div>`;
}

function renderWorkPanel() {
  const selected = getSelectedProduct();
  const job = state.manualJob;
  const activeProduct = job
    ? PRODUCTS.find((product) => product.id === job.productId) || selected
    : selected;
  const kitRows = selected.parts.map((part) => `<span class="kit-part"><i></i>${part}</span>`).join("");
  const productCards = PRODUCTS.map((product) => {
    const unlocked = isProductUnlocked(state, product.id);
    const chosen = product.id === selected.id;
    const requirement = product.requiredSkill ? getSkill(product.requiredSkill).name : "초기 설계도";
    return `
      <article class="product-card${chosen ? " selected" : ""}${unlocked ? "" : " locked"}">
        <button class="product-select" type="button" data-action="select-product" data-id="${product.id}" data-key="product-${product.id}" ${unlocked && !job ? "" : "disabled"}>
          <span class="product-swatch" style="--product-color:${product.color}" aria-hidden="true">▰</span>
          <span class="product-main"><strong>${product.name}</strong><small>${unlocked ? product.label : `설계 잠김 · ${requirement}`}</small></span>
          <span class="product-tag">${chosen ? "선택됨" : unlocked ? "선택" : "잠김"}</span>
        </button>
        <div class="product-stats"><span>부품 세트 <strong>${money(product.partsPrice)}</strong></span><span>판매가 <strong>${money(product.price)}</strong></span></div>
      </article>`;
  }).join("");
  const partInventory = PRODUCTS.map((product) =>
    `<div class="stock-row"><span>${product.name} 부품 세트</span><strong>${state.partsInventory[product.id]} 세트</strong></div>`).join("");
  const productsInStock = PRODUCTS.map((product) =>
    `<div class="stock-row"><span>${product.name}</span><strong>${state.products[product.id]} 대</strong></div>`).join("");
  const saleButtons = PRODUCTS.map((product) =>
    `<button class="sell-stock-button" type="button" data-action="sell-stock" data-id="${product.id}" data-key="sell-${product.id}" ${state.products[product.id] < 1 ? "disabled" : ""}>
      <span>${product.name} 판매</span><strong>${state.products[product.id]}대 · ${money(product.price)} / 대</strong></button>`).join("");
  const manualButtonText = job
    ? "수제작 진행 중"
    : world.isNearWorkbench()
      ? "작업대에서 조립 시작"
      : "작업대로 이동하기";

  tabContent.innerHTML = `
    <div class="panel-heading">
      <div><h2>부품 주문 · 수제작</h2><p>부품 세트를 주문하고 작업대에서 하나씩 조립하세요.</p></div>
      <span class="micro-label">WORKSHOP</span>
    </div>
    <div class="section-caption"><span>제작할 그래픽카드</span><small>상위 설계도는 연구로 해금</small></div>
    <div class="product-list">${productCards}</div>
    <div class="kit-preview"><div class="kit-preview-title">부품 세트 구성 · ${selected.name}</div><div class="kit-part-list">${kitRows}</div></div>
    <div class="section-caption"><span>부품 창고</span><small>필요한 모델의 부품을 직접 주문</small></div>
    <div class="inventory-line"><span>${selected.name} 부품 세트</span><strong>${state.partsInventory[selected.id]} 세트</strong></div>
    <div class="button-row">
      <button class="secondary-button" type="button" data-action="buy-parts" data-id="${selected.id}" data-key="buy-parts" ${state.cash < selected.partsPrice || state.partsInventory[selected.id] >= 20 || job ? "disabled" : ""}>부품 세트 주문 · ${money(selected.partsPrice)}</button>
      <button class="primary-button" type="button" data-action="start-manual" data-key="start-manual" ${job ? "disabled" : ""}>${manualButtonText}</button>
    </div>
    <div id="workbench-range" class="work-hint">${job
      ? "부품을 선택하고 그래픽카드의 표시 위치에 장착하세요."
      : world.isNearWorkbench()
        ? "작업대에 도착했습니다. E 키 또는 조립 버튼으로 시작하세요."
        : "WASD/방향키로 이동하거나 작업대를 클릭해 이동하세요. 가까이 가서 E를 누르면 조립을 시작합니다."}</div>
    ${job ? renderManualAssembly(job, activeProduct) : ""}
    <div class="section-caption"><span>완성품 출하 대기</span><small>판매하면 자금과 연구 포인트 획득</small></div>
    <div class="stock-list">${productsInStock}</div>
    <div class="stock-list">${saleButtons}</div>`;
}

function renderResearchPanel() {
  const skillCards = SKILLS.map((skill) => {
    const unlocked = hasSkill(state, skill.id);
    const prerequisitesMet = skill.requires.every((required) => hasSkill(state, required));
    const canUnlock = !unlocked && prerequisitesMet && state.skillPoints >= skill.cost;
    const requirement = skill.requires.length
      ? `선행 연구: ${skill.requires.map((required) => getSkill(required).name).join(" · ")}`
      : "선행 연구 없음";
    const status = unlocked
      ? "해금 완료"
      : !prerequisitesMet
        ? requirement
        : state.skillPoints < skill.cost
          ? `연구 포인트 ${skill.cost} 필요`
          : "연구 가능";
    return `
      <article class="skill-card${unlocked ? " unlocked" : ""}${prerequisitesMet ? "" : " locked"}">
        <div class="skill-card-top"><h3>${skill.name}</h3><span class="skill-cost">${unlocked ? "완료" : `${skill.cost} SP`}</span></div>
        <p>${skill.description}</p><span class="skill-state">${status}</span>
        <button class="${canUnlock ? "primary-button" : "secondary-button"}" type="button" data-action="unlock-skill" data-id="${skill.id}" data-key="skill-${skill.id}" ${canUnlock ? "" : "disabled"}>${unlocked ? "해금됨 ✓" : "연구하기"}</button>
      </article>`;
  }).join("");
  tabContent.innerHTML = `
    <div class="panel-heading"><div><h2>기술 연구</h2><p>GPU를 판매해 SP를 모으고 생산 기술을 해금하세요.</p></div><span class="micro-label">${state.skillPoints} SP</span></div>
    <div class="skill-list">${skillCards}</div>
    <p class="small-note">자동화 입문 → 조립 로봇 → 차세대 설계 → AI 가속기 순으로 공장을 확장하세요.</p>`;
}

function renderBuildPanel() {
  const cards = BUILDINGS.map((building) => {
    const unlocked = hasSkill(state, building.skill);
    const canBuild = unlocked && state.cash >= building.price && !state.placement;
    const installed = state.buildings.filter((item) => item.type === building.id).length;
    const requirement = getSkill(building.skill).name;
    const status = !unlocked ? `해금 필요 · ${requirement}` : state.cash < building.price ? "자금 부족" : `${installed}개 설치됨`;
    return `
      <article class="build-card${unlocked ? " available" : " locked"}">
        <div class="build-card-top"><h3>${building.name}</h3><span class="build-cost">${money(building.price)}</span></div>
        <p>${building.description}</p><span class="build-status">${status}</span>
        <button class="${canBuild ? "primary-button" : "secondary-button"}" type="button" data-action="build" data-id="${building.id}" data-key="build-${building.id}" ${canBuild ? "" : "disabled"}>
          ${state.placement === building.id ? "배치할 타일을 클릭하세요" : "설비 구매 및 배치"}
        </button>
      </article>`;
  }).join("");
  const placing = state.placement ? getBuilding(state.placement) : null;
  tabContent.innerHTML = `
    <div class="panel-heading"><div><h2>공장 건설</h2><p>설비를 구매한 다음, 빈 부지 타일을 클릭해 배치하세요.</p></div><span class="micro-label">BUILD</span></div>
    ${placing ? `<p class="work-hint">배치 모드: ${placing.name} · 부지 타일 클릭 · ESC로 취소</p>` : ""}
    <div class="build-list">${cards}</div>
    <p class="small-note">부품 프린터·픽앤플레이스·컨베이어·냉각·검수 설비로 생산을 자동화하세요.</p>`;
}

function updatePlacementHint() {
  const hint = document.getElementById("placement-hint");
  if (!state.placement) {
    hint.hidden = true;
    return;
  }
  hint.hidden = false;
  hint.textContent = `${getBuilding(state.placement).name} 배치 중 · 부지의 빈 타일을 클릭 (ESC 취소)`;
}

function updateProximity() {
  const near = world.isNearWorkbench();
  const status = document.getElementById("workbench-range");
  if (status && !state.manualJob) {
    status.textContent = near
      ? "작업대에 도착했습니다. E 키 또는 조립 버튼으로 시작하세요."
      : "WASD/방향키로 이동하거나 작업대를 클릭해 이동하세요. 가까이 가서 E를 누르면 조립을 시작합니다.";
  }
  const button = tabContent.querySelector('[data-action="start-manual"]');
  if (button && !state.manualJob) button.textContent = near ? "작업대에서 조립 시작" : "작업대로 이동하기";
}

function handlePanelClick(event) {
  const button = event.target.closest("[data-action]");
  if (!button || button.disabled) return;
  const action = button.dataset.action;
  let result;

  if (action === "select-product") {
    result = selectProduct(state, button.dataset.id);
    if (result.ok) showToast(`${getSelectedProduct().name} 설계도를 선택했습니다.`);
    else showEngineError(result.reason);
  } else if (action === "buy-parts") {
    result = buyMaterials(state, button.dataset.id);
    if (result.ok) showToast(`${PRODUCTS.find((product) => product.id === result.productId).name} 부품 세트를 주문했습니다 · ${money(result.cost)}`);
    else showEngineError(result.reason);
  } else if (action === "start-manual") {
    startWorkAtBench();
    return;
  } else if (action === "select-part") {
    result = selectManualPart(state, button.dataset.id);
    if (result.ok) {
      const product = PRODUCTS.find((item) => item.id === state.manualJob.productId);
      showToast(`${product.parts[state.manualJob.stepIndex]} 선택됨. 표시된 장착 영역을 클릭하세요.`);
    } else showEngineError(result.reason);
  } else if (action === "install-part") {
    result = installManualPart(state, button.dataset.id);
    if (result.ok && result.complete) {
      showToast(`${PRODUCTS.find((product) => product.id === result.productId).name} 제작 완료! 이제 판매할 수 있습니다.`);
    } else if (result.ok) {
      const product = PRODUCTS.find((item) => item.id === state.manualJob.productId);
      showToast(`${product.parts[state.manualJob.stepIndex]} 장착 완료.`);
    } else showEngineError(result.reason);
  } else if (action === "cancel-manual") {
    if (cancelManualAssembly(state)) showToast("수제작을 취소하고 부품 세트를 창고로 돌려보냈습니다.");
  } else if (action === "sell-stock") {
    result = sellStock(state, button.dataset.id);
    if (result.ok) showToast(`${result.quantity}대 판매 · ${money(result.earned)} 획득 · ${result.research} SP 획득`);
    else showEngineError(result.reason);
  } else if (action === "unlock-skill") {
    result = unlockSkill(state, button.dataset.id);
    if (result.ok) showToast(`${getSkill(button.dataset.id).name} 연구 완료!`);
    else showEngineError(result.reason);
  } else if (action === "build") {
    result = beginConstruction(state, button.dataset.id);
    if (result.ok) showToast(`${getBuilding(button.dataset.id).name} 구매 완료. 배치할 타일을 클릭하세요.`);
    else showEngineError(result.reason);
  } else {
    return;
  }

  renderAll();
}

function startWorkAtBench() {
  if (state.manualJob) {
    showToast("현재 그래픽카드 수제작을 진행 중입니다.");
    return;
  }
  if (!world.isNearWorkbench()) {
    world.moveToWorkbench();
    activeTab = "work";
    renderTabs();
    renderPanel();
    showToast("캐릭터가 작업대로 이동합니다. 가까이 가면 E를 눌러 조립을 시작하세요.");
    return;
  }
  const result = startManualAssembly(state);
  if (!result.ok) {
    showEngineError(result.reason);
    return;
  }
  activeTab = "work";
  showToast("수제작 시작! 부품을 선택해 보드에 하나씩 장착하세요.");
  renderAll();
}

function interactWithWorkbench() {
  if (!world.isNearWorkbench()) {
    world.moveToWorkbench();
    activeTab = "work";
    renderTabs();
    renderPanel();
    showToast("작업대까지 이동합니다. 도착하면 E 키를 다시 누르세요.");
    return;
  }
  if (state.manualJob) {
    activeTab = "work";
    renderTabs();
    renderPanel();
    showToast("목록에서 부품을 선택하고 그래픽카드의 표시 위치를 클릭하세요.");
    return;
  }
  startWorkAtBench();
}

function handleWorldClick(cell, target) {
  if (state.placement) {
    const result = placeBuilding(state, cell.x, cell.y);
    if (result.ok) {
      showToast(`${getBuilding(result.building.type).name} 설치 완료!`);
      renderAll();
    } else showEngineError(result.reason);
    return;
  }
  if (target === "workbench") {
    activeTab = "work";
    renderTabs();
    renderPanel();
    showToast("캐릭터가 수제작 작업대로 이동합니다.");
  } else if (target) {
    if (target.type === "pick-place" && target.job) {
      const product = PRODUCTS.find((item) => item.id === target.job.productId);
      showToast(`${product.name} 자동 조립 중 · ${target.job.remaining}초 남음`);
    } else if (target.type === "parts-printer") {
      showToast(`부품 프린터 · ${target.progress}/18초 · ${state.partsInventory[state.selectedProduct]} 세트 보유`);
    } else {
      showToast(`${getBuilding(target.type).name} · ${getBuilding(target.type).description}`);
    }
  }
}

function handleEscape() {
  if (state.placement && cancelConstruction(state)) {
    renderAll();
    showToast("건설을 취소하고 자금을 돌려받았습니다.");
  } else if (state.manualJob && cancelManualAssembly(state)) {
    renderAll();
    showToast("수제작을 취소하고 부품 세트를 창고로 돌려보냈습니다.");
  }
}

function handleTick() {
  const events = tick(state);
  updateHud();
  if (events.length) {
    for (const event of events) {
      if (event.type === "parts-arrived") {
        showToast(`${PRODUCTS.find((product) => product.id === event.productId).name} 부품 세트가 프린터에서 나왔습니다.`);
      } else if (event.type === "gpu-produced") {
        showToast(`조립 로봇이 ${PRODUCTS.find((product) => product.id === event.productId).name} 한 대를 완성했습니다.`);
      }
    }
    renderPanel();
    saveGame();
  }
  autoSaveCounter += 1;
  if (autoSaveCounter >= 5) {
    autoSaveCounter = 0;
    saveGame();
  }
}

for (const tab of tabs) {
  tab.addEventListener("click", () => {
    activeTab = tab.dataset.tab;
    renderTabs();
    renderPanel();
  });
}
tabContent.addEventListener("click", handlePanelClick);
document.getElementById("new-game").addEventListener("click", () => {
  if (!window.confirm("저장된 공장을 지우고 새 공장을 시작할까요?")) return;
  state = createInitialState();
  activeTab = "work";
  renderAll();
  showToast("새 공장입니다. 초기 자금으로 구형 GPU 부품 세트를 주문하세요.");
});
window.addEventListener("beforeunload", saveGame);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") saveGame();
});
window.setInterval(handleTick, 1000);

world = createFactoryWorld(
  document.getElementById("factory-canvas"),
  () => state,
  handleWorldClick,
  interactWithWorkbench,
  handleEscape,
  updateProximity
);
renderAll();
