import { BUILDINGS, GRID_HEIGHT, GRID_WIDTH, PRODUCTS, SHIPPING_TILE, WORKBENCH } from "./game-engine.mjs";

const WIDTH = 960;
const HEIGHT = 620;
const TILE_W = 80;
const TILE_H = 42;
const ORIGIN_X = WIDTH / 2;
const ORIGIN_Y = 132;
const BENCH_TILE = { x: 2, y: 2 };

export function createFactoryWorld(canvas, getState, onCellClick, onInteract, onEscape, onProximityChange) {
  const context = canvas.getContext("2d");
  const pressedKeys = new Set();
  let rotation = 0;
  let hoverCell = null;
  let previousFrame = 0;
  let previousProximity = null;

  function isNearWorkbench() {
    const player = getState().player;
    return Math.hypot(player.x - WORKBENCH.x, player.y - WORKBENCH.y) <= 1.35;
  }

  function moveToWorkbench() {
    getState().player.target = { x: 3.45, y: 2.5 };
  }

  function rotateCoordinates(x, y) {
    if (rotation === 1) return { x: GRID_WIDTH - y, y: x };
    if (rotation === 2) return { x: GRID_WIDTH - x, y: GRID_HEIGHT - y };
    if (rotation === 3) return { x: y, y: GRID_HEIGHT - x };
    return { x, y };
  }

  function unrotateCoordinates(x, y) {
    if (rotation === 1) return { x: y, y: GRID_WIDTH - x };
    if (rotation === 2) return { x: GRID_WIDTH - x, y: GRID_HEIGHT - y };
    if (rotation === 3) return { x: GRID_HEIGHT - y, y: x };
    return { x, y };
  }

  function project(x, y, z = 0) {
    const point = rotateCoordinates(x, y);
    return {
      x: ORIGIN_X + (point.x - point.y) * TILE_W / 2,
      y: ORIGIN_Y + (point.x + point.y) * TILE_H / 2 - z * 30
    };
  }

  function cellFromPointer(event) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const screenX = ((event.clientX - rect.left) / rect.width) * WIDTH;
    const screenY = ((event.clientY - rect.top) / rect.height) * HEIGHT;
    const dx = (screenX - ORIGIN_X) * 2 / TILE_W;
    const dy = (screenY - ORIGIN_Y) * 2 / TILE_H;
    const rotated = { x: (dx + dy) / 2, y: (dy - dx) / 2 };
    const base = unrotateCoordinates(rotated.x, rotated.y);
    const cell = { x: Math.floor(base.x), y: Math.floor(base.y) };
    return cell.x >= 0 && cell.y >= 0 && cell.x < GRID_WIDTH && cell.y < GRID_HEIGHT ? cell : null;
  }

  function handleCanvasClick(event) {
    const cell = cellFromPointer(event);
    if (!cell) return;
    const state = getState();
    if (!state.placement && cell.x === BENCH_TILE.x && cell.y === BENCH_TILE.y) {
      moveToWorkbench();
      onCellClick(cell, "workbench");
      return;
    }
    const building = state.buildings.find((item) => item.x === cell.x && item.y === cell.y);
    if (!state.placement && building) {
      onCellClick(cell, building);
      return;
    }
    if (state.placement) {
      onCellClick(cell, null);
      return;
    }
    state.player.target = { x: cell.x + .5, y: cell.y + .5 };
  }

  function handlePointerMove(event) {
    hoverCell = cellFromPointer(event);
  }

  function movePlayer(deltaSeconds) {
    const player = getState().player;
    let dx = 0;
    let dy = 0;
    if (pressedKeys.has("a") || pressedKeys.has("arrowleft")) dx -= 1;
    if (pressedKeys.has("d") || pressedKeys.has("arrowright")) dx += 1;
    if (pressedKeys.has("w") || pressedKeys.has("arrowup")) dy -= 1;
    if (pressedKeys.has("s") || pressedKeys.has("arrowdown")) dy += 1;

    if (dx || dy) player.target = null;
    else if (player.target) {
      dx = player.target.x - player.x;
      dy = player.target.y - player.y;
      if (Math.hypot(dx, dy) < .07) {
        player.x = player.target.x;
        player.y = player.target.y;
        player.target = null;
        return;
      }
    }
    if (!dx && !dy) return;

    const distance = Math.hypot(dx, dy);
    const step = Math.min(deltaSeconds * 2.8, distance);
    dx = dx / distance * step;
    dy = dy / distance * step;
    if (canStand(player.x + dx, player.y)) player.x += dx;
    if (canStand(player.x, player.y + dy)) player.y += dy;
  }

  function canStand(x, y) {
    if (x < .18 || y < .18 || x > GRID_WIDTH - .18 || y > GRID_HEIGHT - .18) return false;
    if (Math.abs(x - WORKBENCH.x) < .43 && Math.abs(y - WORKBENCH.y) < .43) return false;
    return !getState().buildings.some((building) => Math.abs(x - (building.x + .5)) < .36 && Math.abs(y - (building.y + .5)) < .36);
  }

  function polygon(points, fill, stroke = null, lineWidth = 1) {
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let index = 1; index < points.length; index += 1) context.lineTo(points[index].x, points[index].y);
    context.closePath();
    context.fillStyle = fill;
    context.fill();
    if (stroke) {
      context.strokeStyle = stroke;
      context.lineWidth = lineWidth;
      context.stroke();
    }
  }

  function drawBox(x, y, width, depth, height, colors) {
    const top = [project(x, y, height), project(x + width, y, height), project(x + width, y + depth, height), project(x, y + depth, height)];
    const bottomRight = project(x + width, y, 0);
    const bottomFront = project(x + width, y + depth, 0);
    const bottomLeft = project(x, y + depth, 0);
    const topRight = project(x + width, y, height);
    const topFront = project(x + width, y + depth, height);
    const topLeft = project(x, y + depth, height);
    polygon([project(x, y, 0), bottomRight, topRight, top[0]], colors.back || colors.side, "#182126", 1);
    polygon([bottomRight, bottomFront, topFront, topRight], colors.right || colors.side, "#182126", 1);
    polygon([bottomLeft, bottomFront, topFront, topLeft], colors.front || colors.side, "#182126", 1);
    polygon(top, colors.top, colors.edge || "#809296", 1);
  }

  function drawBackground() {
    const gradient = context.createLinearGradient(0, 0, 0, HEIGHT);
    gradient.addColorStop(0, "#15272b");
    gradient.addColorStop(.52, "#1a2929");
    gradient.addColorStop(1, "#10191c");
    context.fillStyle = gradient;
    context.fillRect(0, 0, WIDTH, HEIGHT);

    const glow = context.createRadialGradient(ORIGIN_X, 165, 12, ORIGIN_X, 165, 430);
    glow.addColorStop(0, "#83bc8b1d");
    glow.addColorStop(1, "#83bc8b00");
    context.fillStyle = glow;
    context.fillRect(0, 0, WIDTH, 460);

    context.fillStyle = "#182528";
    context.beginPath();
    context.moveTo(0, 140); context.lineTo(0, 104); context.lineTo(100, 104);
    context.lineTo(100, 81); context.lineTo(150, 81); context.lineTo(150, 125);
    context.lineTo(230, 125); context.lineTo(230, 95); context.lineTo(270, 95);
    context.lineTo(270, 121); context.lineTo(690, 121); context.lineTo(690, 91);
    context.lineTo(744, 91); context.lineTo(744, 115); context.lineTo(840, 115);
    context.lineTo(840, 86); context.lineTo(899, 86); context.lineTo(899, 110);
    context.lineTo(WIDTH, 110); context.lineTo(WIDTH, 168); context.closePath();
    context.fill();
    context.strokeStyle = "#88a18b27";
    context.lineWidth = 1;
    for (const x of [25, 117, 244, 705, 765, 858, 918]) {
      context.beginPath(); context.moveTo(x, 100); context.lineTo(x, 124); context.stroke();
    }
  }

  function drawFloorTile(x, y) {
    const state = getState();
    const isShipping = x === SHIPPING_TILE.x && y === SHIPPING_TILE.y;
    const isWorkbench = x === BENCH_TILE.x && y === BENCH_TILE.y;
    const hovered = hoverCell && hoverCell.x === x && hoverCell.y === y;
    const occupied = state.buildings.some((building) => building.x === x && building.y === y);
    const points = [project(x, y), project(x + 1, y), project(x + 1, y + 1), project(x, y + 1)];
    const tone = (x + y) % 2 === 0 ? "#29383a" : "#263436";
    polygon(points, isShipping ? "#4b4130" : hovered ? "#40503a" : tone, "#52625e", 1);

    if (isWorkbench) {
      const center = project(x + .5, y + .5, .04);
      context.save();
      context.strokeStyle = "#79d6b280"; context.lineWidth = 1; context.setLineDash([3, 4]);
      context.beginPath(); context.ellipse(center.x, center.y, 35, 18, 0, 0, Math.PI * 2); context.stroke();
      context.restore();
    }
    if (isShipping) {
      const center = project(x + .5, y + .5, .04);
      context.save(); context.strokeStyle = "#ffc475a8"; context.lineWidth = 2; context.setLineDash([5, 4]);
      context.beginPath(); context.ellipse(center.x, center.y, 23, 12, 0, 0, Math.PI * 2); context.stroke();
      context.setLineDash([]); context.fillStyle = "#ffe0aa"; context.font = "bold 8px system-ui, sans-serif";
      context.textAlign = "center"; context.fillText("출하", center.x, center.y + 3); context.restore();
    }
    if (hovered && state.placement && !occupied && !isWorkbench && !isShipping) {
      context.save(); context.shadowColor = "#a4ef75"; context.shadowBlur = 12;
      polygon(points, "#a4ef7528", "#c5ff8b", 2); context.restore();
    }
  }

  function drawWorkbench(time) {
    drawBox(2.12, 2.16, .78, .65, .43, { top: "#b39162", side: "#66503b", right: "#584430", front: "#786044", edge: "#c5a778" });
    const tray = project(2.5, 2.4, .49);
    context.save();
    context.fillStyle = "#162126"; context.fillRect(tray.x - 19, tray.y - 5, 38, 10);
    context.strokeStyle = "#8b9e91"; context.lineWidth = 1; context.strokeRect(tray.x - 19, tray.y - 5, 38, 10);
    for (let index = 0; index < 4; index += 1) {
      context.fillStyle = ["#9fe783", "#dfa768", "#75cce4", "#d9dde1"][index];
      context.fillRect(tray.x - 14 + index * 9, tray.y - 2, 5, 4);
    }
    context.globalAlpha = .7 + Math.sin(time / 500) * .2; context.fillStyle = "#b9f08f";
    context.beginPath(); context.arc(tray.x + 22, tray.y - 9, 3, 0, Math.PI * 2); context.fill();
    context.restore();
    const label = project(2.5, 2.46, .92);
    context.save(); context.textAlign = "center"; context.font = "bold 8px system-ui, sans-serif";
    context.fillStyle = "#f4d8a4"; context.fillText("수제작 작업대", label.x, label.y); context.restore();
  }

  function drawBuilding(building, time) {
    const definition = BUILDINGS.find((item) => item.id === building.type);
    const working = building.type === "pick-place" ? Boolean(building.job) : building.type === "parts-printer" && building.progress > 0;
    const pulse = .68 + Math.sin(time / 330 + building.x * 2) * .18;
    const palettes = {
      "parts-printer": { top: "#54a992", side: "#27695f", right: "#20554e", front: "#347a6d", edge: "#79d6b3" },
      "pick-place": { top: "#738c61", side: "#3f5740", right: "#344734", front: "#4b6248", edge: "#a7bd82" },
      "cooling-rig": { top: "#4b7580", side: "#294852", right: "#203a43", front: "#345c66", edge: "#91dce0" },
      "quality-lab": { top: "#766187", side: "#453653", right: "#342740", front: "#514062", edge: "#d1a7ef" }
    };

    if (building.type === "conveyor") {
      drawBox(building.x + .08, building.y + .08, .84, .84, .24, { top: "#627b78", side: "#354542", right: "#283735", front: "#3d514d", edge: "#82958a" });
      const start = project(building.x + .24, building.y + .5, .26);
      const end = project(building.x + .76, building.y + .5, .26);
      context.save(); context.strokeStyle = `rgba(185, 255, 202, ${pulse})`; context.lineWidth = 2;
      context.setLineDash([5, 4]); context.lineDashOffset = -time / 90;
      context.beginPath(); context.moveTo(start.x, start.y); context.lineTo(end.x, end.y); context.stroke(); context.restore();
    } else {
      const height = building.type === "parts-printer" ? 1.15 : building.type === "pick-place" ? .72 : building.type === "cooling-rig" ? .83 : .96;
      drawBox(building.x + .15, building.y + .15, .7, .7, height, palettes[building.type]);
      const top = project(building.x + .5, building.y + .5, height + .04);
      context.save();
      if (building.type === "parts-printer") {
        context.fillStyle = "#142b2b"; context.fillRect(top.x - 10, top.y - 5, 20, 10);
        context.fillStyle = "#52d7b1"; context.globalAlpha = pulse; context.fillRect(top.x - 6, top.y - 2, 12, 4);
      } else if (building.type === "pick-place") {
        const shoulder = project(building.x + .58 + Math.sin(time / 530 + building.x) * .12, building.y + .5, height + .48);
        const hand = project(building.x + .31 + Math.sin(time / 400) * .1, building.y + .7, height + .2);
        context.lineCap = "round"; context.strokeStyle = "#d4df9a"; context.lineWidth = 5;
        context.beginPath(); context.moveTo(top.x, top.y); context.lineTo(shoulder.x, shoulder.y); context.lineTo(hand.x, hand.y); context.stroke();
        context.fillStyle = working ? "#caff87" : "#a4ef75"; context.beginPath(); context.arc(hand.x, hand.y, 5, 0, Math.PI * 2); context.fill();
      } else if (building.type === "cooling-rig") {
        context.strokeStyle = `rgba(139, 232, 241, ${pulse})`; context.lineWidth = 2;
        for (let index = -2; index <= 2; index += 1) {
          context.beginPath(); context.moveTo(top.x + index * 6 - 8, top.y - 7); context.lineTo(top.x + index * 6 + 8, top.y + 7); context.stroke();
        }
      } else {
        context.strokeStyle = `rgba(218, 164, 250, ${pulse})`; context.lineWidth = 2;
        context.beginPath(); context.moveTo(top.x - 22, top.y + 8); context.lineTo(top.x + 22, top.y - 8); context.stroke();
      }
      context.restore();
    }

    const labelHeight = building.type === "conveyor" ? .55 : building.type === "parts-printer" ? 1.42 : building.type === "cooling-rig" ? 1.1 : 1.25;
    const label = project(building.x + .5, building.y + .48, labelHeight);
    context.save(); context.textAlign = "center"; context.font = "bold 8px system-ui, sans-serif";
    context.fillStyle = "#e0e9df"; context.shadowColor = "#071011"; context.shadowBlur = 5;
    context.fillText(definition.name, label.x, label.y);
    if (working) {
      context.fillStyle = "#a4ef75"; context.beginPath(); context.arc(label.x + 29, label.y - 3, 3, 0, Math.PI * 2); context.fill();
    }
    context.restore();
  }

  function drawPlayer(time) {
    const state = getState();
    const moving = pressedKeys.size > 0 || state.player.target;
    const bob = moving ? Math.sin(time / 75) * 2.2 : Math.sin(time / 280) * .7;
    const point = project(state.player.x, state.player.y, .12);
    context.save(); context.fillStyle = "#06101166";
    context.beginPath(); context.ellipse(point.x, point.y + 8, 10, 5, 0, 0, Math.PI * 2); context.fill();
    context.fillStyle = "#d6b18a"; context.beginPath(); context.arc(point.x, point.y - 5 + bob, 5, 0, Math.PI * 2); context.fill();
    context.fillStyle = "#e4a95c"; context.beginPath(); context.moveTo(point.x - 7, point.y + 2 + bob);
    context.lineTo(point.x + 7, point.y + 2 + bob); context.lineTo(point.x + 5, point.y + 14 + bob);
    context.lineTo(point.x - 5, point.y + 14 + bob); context.closePath(); context.fill();
    context.fillStyle = "#eff5dc"; context.beginPath(); context.arc(point.x + 2, point.y - 5 + bob, 1.1, 0, Math.PI * 2); context.fill();
    if (isNearWorkbench()) {
      context.strokeStyle = "#a4ef75a0"; context.lineWidth = 1.5; context.setLineDash([4, 4]);
      context.beginPath(); context.ellipse(point.x, point.y + 6, 20, 10, 0, 0, Math.PI * 2); context.stroke();
    }
    context.restore();
  }

  function drawShippingGoods(time) {
    const state = getState();
    const total = PRODUCTS.reduce((sum, product) => sum + state.products[product.id], 0);
    if (!total) return;
    const product = [...PRODUCTS].reverse().find((item) => state.products[item.id] > 0) || PRODUCTS[0];
    const x = SHIPPING_TILE.x + .16;
    const y = SHIPPING_TILE.y + .2;
    drawBox(x, y, .66, .32, .1, { top: "#19252b", side: "#10191d", right: "#0d1519", front: "#172329", edge: "#506068" });
    const center = project(x + .33, y + .16, .19);
    context.save(); context.translate(center.x, center.y + Math.sin(time / 350) * 2); context.rotate(-.08);
    context.fillStyle = "#10191d"; context.strokeStyle = product.color; context.lineWidth = 2;
    context.beginPath(); context.roundRect(-22, -6, 44, 13, 3); context.fill(); context.stroke();
    for (const dx of [-11, 0, 11]) {
      context.beginPath(); context.ellipse(dx, .5, 4.5, 3.2, 0, 0, Math.PI * 2); context.stroke();
    }
    context.restore();
    const label = project(SHIPPING_TILE.x + .5, SHIPPING_TILE.y + .3, .65);
    context.save(); context.fillStyle = "#fff0ce"; context.font = "bold 9px system-ui, sans-serif"; context.textAlign = "center";
    context.fillText(`×${total}`, label.x, label.y); context.restore();
  }

  function draw(time) {
    const state = getState();
    context.clearRect(0, 0, WIDTH, HEIGHT);
    drawBackground();
    for (let diagonal = 0; diagonal < GRID_WIDTH + GRID_HEIGHT; diagonal += 1) {
      for (let x = 0; x < GRID_WIDTH; x += 1) {
        const y = diagonal - x;
        if (y >= 0 && y < GRID_HEIGHT) drawFloorTile(x, y);
      }
      if (BENCH_TILE.x + BENCH_TILE.y === diagonal) drawWorkbench(time);
      for (const building of state.buildings) {
        if (building.x + building.y === diagonal) drawBuilding(building, time);
      }
      if (Math.floor(state.player.x) + Math.floor(state.player.y) === diagonal) drawPlayer(time);
      if (SHIPPING_TILE.x + SHIPPING_TILE.y === diagonal) drawShippingGoods(time);
    }
    context.save();
    context.fillStyle = "#d7e4dc"; context.font = "600 9px system-ui, sans-serif"; context.textAlign = "left";
    context.fillText("WASD / ARROWS MOVE  ·  E INTERACT", 17, HEIGHT - 18);
    context.textAlign = "right"; context.fillStyle = "#9caeaa";
    context.fillText(`${state.buildings.length} MACHINES  /  ${state.totalMade} GPUs PRODUCED`, WIDTH - 18, HEIGHT - 18);
    context.restore();
  }

  function animate(time) {
    const delta = previousFrame ? Math.min((time - previousFrame) / 1000, .05) : 0;
    previousFrame = time;
    movePlayer(delta);
    draw(time);
    const near = isNearWorkbench();
    if (near !== previousProximity) {
      previousProximity = near;
      onProximityChange(near);
    }
    window.requestAnimationFrame(animate);
  }

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = WIDTH * ratio;
    canvas.height = HEIGHT * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  canvas.addEventListener("click", handleCanvasClick);
  canvas.addEventListener("pointermove", (event) => { hoverCell = cellFromPointer(event); });
  canvas.addEventListener("pointerleave", () => { hoverCell = null; });
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    rotation = (rotation + (event.deltaY >= 0 ? 1 : 3)) % 4;
  }, { passive: false });
  document.getElementById("rotate-view").addEventListener("click", () => { rotation = (rotation + 1) % 4; });
  document.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
      event.preventDefault();
      pressedKeys.add(key);
    } else if (key === "e" && !event.repeat) {
      event.preventDefault();
      onInteract();
    } else if (key === "escape") {
      onEscape();
    }
  });
  document.addEventListener("keyup", (event) => pressedKeys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => pressedKeys.clear());
  window.addEventListener("resize", resize);
  resize();
  window.requestAnimationFrame(animate);

  return { isNearWorkbench, moveToWorkbench, redraw: () => draw(performance.now()) };
}
