export const GRID_WIDTH = 8;
export const GRID_HEIGHT = 8;
export const SHIPPING_TILE = { x: 7, y: 7 };
export const WORKBENCH_TILE = { x: 2, y: 2 };
export const WORKBENCH = { x: 2.5, y: 2.5 };
export const MANUAL_PARTS = [
  { id: "pcb", label: "회로 기판" },
  { id: "core", label: "GPU 코어" },
  { id: "memory", label: "메모리 칩" },
  { id: "thermal", label: "써멀 패드" },
  { id: "cooler", label: "방열판" },
  { id: "fans", label: "쿨링 팬" },
  { id: "power", label: "전원부" }
];

export const PRODUCTS = [
  {
    id: "retro",
    name: "RETRO GPU",
    label: "구형 그래픽카드",
    partsPrice: 2300,
    price: 7400,
    seconds: 13,
    research: 1,
    requiredSkill: null,
    color: "#83d69c",
    memory: "4 GB GDDR5",
    parts: ["레트로 PCB", "구형 GPU 코어", "GDDR5 메모리", "실리콘 써멀 패드", "알루미늄 방열판", "듀얼 쿨링 팬", "6핀 전원부"]
  },
  {
    id: "gaming",
    name: "GAMING GPU",
    label: "차세대 게이밍 그래픽카드",
    partsPrice: 7600,
    price: 22000,
    seconds: 21,
    research: 2,
    requiredSkill: "nextgen",
    color: "#69cced",
    memory: "16 GB GDDR6X",
    parts: ["게이밍 PCB", "차세대 GPU 코어", "GDDR6X 메모리", "고밀도 써멀 패드", "베이퍼 챔버", "트리플 쿨링 팬", "12V 전원부"]
  },
  {
    id: "ai",
    name: "AI ACCELERATOR",
    label: "AI 연산 가속기",
    partsPrice: 26000,
    price: 75000,
    seconds: 34,
    research: 4,
    requiredSkill: "ai",
    color: "#c29af7",
    memory: "32 GB HBM",
    parts: ["AI 가속기 PCB", "AI 연산 코어", "HBM 메모리 스택", "액체 금속 써멀", "수랭 방열판", "블로워 냉각 장치", "고전력 전원부"]
  }
];

export const SKILLS = [
  { id: "automation", name: "자동화 입문", cost: 1, requires: [], description: "부품 프린터와 자동 생산 연구를 시작합니다." },
  { id: "robotics", name: "조립 로봇", cost: 2, requires: ["automation"], description: "부품을 자동 장착해 GPU를 만드는 로봇을 해금합니다." },
  { id: "logistics", name: "스마트 물류", cost: 2, requires: ["automation"], description: "컨베이어를 설치해 자동 조립 속도를 높입니다." },
  { id: "nextgen", name: "차세대 GPU 설계", cost: 4, requires: ["automation"], description: "새 부품을 주문해 게이밍 GPU를 제작합니다." },
  { id: "diagnostics", name: "정밀 냉각·검수", cost: 3, requires: ["robotics"], description: "냉각 설비와 품질 검수기를 해금합니다." },
  { id: "ai", name: "AI 가속기 설계", cost: 8, requires: ["robotics", "nextgen", "diagnostics"], description: "최고급 AI ACCELERATOR 설계도를 해금합니다." }
];

export const BUILDINGS = [
  { id: "parts-printer", name: "부품 프린터", price: 2300, skill: "automation", description: "선택한 GPU 부품 세트를 자동 발주합니다. 18초마다 운영비가 듭니다." },
  { id: "pick-place", name: "픽앤플레이스 로봇", price: 4200, skill: "robotics", description: "부품 세트를 소비해 선택한 GPU를 자동 조립합니다." },
  { id: "conveyor", name: "컨베이어 벨트", price: 1400, skill: "logistics", description: "벨트 하나마다 자동 조립 속도가 10% 빨라집니다." },
  { id: "cooling-rig", name: "정밀 냉각 설비", price: 3600, skill: "diagnostics", description: "조립 시간을 줄이고 판매가를 5% 높입니다." },
  { id: "quality-lab", name: "품질 검수기", price: 4800, skill: "diagnostics", description: "판매 전에 자동 검수해 GPU 판매가를 10% 높입니다." }
];

const PRODUCT_BY_ID = new Map(PRODUCTS.map((product) => [product.id, product]));
const SKILL_BY_ID = new Map(SKILLS.map((skill) => [skill.id, skill]));
const BUILDING_BY_ID = new Map(BUILDINGS.map((building) => [building.id, building]));
const MAX_PARTS_SETS = 20;

export function createInitialState() {
  return {
    version: 2,
    cash: 5000,
    skillPoints: 0,
    partsInventory: Object.fromEntries(PRODUCTS.map((product) => [product.id, 0])),
    products: Object.fromEntries(PRODUCTS.map((product) => [product.id, 0])),
    unlockedSkills: [],
    buildings: [],
    selectedProduct: "retro",
    manualJob: null,
    placement: null,
    player: { x: 5.6, y: 4.8, target: null },
    totalMade: 0,
    totalSold: 0,
    buildingSequence: 0
  };
}

export function hasSkill(state, skillId) {
  return state.unlockedSkills.includes(skillId);
}

export function isProductUnlocked(state, productId) {
  const product = PRODUCT_BY_ID.get(productId);
  return Boolean(product && (!product.requiredSkill || hasSkill(state, product.requiredSkill)));
}

export function selectProduct(state, productId) {
  if (state.manualJob) return { ok: false, reason: "busy" };
  if (!isProductUnlocked(state, productId)) return { ok: false, reason: "locked" };
  state.selectedProduct = productId;
  return { ok: true };
}

export function buyMaterials(state, productId, quantity = 1) {
  const product = PRODUCT_BY_ID.get(productId);
  if (!product || !isProductUnlocked(state, productId)) return { ok: false, reason: "locked" };
  if (!Number.isSafeInteger(quantity) || quantity < 1) return { ok: false, reason: "quantity" };
  if (state.partsInventory[productId] + quantity > MAX_PARTS_SETS) return { ok: false, reason: "capacity" };
  const cost = quantity * product.partsPrice;
  if (state.cash < cost) return { ok: false, reason: "cash" };
  state.cash -= cost;
  state.partsInventory[productId] += quantity;
  return { ok: true, quantity, cost, productId };
}

export function startManualAssembly(state) {
  if (state.manualJob) return { ok: false, reason: "busy" };
  const productId = state.selectedProduct;
  if (!isProductUnlocked(state, productId)) return { ok: false, reason: "locked" };
  if (state.partsInventory[productId] < 1) return { ok: false, reason: "parts" };
  state.partsInventory[productId] -= 1;
  state.manualJob = { productId, stepIndex: 0, selectedPart: null };
  return { ok: true, productId };
}

export function selectManualPart(state, partId) {
  const currentPart = MANUAL_PARTS[state.manualJob?.stepIndex];
  if (!state.manualJob) return { ok: false, reason: "no-job" };
  if (!currentPart || currentPart.id !== partId) return { ok: false, reason: "wrong-part" };
  state.manualJob.selectedPart = partId;
  return { ok: true };
}

export function installManualPart(state, partId) {
  const job = state.manualJob;
  if (!job) return { ok: false, reason: "no-job" };
  const currentPart = MANUAL_PARTS[job.stepIndex];
  if (!job.selectedPart) return { ok: false, reason: "not-selected" };
  if (!currentPart || currentPart.id !== partId || job.selectedPart !== partId) return { ok: false, reason: "wrong-part" };

  job.stepIndex += 1;
  job.selectedPart = null;
  if (job.stepIndex < MANUAL_PARTS.length) return { ok: true, complete: false, stepIndex: job.stepIndex };

  const productId = job.productId;
  state.products[productId] += 1;
  state.totalMade += 1;
  state.manualJob = null;
  return { ok: true, complete: true, productId };
}

export function cancelManualAssembly(state) {
  if (!state.manualJob) return false;
  state.partsInventory[state.manualJob.productId] += 1;
  state.manualJob = null;
  return true;
}

export function sellStock(state, productId) {
  const product = PRODUCT_BY_ID.get(productId);
  const quantity = state.products[productId] || 0;
  if (!product || quantity < 1) return { ok: false, reason: "empty" };
  const coolingCount = state.buildings.filter((building) => building.type === "cooling-rig").length;
  const qualityCount = state.buildings.filter((building) => building.type === "quality-lab").length;
  const multiplier = 1 + Math.min(coolingCount, 3) * .05 + Math.min(qualityCount, 3) * .1;
  const earned = Math.floor(quantity * product.price * multiplier);
  const research = quantity * product.research;
  state.products[productId] = 0;
  state.cash += earned;
  state.skillPoints += research;
  state.totalSold += quantity;
  return { ok: true, quantity, earned, research };
}

export function unlockSkill(state, skillId) {
  const skill = SKILL_BY_ID.get(skillId);
  if (!skill) return { ok: false, reason: "unknown" };
  if (hasSkill(state, skillId)) return { ok: false, reason: "unlocked" };
  if (!skill.requires.every((required) => hasSkill(state, required))) return { ok: false, reason: "prerequisite" };
  if (state.skillPoints < skill.cost) return { ok: false, reason: "points" };
  state.skillPoints -= skill.cost;
  state.unlockedSkills.push(skillId);
  return { ok: true };
}

export function beginConstruction(state, buildingId) {
  const building = BUILDING_BY_ID.get(buildingId);
  if (!building) return { ok: false, reason: "unknown" };
  if (state.placement) return { ok: false, reason: "placing" };
  if (!hasSkill(state, building.skill)) return { ok: false, reason: "locked" };
  if (state.cash < building.price) return { ok: false, reason: "cash" };
  state.cash -= building.price;
  state.placement = buildingId;
  return { ok: true };
}

export function placeBuilding(state, x, y) {
  const type = state.placement;
  if (!type || !BUILDING_BY_ID.has(type)) return { ok: false, reason: "not-placing" };
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= GRID_WIDTH || y >= GRID_HEIGHT) {
    return { ok: false, reason: "outside" };
  }
  if (x === SHIPPING_TILE.x && y === SHIPPING_TILE.y) return { ok: false, reason: "shipping" };
  if (x === WORKBENCH_TILE.x && y === WORKBENCH_TILE.y) return { ok: false, reason: "workbench" };
  if (state.buildings.some((building) => building.x === x && building.y === y)) return { ok: false, reason: "occupied" };
  const building = { id: `building-${state.buildingSequence + 1}`, type, x, y, progress: 0, job: null };
  state.buildings.push(building);
  state.buildingSequence += 1;
  state.placement = null;
  return { ok: true, building };
}

export function cancelConstruction(state) {
  if (!state.placement) return false;
  state.cash += BUILDING_BY_ID.get(state.placement).price;
  state.placement = null;
  return true;
}

export function tick(state) {
  const events = [];
  const product = PRODUCT_BY_ID.get(state.selectedProduct);

  for (const building of state.buildings) {
    if (building.type !== "parts-printer" || !product) continue;
    building.progress = Math.min(building.progress + 1, 18);
    const stockCap = state.buildings.some((item) => item.type === "pick-place") ? 3 : 2;
    const restockCost = Math.ceil(product.partsPrice * .55);
    if (building.progress >= 18 && state.partsInventory[product.id] < stockCap && state.cash >= restockCost) {
      state.cash -= restockCost;
      state.partsInventory[product.id] += 1;
      building.progress = 0;
      events.push({ type: "parts-arrived", productId: product.id, buildingId: building.id });
    }
  }

  const conveyors = state.buildings.filter((building) => building.type === "conveyor").length;
  const coolingRigs = state.buildings.filter((building) => building.type === "cooling-rig").length;
  const speedMultiplier = Math.max(.4, 1 - Math.min(conveyors, 5) * .1 - Math.min(coolingRigs, 3) * .05);
  for (const building of state.buildings) {
    if (building.type !== "pick-place") continue;
    if (building.job) {
      building.job.remaining -= 1;
      if (building.job.remaining <= 0) {
        state.products[building.job.productId] += 1;
        state.totalMade += 1;
        events.push({ type: "gpu-produced", productId: building.job.productId, buildingId: building.id });
        building.job = null;
      }
      continue;
    }

    if (!product || !isProductUnlocked(state, product.id) || state.partsInventory[product.id] < 1) continue;
    state.partsInventory[product.id] -= 1;
    building.job = { productId: product.id, remaining: Math.max(1, Math.ceil(product.seconds * speedMultiplier)) };
  }

  return events;
}

export function restoreState(saved) {
  const state = createInitialState();
  if (!saved || typeof saved !== "object" || saved.version !== state.version) return state;

  const safeInteger = (value, fallback, maximum = Number.MAX_SAFE_INTEGER) =>
    Number.isSafeInteger(value) && value >= 0 ? Math.min(value, maximum) : fallback;
  state.cash = safeInteger(saved.cash, state.cash);
  state.skillPoints = safeInteger(saved.skillPoints, 0);
  state.totalMade = safeInteger(saved.totalMade, 0);
  state.totalSold = safeInteger(saved.totalSold, 0);

  if (Array.isArray(saved.unlockedSkills)) {
    for (const skill of SKILLS) {
      if (saved.unlockedSkills.includes(skill.id) && skill.requires.every((required) => hasSkill(state, required))) {
        state.unlockedSkills.push(skill.id);
      }
    }
  }

  for (const product of PRODUCTS) {
    state.partsInventory[product.id] = safeInteger(saved.partsInventory?.[product.id], 0, MAX_PARTS_SETS);
    state.products[product.id] = safeInteger(saved.products?.[product.id], 0);
  }

  if (Array.isArray(saved.buildings)) {
    const occupied = new Set();
    for (const candidate of saved.buildings) {
      if (!candidate || !BUILDING_BY_ID.has(candidate.type)) continue;
      const { x, y, type } = candidate;
      const key = `${x},${y}`;
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= GRID_WIDTH || y >= GRID_HEIGHT) continue;
      if ((x === SHIPPING_TILE.x && y === SHIPPING_TILE.y) || occupied.has(key)) continue;
      if (!hasSkill(state, BUILDING_BY_ID.get(type).skill)) continue;
      occupied.add(key);
      const building = {
        id: typeof candidate.id === "string" ? candidate.id : `building-${state.buildings.length + 1}`,
        type,
        x,
        y,
        progress: safeInteger(candidate.progress, 0, 18),
        job: null
      };
      if (type === "pick-place" && candidate.job && isProductUnlocked(state, candidate.job.productId)) {
        building.job = {
          productId: candidate.job.productId,
          remaining: Math.max(1, safeInteger(candidate.job.remaining, 1))
        };
      }
      state.buildings.push(building);
    }
  }
  state.buildingSequence = Math.max(state.buildings.length, safeInteger(saved.buildingSequence, 0));

  if (PRODUCT_BY_ID.has(saved.selectedProduct) && isProductUnlocked(state, saved.selectedProduct)) {
    state.selectedProduct = saved.selectedProduct;
  }
  if (saved.manualJob && isProductUnlocked(state, saved.manualJob.productId)) {
    const stepIndex = safeInteger(saved.manualJob.stepIndex, 0, MANUAL_PARTS.length - 1);
    const currentPart = MANUAL_PARTS[stepIndex];
    state.manualJob = {
      productId: saved.manualJob.productId,
      stepIndex,
      selectedPart: saved.manualJob.selectedPart === currentPart.id ? currentPart.id : null
    };
  }
  if (saved.player && typeof saved.player === "object") {
    const position = (value, fallback) => typeof value === "number" && Number.isFinite(value)
      ? Math.max(.2, Math.min(GRID_WIDTH - .2, value))
      : fallback;
    state.player = {
      x: position(saved.player.x, state.player.x),
      y: position(saved.player.y, state.player.y),
      target: saved.player.target && Number.isFinite(saved.player.target.x) && Number.isFinite(saved.player.target.y)
        ? { x: position(saved.player.target.x, state.player.x), y: position(saved.player.target.y, state.player.y) }
        : null
    };
  }
  if (typeof saved.placement === "string" && BUILDING_BY_ID.has(saved.placement) &&
      hasSkill(state, BUILDING_BY_ID.get(saved.placement).skill)) {
    state.placement = saved.placement;
  }

  return state;
}
