import assert from "node:assert/strict";
import test from "node:test";
import {
  beginConstruction,
  buyMaterials,
  cancelConstruction,
  cancelManualAssembly,
  createInitialState,
  installManualPart,
  placeBuilding,
  restoreState,
  selectManualPart,
  selectProduct,
  sellStock,
  startManualAssembly,
  tick,
  unlockSkill
} from "../game-engine.mjs";

const manualPartIds = ["pcb", "core", "memory", "thermal", "cooler", "fans", "power"];

function finishManualBuild(state) {
  assert.equal(startManualAssembly(state).ok, true);
  for (const partId of manualPartIds) {
    assert.equal(selectManualPart(state, partId).ok, true);
    const result = installManualPart(state, partId);
    assert.equal(result.ok, true);
  }
}

function sellOneRetroGpu(state) {
  assert.equal(buyMaterials(state, "retro").ok, true);
  finishManualBuild(state);
  return sellStock(state, "retro");
}

test("the player orders old GPU parts, installs every component, then sells the finished card", () => {
  const state = createInitialState();
  assert.equal(state.cash, 5000);
  assert.equal(state.partsInventory.retro, 0);
  assert.equal(state.buildings.length, 0);

  assert.equal(buyMaterials(state, "retro").cost, 2300);
  assert.equal(state.cash, 2700);
  finishManualBuild(state);
  assert.equal(state.products.retro, 1);
  assert.equal(state.totalMade, 1);

  const sale = sellStock(state, "retro");
  assert.equal(sale.earned, 7400);
  assert.equal(sale.research, 1);
  assert.equal(state.cash, 10100);
  assert.equal(state.skillPoints, 1);
});

test("manual assembly requires the right parts in order and returns the kit if cancelled", () => {
  const state = createInitialState();
  buyMaterials(state, "retro");
  startManualAssembly(state);
  assert.equal(selectManualPart(state, "core").reason, "wrong-part");
  assert.equal(installManualPart(state, "pcb").reason, "not-selected");
  assert.equal(selectManualPart(state, "pcb").ok, true);
  assert.equal(installManualPart(state, "core").reason, "wrong-part");
  assert.equal(state.manualJob.stepIndex, 0);

  assert.equal(state.partsInventory.retro, 0);
  assert.equal(cancelManualAssembly(state), true);
  assert.equal(state.partsInventory.retro, 1);
  assert.equal(state.manualJob, null);
});

test("selling multiple old GPUs funds automation research and factory equipment", () => {
  const state = createInitialState();
  for (let count = 0; count < 3; count += 1) {
    const sale = sellOneRetroGpu(state);
    assert.equal(sale.earned, 7400);
  }
  assert.equal(state.cash, 20300);
  assert.equal(state.skillPoints, 3);

  assert.equal(unlockSkill(state, "automation").ok, true);
  assert.equal(unlockSkill(state, "robotics").ok, true);
  assert.equal(beginConstruction(state, "parts-printer").ok, true);
  assert.equal(placeBuilding(state, 1, 1).ok, true);
  assert.equal(beginConstruction(state, "pick-place").ok, true);
  assert.equal(placeBuilding(state, 3, 1).ok, true);
  assert.equal(state.buildings.length, 2);

  const events = [];
  for (let second = 0; second < 34; second += 1) events.push(...tick(state));
  assert.ok(events.some((event) => event.type === "parts-arrived"));
  assert.ok(events.some((event) => event.type === "gpu-produced"));
  assert.ok(state.products.retro >= 1);
});

test("research gates next-generation designs and higher-value part orders", () => {
  const state = createInitialState();
  state.skillPoints = 5;
  state.cash = 30000;
  assert.equal(selectProduct(state, "gaming").reason, "locked");
  assert.equal(unlockSkill(state, "nextgen").reason, "prerequisite");
  assert.equal(unlockSkill(state, "automation").ok, true);
  assert.equal(unlockSkill(state, "nextgen").ok, true);
  assert.equal(selectProduct(state, "gaming").ok, true);
  assert.equal(buyMaterials(state, "gaming").cost, 7600);
  finishManualBuild(state);
  assert.equal(state.products.gaming, 1);
  assert.equal(sellStock(state, "gaming").earned, 22000);
});

test("building placement rejects occupied and reserved tiles and cancellation refunds payment", () => {
  const state = createInitialState();
  state.skillPoints = 3;
  state.cash = 12000;
  unlockSkill(state, "automation");
  unlockSkill(state, "robotics");
  beginConstruction(state, "pick-place");
  assert.equal(placeBuilding(state, 2, 2).reason, "workbench");
  assert.equal(placeBuilding(state, 7, 7).reason, "shipping");
  assert.equal(placeBuilding(state, 3, 3).ok, true);

  const cashBefore = state.cash;
  assert.equal(beginConstruction(state, "pick-place").ok, true);
  assert.equal(placeBuilding(state, 3, 3).reason, "occupied");
  assert.equal(cancelConstruction(state), true);
  assert.equal(state.cash, cashBefore);
});

test("restoring an in-progress automated GPU does not consume its component set twice", () => {
  const state = createInitialState();
  state.skillPoints = 3;
  state.cash = 10000;
  state.partsInventory.retro = 3;
  unlockSkill(state, "automation");
  unlockSkill(state, "robotics");
  beginConstruction(state, "pick-place");
  placeBuilding(state, 4, 2);
  tick(state);
  const setsAfterJobStarts = state.partsInventory.retro;

  const restored = restoreState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.partsInventory.retro, setsAfterJobStarts);
  assert.equal(restored.buildings[0].job.productId, "retro");
});
