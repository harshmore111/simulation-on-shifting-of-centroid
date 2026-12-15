"use strict";

// Each entry is [mass in kg, horizontal position in m, vertical position in m].
const setups = {
  triangle: [[2, -3, 2], [4, 3, 1], [2, 1, -2]],
  balanced: [[2, -3, 0], [2, 3, 0]],
  single: [[2, 0, 0]]
};
const colors = ["#ffa078", "#77dace", "#b9afff", "#f8a9c7", "#8bcafc", "#c0de89"];

// Take first moments in both directions. Zero total mass has no balance point.
function measureSystem(masses) {
  let total = 0;
  let momentX = 0;
  let momentY = 0;
  for (const point of masses) {
    total += point.mass;
    momentX += point.mass * point.x;
    momentY += point.mass * point.y;
  }
  const center = total > 0 ? { x: momentX / total, y: momentY / total } : null;
  return { total, momentX, momentY, center };
}

function letterFor(id) {
  let label = "";
  for (let i = id + 1; i > 0; i = Math.floor((i - 1) / 26)) {
    label = String.fromCharCode(65 + ((i - 1) % 26)) + label;
  }
  return label;
}

function rounded(value, places = 2) {
  const result = Number(value.toFixed(places));
  return Object.is(result, -0) ? 0 : result;
}

function format(value, places = 2, fixed = false) {
  const number = rounded(value, places);
  return (fixed ? number.toFixed(places) : String(number)).replace("-", "−");
}

function pair(point) {
  return "(" + format(point.x, 2, true) + ", " + format(point.y, 2, true) + ")";
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const byId = id => document.getElementById(id);
const state = { masses: [], selected: null, nextId: 0 };
let geometry = null;
let drag = null;
let noticeTimer;

function selectedMass() {
  return state.masses.find(point => point.id === state.selected);
}

function makeMass(mass, x, y) {
  const id = state.nextId++;
  return { id, label: letterFor(id), color: colors[id % colors.length], mass, x, y };
}

function loadSetup(name) {
  drag = null;
  byId("plot").classList.remove("is-dragging");
  byId("mass-list").replaceChildren();
  byId("notice").classList.remove("show");
  byId("notice").textContent = "";
  state.nextId = 0;
  state.masses = setups[name].map(([mass, x, y]) => makeMass(mass, x, y));
  state.selected = state.masses[Math.min(1, state.masses.length - 1)].id;
  render();
}

function notifyUser(message) {
  clearTimeout(noticeTimer);
  const element = byId("notice");
  element.textContent = message;
  element.classList.add("show");
  noticeTimer = setTimeout(() => {
    element.classList.remove("show");
    element.textContent = "";
  }, 2600);
}

// Use one scale on both axes. The camera expands to include numeric edits.
function fitGeometry() {
  const plot = byId("plot");
  const width = plot.clientWidth;
  const height = plot.clientHeight;
  if (!width || !height) return;
  let extentX = 5;
  let extentY = 2.25;
  for (const point of state.masses) {
    extentX = Math.max(extentX, Math.abs(point.x));
    extentY = Math.max(extentY, Math.abs(point.y));
  }
  const marginX = width < 500 ? 31 : 44;
  const marginY = height < 260 ? 28 : 35;
  const scale = Math.min((width - 2 * marginX) / (2 * extentX), (height - 2 * marginY) / (2 * extentY));
  if (geometry && geometry.width === width && geometry.height === height && (drag || geometry.scale === scale)) return;
  geometry = { width, height, scale, ox: width / 2, oy: height / 2 };
  plot.setAttribute("viewBox", "0 0 " + width + " " + height);
  drawGrid();
}

function screenPoint(point, frame = geometry) {
  return { x: frame.ox + point.x * frame.scale, y: frame.oy - point.y * frame.scale };
}

function svgNode(parent, name, attributes, content) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (content !== undefined) node.textContent = content;
  parent.append(node);
  return node;
}

function line(parent, x1, y1, x2, y2, attributes) {
  return svgNode(parent, "line", { x1, y1, x2, y2, ...attributes });
}

function plotText(parent, x, y, content, options = {}) {
  return svgNode(parent, "text", {
    x, y, fill: "#d3e3db", "font-size": 12, "font-family": "Consolas, monospace",
    "paint-order": "stroke", stroke: "#143436", "stroke-width": 3, "stroke-linejoin": "round",
    ...options
  }, content);
}

function gridStep(scale, width) {
  const minGap = width < 500 ? 23 : 32;
  const unit = 10 ** Math.floor(Math.log10(minGap / scale));
  return unit * [1, 2, 5, 10].find(value => unit * value * scale >= minGap);
}

function drawGrid(frame = geometry, grid = byId("grid-layer")) {
  const { width, height, scale, ox, oy } = frame;
  grid.replaceChildren();
  const major = gridStep(scale, width);
  const halfSpacing = scale * major / 2;
  const tickStyle = { fill: "#9ab5ac", "font-size": width < 500 ? 10 : 11 };
  for (let i = Math.ceil(-ox / halfSpacing); i <= Math.floor((width - ox) / halfSpacing); i++) {
    if (!i) continue;
    const x = ox + i * halfSpacing;
    const isMajor = i % 2 === 0;
    line(grid, x, 0, x, height, { stroke: isMajor ? "#31504e" : "#264543", "stroke-width": isMajor ? .9 : .65 });
    if (isMajor && x > 15 && x < width - 27) {
      line(grid, x, oy - 3, x, oy + 3, { stroke: "#96aba2" });
      plotText(grid, x, oy + 15, format(i * major / 2), { ...tickStyle, "text-anchor": "middle" });
    }
  }
  for (let i = Math.ceil((oy - height) / halfSpacing); i <= Math.floor(oy / halfSpacing); i++) {
    if (!i) continue;
    const y = oy - i * halfSpacing;
    const isMajor = i % 2 === 0;
    line(grid, 0, y, width, y, { stroke: isMajor ? "#31504e" : "#264543", "stroke-width": isMajor ? .9 : .65 });
    if (isMajor && y > 25 && y < height - 10) {
      line(grid, ox - 3, y, ox + 3, y, { stroke: "#96aba2" });
      plotText(grid, ox - 8, y + 4, format(i * major / 2), { ...tickStyle, "text-anchor": "end" });
    }
  }
  const axis = { stroke: "#87a79d", "stroke-width": 1.15 };
  line(grid, 0, oy, width - 8, oy, axis);
  line(grid, ox, height, ox, 8, axis);
  svgNode(grid, "path", { d: "M" + (width - 13) + " " + (oy - 3) + "l5 3-5 3M" + (ox - 3) + " 13l3-5 3 5", fill: "none", ...axis });
  plotText(grid, width - 8, oy - 9, "x (m)", { "text-anchor": "end", "font-size": 11 });
  plotText(grid, ox + 9, 15, "y (m)", { "font-size": 11 });
  plotText(grid, ox - 8, oy + 15, "0", { ...tickStyle, "text-anchor": "end" });
}

function drawMass(layer, mass) {
  const p = screenPoint(mass);
  const compact = geometry.width < 500;
  const radius = Math.max(4, (compact ? 7 : 10) * Math.sqrt(mass.mass));
  const selected = mass.id === state.selected;
  const group = svgNode(layer, "g", { "class": "mass-node", "data-id": mass.id, transform: "translate(" + p.x + " " + p.y + ")" });
  svgNode(group, "title", {}, "Mass " + mass.label + " · " + format(mass.mass) + " kg at " + pair(mass) + " m");
  svgNode(group, "circle", { r: Math.max(21, radius + 7), fill: "transparent" });
  if (selected) {
    svgNode(group, "circle", { r: radius + 5, fill: "none", stroke: mass.color, "stroke-opacity": .72, "stroke-width": 1, "stroke-dasharray": "3 3" });
  }
  svgNode(group, "circle", {
    r: radius, fill: mass.color, "fill-opacity": mass.mass ? .23 : 0, stroke: mass.color,
    "stroke-width": 1.6, "stroke-dasharray": mass.mass ? "none" : "2 2"
  });
  if (mass.mass > 0) {
    svgNode(group, "circle", { r: Math.min(radius * .55, 6), fill: mass.color });
    svgNode(group, "circle", { r: Math.min(radius * .22, 2), fill: "#eff9ef" });
  }
  const label = mass.label + " · " + format(mass.mass) + " kg";
  const toRight = p.x + radius + 10 + label.length * (compact ? 7 : 8) < geometry.width - 4;
  const labelX = (toRight ? 1 : -1) * (radius + (compact ? 6 : 9));
  const labelY = p.y < radius + 17 ? radius + 11 : -radius * .52;
  const text = plotText(group, labelX, labelY, "", { "text-anchor": toRight ? "start" : "end", "font-size": compact ? 11.5 : 13.5, "stroke-width": 4 });
  svgNode(text, "tspan", { fill: mass.color, "font-weight": 700 }, mass.label);
  svgNode(text, "tspan", { fill: "#dce8e1" }, " · " + format(mass.mass) + " kg");
}

function drawCenter(layer, p, frame = geometry) {
  const target = svgNode(layer, "g", { transform: "translate(" + p.x + " " + p.y + ")", "pointer-events": "none" });
  svgNode(target, "circle", { r: 12, fill: "#173736", "fill-opacity": .76 });
  svgNode(target, "circle", { r: 8, fill: "none", stroke: "#ffdc79", "stroke-width": 2 });
  svgNode(target, "circle", { r: 2.5, fill: "#ffdc79" });
  svgNode(target, "path", { d: "M0-15v5m0 20v5M-15 0h5m20 0h5", stroke: "#ffdc79", "stroke-width": 1.8 });
  const labelX = clamp(p.x + (p.x > frame.width - 36 ? -28 : 12), 2, frame.width - 19) - p.x;
  const labelY = clamp(p.y + (p.y < 25 ? 12 : -23), 2, frame.height - 19) - p.y;
  svgNode(target, "rect", { x: labelX, y: labelY, width: 17, height: 17, rx: 4, fill: "#ffdc79" });
  plotText(target, labelX + 8.5, labelY + 12.5, "G", { fill: "#173531", stroke: "none", "font-weight": 700, "text-anchor": "middle" });
}

function drawSystem(result) {
  fitGeometry();
  if (!geometry) return;
  const layer = byId("drawing-layer");
  layer.replaceChildren();
  const center = result.center ? screenPoint(result.center) : null;
  if (center) {
    for (const mass of state.masses) {
      if (!mass.mass) continue;
      const p = screenPoint(mass);
      line(layer, center.x, center.y, p.x, p.y, { stroke: "#aec7b9", "stroke-opacity": .46, "stroke-width": 1, "stroke-dasharray": "3 5" });
    }
  }
  for (const mass of state.masses) drawMass(layer, mass);
  if (center) {
    drawCenter(layer, center);
  } else {
    const x = geometry.ox;
    const y = 32;
    svgNode(layer, "rect", { x: x - 107, y: y - 16, width: 214, height: 25, rx: 6, fill: "#0e292b", stroke: "#547168", "pointer-events": "none" });
    plotText(layer, x, y + 1, "Add mass to locate the center", { "text-anchor": "middle", stroke: "none", fill: "#e7ede7", "pointer-events": "none" });
  }
  byId("plot-desc").textContent = (result.center ? "Center G at " + pair(result.center) + " meters. " : "No balance point at zero total mass. ") +
    state.masses.map(p => p.label + ", " + format(p.mass) + " kilograms at " + pair(p) + " meters").join(". ");
}

function updateChoices() {
  const list = byId("mass-list");
  const existing = new Map(Array.from(list.children, button => [Number(button.dataset.id), button]));
  for (const mass of state.masses) {
    let button = existing.get(mass.id);
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      button.className = "mass-choice";
      button.dataset.id = mass.id;
      button.innerHTML = '<span class="swatch"></span><span class="choice-name"></span><span class="choice-weight"></span>';
      list.append(button);
    }
    existing.delete(mass.id);
    button.style.setProperty("--swatch", mass.color);
    button.children[1].textContent = mass.label;
    button.children[2].textContent = format(mass.mass) + " kg";
    button.setAttribute("aria-label", "Select mass " + mass.label + ", " + format(mass.mass) + " kilograms");
    button.setAttribute("aria-pressed", String(mass.id === state.selected));
  }
  for (const unused of existing.values()) unused.remove();
}

function updateControls(preservedInput) {
  updateChoices();
  const mass = selectedMass();
  byId("point-cut").hidden = state.masses.length !== 1 || !mass || mass.mass <= 0;
  byId("editor").hidden = !mass;
  byId("select-label").hidden = !mass;
  byId("empty-editor").hidden = Boolean(mass);
  byId("remove").disabled = !mass;
  byId("remove-label").textContent = mass ? "Remove " + mass.label : "Remove mass";
  if (!mass) return;
  byId("weight-label").textContent = "Mass of " + mass.label;
  const fields = [["weight", mass.mass], ["slider", mass.mass], ["pos-x", mass.x], ["pos-y", mass.y]];
  for (const [id, value] of fields) {
    const input = byId(id);
    if (input !== preservedInput && input.value !== String(value)) input.value = value;
  }
  byId("slider").style.setProperty("--fill", mass.mass * 5 + "%");
  byId("decrease").disabled = mass.mass <= 0;
  byId("increase").disabled = mass.mass >= 20;
}

function showMetric(id, value, unit) {
  const output = byId(id);
  output.textContent = value;
  if (!unit) return;
  const suffix = document.createElement("span");
  suffix.className = "metric-unit";
  suffix.textContent = " " + unit;
  output.append(suffix);
}


function render(preservedInput) {
  const result = measureSystem(state.masses);
  updateControls(preservedInput);
  showMetric("center-out", result.center ? pair(result.center) : "Undefined", result.center ? "m" : "");
  showMetric("total-out", format(result.total), "kg");
  drawSystem(result);
}

function addMass() {
  // Put a new point where it is visible. Its coordinates remain editable.
  const positions = [[-2, -1.5], [2.5, 2.2], [-.5, 1], [3, -1.5], [-4, .5], [0, -2.5]];
  for (let y = -2.5; y <= 2.5; y += 1) {
    for (let x = -4; x <= 4; x++) positions.push([x, y]);
  }
  const spot = positions.find(([x, y]) => state.masses.every(p => Math.hypot(p.x - x, p.y - y) >= .8)) || [0, 0];
  const point = makeMass(1, ...spot);
  state.masses.push(point);
  state.selected = point.id;
  render();
  const tab = byId("mass-list").querySelector('[data-id="' + point.id + '"]');
  if (tab && tab.offsetTop - tab.parentElement.offsetTop > tab.parentElement.clientHeight) tab.parentElement.scrollTop = tab.parentElement.scrollHeight;
  notifyUser("Added mass " + point.label + " at " + pair(point) + " m.");
}

function removeMass() {
  const index = state.masses.findIndex(p => p.id === state.selected);
  if (index < 0) return;
  const [removed] = state.masses.splice(index, 1);
  state.selected = state.masses[Math.min(index, state.masses.length - 1)]?.id ?? null;
  render();
  if (!state.masses.length) byId("add").focus();
  notifyUser("Removed mass " + removed.label + ".");
}

function adjustMass(amount) {
  const point = selectedMass();
  if (!point) return;
  point.mass = rounded(clamp(point.mass + amount, 0, 20), 1);
  render();
}

function bindNumber(id, key) {
  const field = byId(id);
  field.addEventListener("input", () => {
    const point = selectedMass();
    if (!point || !Number.isFinite(field.valueAsNumber) || !field.validity.valid) return;
    point[key] = rounded(field.valueAsNumber, 1);
    render(field);
  });
  field.addEventListener("blur", () => {
    if (!Number.isFinite(field.valueAsNumber) || !field.validity.valid) {
      notifyUser("Enter a value from " + field.min + " to " + field.max + " in steps of 0.1.");
    }
    render();
  });
  field.addEventListener("keydown", event => {
    if (event.key === "Enter") field.blur();
  });
}

function bindDragging() {
  const plot = byId("plot");
  function pointerPosition(event) {
    const rect = plot.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  plot.addEventListener("pointerdown", event => {
    const hit = event.target.closest(".mass-node");
    if (!hit || drag || event.button !== 0) return;
    event.preventDefault();
    state.selected = Number(hit.dataset.id);
    const p = screenPoint(selectedMass());
    const pointer = pointerPosition(event);
    drag = { pointerId: event.pointerId, offsetX: pointer.x - p.x, offsetY: pointer.y - p.y };
    plot.setPointerCapture(event.pointerId);
    plot.classList.add("is-dragging");
    render();
  });
  plot.addEventListener("pointermove", event => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const point = selectedMass();
    if (!point) return;
    const p = pointerPosition(event);
    const px = clamp(p.x - drag.offsetX, 15, geometry.width - 15);
    const py = clamp(p.y - drag.offsetY, 15, geometry.height - 15);
    point.x = rounded(clamp((px - geometry.ox) / geometry.scale, -100, 100), 1);
    point.y = rounded(clamp((geometry.oy - py) / geometry.scale, -100, 100), 1);
    render();
  });
  function endDrag(event) {
    if (!drag || drag.pointerId !== event.pointerId) return;
    drag = null;
    plot.classList.remove("is-dragging");
    if (plot.hasPointerCapture(event.pointerId)) plot.releasePointerCapture(event.pointerId);
    render();
  }
  plot.addEventListener("pointerup", endDrag);
  plot.addEventListener("pointercancel", endDrag);
  plot.addEventListener("lostpointercapture", endDrag);
}

document.addEventListener("DOMContentLoaded", () => {
  byId("setup").addEventListener("change", event => loadSetup(event.target.value));
  byId("reset").addEventListener("click", () => {
    loadSetup(byId("setup").value);
    notifyUser("Restored the starting setup.");
  });
  byId("mass-list").addEventListener("click", event => {
    const button = event.target.closest(".mass-choice");
    if (!button) return;
    state.selected = Number(button.dataset.id);
    render();
  });
  byId("add").addEventListener("click", addMass);
  byId("remove").addEventListener("click", removeMass);
  byId("increase").addEventListener("click", () => adjustMass(1));
  byId("decrease").addEventListener("click", () => adjustMass(-1));
  byId("slider").addEventListener("input", event => {
    const point = selectedMass();
    if (!point) return;
    point.mass = event.target.valueAsNumber;
    render(event.target);
  });
  bindNumber("weight", "mass");
  bindNumber("pos-x", "x");
  bindNumber("pos-y", "y");
  bindDragging();
  loadSetup(byId("setup").value);
  if ("ResizeObserver" in window) {
    new ResizeObserver(() => drawSystem(measureSystem(state.masses))).observe(byId("plot"));
  } else {
    window.addEventListener("resize", () => drawSystem(measureSystem(state.masses)));
  }
});

"use strict";

// All footprints use the lower-left corner of their bounding box for (x, y).
const outlines = {
  square:    { name: "Square",         a: "Side",   icon: "M6 3h16v16H6z" },
  rectangle: { name: "Rectangle",      a: "Width",  b: "Height", icon: "M2 5h24v12H2z" },
  triangle:  { name: "Triangle",       a: "Base",   b: "Height", icon: "M2 19 14 3l12 16z" },
  circle:    { name: "Circle", a: "Radius", icon: "M24 11a10 10 0 1 1-20 0 10 10 0 1 1 20 0z" },
  semi:      { name: "Semicircle",     a: "Radius", icon: "M2 17a12 12 0 0 1 24 0z" },
  quarter:   { name: "Quarter circle", a: "Radius", icon: "M5 19V2a17 17 0 0 1 17 17z" }
};

function plateStep(id, operation, kind, a, b, x, y, turn = 0, apex = 50) {
  return { id, operation, kind, a, b, x, y, turn, apex };
}

// Circular boundaries are genuine quarter arcs, used both for drawing and integration.
function traceFootprint(step) {
  const r = step.a;
  const w = (step.kind === "semi" || step.kind === "circle") ? 2 * r : step.a;
  const h = step.kind === "circle" ? w : outlines[step.kind].b ? step.b : r;
  let vertices;
  if (step.kind === "triangle") vertices = [[0,0], [w,0], [w * step.apex / 100,h], [0,0]];
  else if (step.kind === "circle") vertices = [[w,r], [r,h,r,r], [0,r,r,r], [r,0,r,r], [w,r,r,r]];
  else if (step.kind === "semi") vertices = [[0,0], [w,0], [r,r,r,0], [0,0,r,0]];
  else if (step.kind === "quarter") vertices = [[0,0], [r,0], [0,r,0,0], [0,0]];
  else vertices = [[0,0], [w,0], [w,h], [0,h], [0,0]];

  function world(u, v) {
    if (step.turn === 1) return { x: step.x + h - v, y: step.y + u };
    if (step.turn === 2) return { x: step.x + w - u, y: step.y + h - v };
    if (step.turn === 3) return { x: step.x + v, y: step.y + w - u };
    return { x: step.x + u, y: step.y + v };
  }
  const start = world(...vertices[0]);
  const edges = [];
  const curves = [];
  let previous = start;
  for (const [u, v, centerU, centerV] of vertices.slice(1)) {
    const end = world(u, v);
    const arc = centerU !== undefined ? world(centerU, centerV) : null;
    edges.push({ end, arc, r });
    const lo = Math.min(previous.x, end.x);
    const hi = Math.max(previous.x, end.x);
    if (hi - lo > 1e-10) {
      if (arc) {
        const sign = previous.y + end.y > 2 * arc.y ? 1 : -1;
        curves.push({ lo, hi, arc, r, sign });
      } else {
        const slope = (end.y - previous.y) / (end.x - previous.x);
        curves.push({ lo, hi, slope, intercept: previous.y - slope * previous.x });
      }
    }
    previous = end;
  }
  return { start, edges, curves, left: step.x, bottom: step.y,
    right: step.x + (step.turn % 2 ? h : w), top: step.y + (step.turn % 2 ? w : h) };
}

function heightAt(curve, x) {
  if (!curve.arc) return curve.slope * x + curve.intercept;
  const u = x - curve.arc.x;
  return curve.arc.y + curve.sign * Math.sqrt(Math.max(0, curve.r ** 2 - u * u));
}

// Split where boundaries meet. Between two split positions their vertical order is fixed.
function addCrossings(first, second, splits) {
  const left = Math.max(first.lo, second.lo);
  const right = Math.min(first.hi, second.hi);
  if (left >= right) return;
  function keep(x) { if (x > left && x < right) splits.push(x); }
  if (!first.arc && !second.arc) {
    const dm = first.slope - second.slope;
    if (Math.abs(dm) > 1e-12) keep((second.intercept - first.intercept) / dm);
  } else if (!first.arc || !second.arc) {
    const straight = first.arc ? second : first;
    const arc = first.arc ? first : second;
    const m = straight.slope;
    const offset = heightAt(straight, arc.arc.x) - arc.arc.y;
    const denominator = 1 + m * m;
    const discriminant = denominator * arc.r ** 2 - offset ** 2;
    if (discriminant < 0) return;
    const root = Math.sqrt(discriminant);
    keep(arc.arc.x + (-m * offset - root) / denominator);
    keep(arc.arc.x + (-m * offset + root) / denominator);
  } else {
    const dx = second.arc.x - first.arc.x;
    const dy = second.arc.y - first.arc.y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-12 || d > first.r + second.r || d < Math.abs(first.r - second.r)) return;
    const along = (first.r ** 2 - second.r ** 2 + d * d) / (2 * d);
    const offset = Math.sqrt(Math.max(0, first.r ** 2 - along ** 2));
    const baseX = first.arc.x + along * dx / d;
    keep(baseX - offset * dy / d);
    keep(baseX + offset * dy / d);
  }
}

// Integrals of y, x*y and y²/2 give area and both first moments between two edges.
function edgeIntegrals(curve, left, right) {
  const length = right - left;
  const middle = (left + right) / 2;
  if (!curve.arc) {
    const y = heightAt(curve, middle);
    const variance = length * length / 12;
    return { area: length * y, mx: length * (middle * y + curve.slope * variance),
      my: length * (y * y + curve.slope ** 2 * variance) / 2 };
  }
  const { x: cx, y: cy } = curve.arc;
  const r = curve.r;
  const u1 = clamp(left - cx, -r, r);
  const u2 = clamp(right - cx, -r, r);
  const v1 = Math.sqrt(Math.max(0, r * r - u1 * u1));
  const v2 = Math.sqrt(Math.max(0, r * r - u2 * u2));
  const arcIntegral = (u2 * v2 - u1 * v1 + r * r * (Math.asin(u2 / r) - Math.asin(u1 / r))) / 2;
  const signedArc = curve.sign * arcIntegral;
  const squareIntegral = length * (r * r - (middle - cx) ** 2 - length ** 2 / 12);
  return { area: cy * length + signedArc,
    mx: cy * middle * length + cx * signedArc + curve.sign * (v1 ** 3 - v2 ** 3) / 3,
    my: (cy * cy * length + 2 * cy * signedArc + squareIntegral) / 2 };
}

function accumulate(target, band, sign) {
  target.area += sign * band.area;
  target.mx += sign * band.mx;
  target.my += sign * band.my;
}

function measurePlate(steps) {
  const shapes = steps.map(traceFootprint);
  const curves = shapes.flatMap(shape => shape.curves);
  const splits = curves.flatMap(curve => [curve.lo, curve.hi]);
  for (let i = 0; i < curves.length; i++) {
    for (let j = i + 1; j < curves.length; j++) addCrossings(curves[i], curves[j], splits);
  }
  splits.sort((a, b) => a - b);
  const stations = splits.filter((x, i) => !i || x - splits[i - 1] > 1e-10);
  const changes = steps.map(() => ({ area: 0, mx: 0, my: 0 }));
  const total = { area: 0, mx: 0, my: 0 };
  let interior = null;
  for (let i = 1; i < stations.length; i++) {
    const left = stations[i - 1], right = stations[i], x = (left + right) / 2;
    const boundaries = [];
    const sections = shapes.map(shape => {
      const slice = shape.curves.filter(c => c.lo < x && x < c.hi).map(c => ({
        y: heightAt(c, x), integral: edgeIntegrals(c, left, right)
      })).sort((a, b) => a.y - b.y);
      if (slice.length !== 2) return null;
      boundaries.push(...slice);
      return [slice[0].y, slice[1].y];
    });
    boundaries.sort((a, b) => a.y - b.y);
    for (let j = 1; j < boundaries.length; j++) {
      const low = boundaries[j - 1], high = boundaries[j];
      if (high.y - low.y < 1e-10) continue;
      const y = (low.y + high.y) / 2;
      const band = { area: high.integral.area - low.integral.area,
        mx: high.integral.mx - low.integral.mx, my: high.integral.my - low.integral.my };
      let filled = false;
      for (let k = 0; k < steps.length; k++) {
        const section = sections[k];
        if (!section || y <= section[0] || y >= section[1]) continue;
        const next = steps[k].operation === "add";
        if (next !== filled) accumulate(changes[k], band, next ? 1 : -1);
        filled = next;
      }
      if (filled) {
        accumulate(total, band, 1);
        if (!interior || band.area > interior.area) interior = { x, y, area: band.area };
      }
    }
  }
  const center = total.area > 1e-10 ? { x: total.mx / total.area, y: total.my / total.area } : null;
  return { ...total, center, changes, shapes, interior };
}

function createPlate(base) {
  return { starting: { ...base }, steps: [{ ...base }], selected: base.id, nextId: base.id + 1 };
}

const mainPlate = createPlate(plateStep(0, "add", "rectangle", 6, 4, 0, 0));
let plate = mainPlate;
let convertedPlate = null;
let conversionKey = "";
let plateTool = null;
let plateFrame = null;
let plateDrag = null;
let plateResult = null;

function activeStep() {
  return plate.steps.find(step => step.id === plate.selected);
}

function stepName(step) {
  const prefix = step.operation === "cut" ? "Cut " : "Solid ";
  return prefix + letterFor(step.id) + " · " + outlines[step.kind].name;
}

function fitPlate(shapes) {
  const plot = byId("plate-plot");
  const width = plot.clientWidth, height = plot.clientHeight;
  if (!width || !height) return null;
  if (plateDrag && plateFrame && plateFrame.width === width && plateFrame.height === height) return plateFrame;
  const xs = shapes.flatMap(s => [s.left, s.right]);
  const ys = shapes.flatMap(s => [s.bottom, s.top]);
  if (!xs.length) { xs.push(0, 6); ys.push(0, 4); }
  const left = Math.min(...xs), right = Math.max(...xs), bottom = Math.min(...ys), top = Math.max(...ys);
  const padX = width < 500 ? 39 : 50, padY = height < 280 ? 32 : 43;
  const scale = Math.min((width - 2 * padX) / Math.max(right - left, 1), (height - 2 * padY) / Math.max(top - bottom, 1));
  const ox = width / 2 - (left + right) * scale / 2, oy = height / 2 + (bottom + top) * scale / 2;
  const frame = { width, height, ox, oy, scale };
  if (plateFrame && Object.entries(frame).every(([key, value]) => Math.abs(plateFrame[key] - value) < 1e-7)) return plateFrame;
  plot.setAttribute("viewBox", "0 0 " + width + " " + height);
  drawGrid(frame, byId("plate-grid"));
  return frame;
}

function footprintPath(shape, frame) {
  const start = screenPoint(shape.start, frame);
  let path = "M" + start.x + " " + start.y;
  for (const edge of shape.edges) {
    const end = screenPoint(edge.end, frame);
    const radius = edge.r * frame.scale;
    path += edge.arc ? " A" + radius + " " + radius + " 0 0 0 " : " L";
    path += end.x + " " + end.y;
  }
  return path + " Z";
}

function drawDimensions(parent, shape, color) {
  const a = screenPoint({ x: shape.left, y: shape.top }, plateFrame);
  const b = screenPoint({ x: shape.right, y: shape.bottom }, plateFrame);
  const group = svgNode(parent, "g", { "pointer-events": "none" });
  const style = { stroke: color, "stroke-width": 1, "stroke-opacity": .84 };
  if (b.x - a.x > 36) {
    const y = a.y - 13;
    line(group, a.x, y, b.x, y, style);
    line(group, a.x, y - 4, a.x, y + 4, style);
    line(group, b.x, y - 4, b.x, y + 4, style);
    plotText(group, (a.x + b.x) / 2, y - 4, format(shape.right - shape.left) + " m", { fill: color, "text-anchor": "middle" });
  }
  if (b.y - a.y > 38) {
    const x = b.x + 12;
    line(group, x, a.y, x, b.y, style);
    line(group, x - 4, a.y, x + 4, a.y, style);
    line(group, x - 4, b.y, x + 4, b.y, style);
    plotText(group, x + 5, (a.y + b.y) / 2 + 4, format(shape.top - shape.bottom) + " m", { fill: color });
  }
}

function paintPlate(result) {
  const frame = fitPlate(result.shapes);
  if (!frame) return;
  plateFrame = frame;
  const layer = byId("plate-drawing"), mask = byId("material-mask");
  layer.replaceChildren();
  mask.replaceChildren();
  const bounds = { x: 0, y: 0, width: frame.width, height: frame.height };
  for (const [key, value] of Object.entries(bounds)) mask.setAttribute(key, value);
  const paths = result.shapes.map(shape => footprintPath(shape, frame));
  plate.steps.forEach((step, i) => {
    svgNode(mask, "path", { d: paths[i], fill: step.operation === "add" ? "white" : "black" });
  });
  const material = svgNode(layer, "g", { mask: "url(#material-mask)", "pointer-events": "none" });
  svgNode(material, "rect", { ...bounds, fill: "#357465", "fill-opacity": .85 });
  svgNode(material, "rect", { ...bounds, fill: "url(#plate-hatch)" });
  for (const path of paths) svgNode(material, "path", { d: path, fill: "none", stroke: "#9ae0c4", "stroke-width": 2.6 });
  const index = plate.steps.findIndex(step => step.id === plate.selected);
  if (index >= 0) {
    const isCut = plate.steps[index].operation === "cut";
    const color = isCut ? "#ffb393" : "#b5ead1";
    svgNode(layer, "path", { d: paths[index], fill: "none", stroke: color, "stroke-width": 1.6,
      "stroke-dasharray": isCut ? "6 4" : "none", "pointer-events": "none" });
    drawDimensions(layer, result.shapes[index], color);
  }
  plate.steps.forEach((step, i) => {
    const hit = svgNode(layer, "path", { d: paths[i], fill: "transparent", stroke: "transparent",
      "stroke-width": 6, "pointer-events": "all", "class": "piece-hit", "data-piece": step.id });
    svgNode(hit, "title", {}, stepName(step));
  });
  const center = result.center ? screenPoint(result.center, frame) : null;
  if (center) drawCenter(layer, center, frame);
  else plotText(layer, frame.width / 2, 24, "No material remaining", { "text-anchor": "middle", fill: "#ffdc79", "pointer-events": "none" });
  const figureCenters = new Map();
  for (const step of plate.steps) {
    if (step.operation !== "add") continue;
    const point = measurePlate([step]).center;
    if (!point) continue;
    const key = point.x.toFixed(8) + "," + point.y.toFixed(8);
    const entry = figureCenters.get(key) || { point, labels: [] };
    entry.labels.push(letterFor(step.id));
    figureCenters.set(key, entry);
  }
  const descriptions = [];
  for (const { point, labels } of figureCenters.values()) {
    const position = screenPoint(point, frame);
    const marker = svgNode(layer, "g", { "pointer-events": "none" });
    svgNode(marker, "circle", { cx: position.x, cy: position.y, r: 3.5,
      fill: "#94e6ff", stroke: "#123437", "stroke-width": 1 });
    const label = labels.join(", ");
    plotText(marker, position.x - 7, position.y + 15, label, {
      fill: "#94e6ff", "text-anchor": "end", "font-weight": 700 });
    descriptions.push(label + " " + pair(point) + " m");
  }
  byId("plate-desc").textContent = center ? "Remaining area " + format(result.area) + " square meters. Centroid G at " + pair(result.center) + " meters." : "The centroid is undefined because the remaining area is zero.";
  if (descriptions.length) byId("plate-desc").textContent += " Figure centroids: " + descriptions.join("; ") + ".";
}


function updatePlateEditor(result, preservedInput) {
  const step = activeStep(), choosing = Boolean(plateTool);
  const select = byId("plate-piece");
  const signature = plate.steps.map(s => s.id + ":" + s.operation + ":" + s.kind).join("|");
  if (select.dataset.items !== signature) {
    select.replaceChildren(...plate.steps.map(s => new Option(stepName(s), String(s.id))));
    select.dataset.items = signature;
  }
  if (step) select.value = step.id;
  byId("piece-picker").hidden = choosing || !step;
  byId("shape-tools").hidden = !step && !choosing;
  byId("plate-fields").hidden = choosing || !step;
  byId("cancel-tool").hidden = !choosing;
  byId("plate-cut").disabled = !result.center;
  byId("plate-add").setAttribute("aria-pressed", String(plateTool === "add"));
  byId("plate-cut").setAttribute("aria-pressed", String(plateTool === "cut"));
  byId("tool-label").textContent = choosing ? (plateTool === "cut" ? "Choose the shape to cut out" : "Choose the shape to add")
    : step ? "Shape of " + letterFor(step.id) : "Shape";
  for (const button of byId("shape-palette").children) button.setAttribute("aria-pressed", String(!choosing && step?.kind === button.dataset.kind));
  const help = byId("plate-help");
  help.hidden = !choosing && Boolean(step);
  help.textContent = choosing ? "Choose an outline, then adjust its size and position." : "Add a shape to start a plate.";
  if (!step || choosing) return;
  const definition = outlines[step.kind];
  byId("sa-label").textContent = definition.a;
  byId("sb-label").textContent = definition.b || "Height";
  byId("sb-wrap").hidden = !definition.b;
  byId("apex-wrap").hidden = step.kind !== "triangle";
  if (preservedInput !== byId("shape-apex")) byId("shape-apex").value = step.apex;
  for (const [key, label] of [["a", definition.a], ["b", definition.b || "Height"], ["x","Left edge x"], ["y","Bottom edge y"]]) {
    const field = byId("shape-" + key);
    field.setAttribute("aria-label", label + " in meters");
    if (field !== preservedInput && field.value !== String(step[key])) field.value = step[key];
  }
  byId("plate-delete-label").textContent = step.operation === "cut" ? "Undo this cut" : "Delete this shape";
}

function renderPlate(preservedInput) {
  plateResult = measurePlate(plate.steps);
  const r = plateResult;
  updatePlateEditor(r, preservedInput);
  showMetric("plate-center", r.center ? pair(r.center) : "Undefined", r.center ? "m" : "");
  showMetric("plate-area", format(r.area, 2), "m²");
  const index = plate.steps.findIndex(s => s.id === plate.selected);
  let status = "Add material to make a plate.";
  if (index >= 0) {
    const s = plate.steps[index];
    status = stepName(s) + (s.operation === "cut" ? " removes " : " adds ") + format(Math.abs(r.changes[index].area), 3) + " m².";
  }
  byId("plate-status").textContent = status;
  paintPlate(r);
}

function showModel(points, nextPlate = mainPlate) {
  plateTool = null;
  plateDrag = null;
  byId("plate-plot").classList.remove("is-dragging");
  byId("plate-lab").hidden = points;
  byId("point-lab").hidden = !points;
  byId("point-preset").hidden = !points;
  byId("mode-points").setAttribute("aria-pressed", String(points));
  byId("mode-plates").setAttribute("aria-pressed", String(!points));
  byId("intro-line").textContent = points ? "Add, reduce, or move a mass to see where the system balances."
    : "Add material or cut part of a single plate to see its centroid move.";
  if (points) render();
  else { plate = nextPlate; renderPlate(); }
}

function chooseTool(tool) {
  if (tool === "cut" && !plateResult.center) return;
  plateTool = plateTool === tool ? null : tool;
  updatePlateEditor(plateResult);
  if (plateTool) byId("shape-palette").querySelector("button").focus({ preventScroll: true });
}

function baseForNewStep() {
  const current = activeStep();
  if (current?.operation === "add") return traceFootprint(current);
  const previous = plate.steps.slice().reverse().find(s => s.operation === "add");
  return previous ? traceFootprint(previous) : { left: 0, right: 4, bottom: 0, top: 4 };
}

// Start an edge cut on real material, including when a curved or triangular plate is selected.
function newStep(kind) {
  const base = baseForNewStep();
  const size = Math.max(.1, rounded(Math.min(base.right - base.left, base.top - base.bottom) / 2, 1));
  let a = size;
  if (kind === "semi" || kind === "circle") a = Math.max(.1, rounded(size / 2, 1));
  if (kind === "rectangle") a = rounded(1.5 * size, 1);
  const step = plateStep(plate.nextId, plateTool, kind, a, size, 0, 0);
  if (step.operation === "add") {
    step.x = plate.steps.length ? clamp(rounded(base.right, 1), -1000, 1000) : 0;
    step.y = plate.steps.length ? base.bottom : 0;
    return step;
  }
  const box = traceFootprint(step), w = box.right, h = box.top;
  const locations = [
    [base.right - w, base.top - h], [base.left, base.top - h], [base.right - w, base.bottom],
    [base.left, base.bottom], [(base.left + base.right - w) / 2, (base.top + base.bottom - h) / 2]
  ];
  if (plateResult.interior) locations.push([plateResult.interior.x - w / 2, plateResult.interior.y - h / 2]);
  let fallback = null;
  for (const [x, y] of locations) {
    step.x = clamp(rounded(x, 1), -1000, 1000);
    step.y = clamp(rounded(y, 1), -1000, 1000);
    const changed = Math.abs(measurePlate([...plate.steps, step]).changes.at(-1).area);
    if (changed > 1e-9 && changed < plateResult.area - 1e-9) return step;
    if (changed > 1e-9 && !fallback) fallback = { ...step };
  }
  return fallback || step;
}

function selectOutline(kind) {
  if (plateTool) {
    const step = newStep(kind);
    plate.steps.push(step); plate.nextId++; plate.selected = step.id;
    plateTool = null;
    renderPlate();
    notifyUser(step.operation === "cut" ? "Cut applied. Drag or resize the cutout to change it." : "Shape added. Drag it or edit its dimensions.");
    return;
  }
  const step = activeStep();
  if (!step || step.kind === kind) return;
  const width = (step.kind === "semi" || step.kind === "circle") ? 2 * step.a : step.a;
  const height = step.kind === "circle" ? width : outlines[step.kind].b ? step.b : step.a;
  const size = kind === "circle" ? Math.min(width, height) / 2 : kind === "semi" ? Math.min(width / 2, height) : outlines[kind].b ? width : Math.min(width, height);
  step.kind = kind; step.a = clamp(rounded(size, 1), .1, 100); step.b = clamp(rounded(height, 1), .1, 100);
  renderPlate();
}

function bindPlateField(key) {
  const field = byId("shape-" + key);
  field.addEventListener("input", () => {
    const step = activeStep();
    if (!step || !Number.isFinite(field.valueAsNumber) || !field.validity.valid) return;
    step[key] = rounded(field.valueAsNumber, 1);
    renderPlate(field);
  });
  field.addEventListener("blur", () => {
    if (!activeStep() || byId("plate-lab").hidden) return;
    if (!Number.isFinite(field.valueAsNumber) || !field.validity.valid) notifyUser("Enter a value from " + field.min + " to " + field.max + " in steps of " + Number(field.step) + ".");
    updatePlateEditor(plateResult);
  });
  field.addEventListener("keydown", e => { if (e.key === "Enter") field.blur(); });
}

function bindPlateDrag() {
  const plot = byId("plate-plot");
  plot.addEventListener("pointerdown", event => {
    const hit = event.target.closest(".piece-hit");
    if (!hit || plateDrag || plateTool || event.button !== 0) return;
    event.preventDefault();
    plate.selected = Number(hit.dataset.piece);
    const step = activeStep();
    plateDrag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, x: step.x, y: step.y };
    plot.setPointerCapture(event.pointerId);
    plot.classList.add("is-dragging");
    renderPlate();
  });
  plot.addEventListener("pointermove", event => {
    if (!plateDrag || plateDrag.pointerId !== event.pointerId) return;
    const step = activeStep();
    const x = rounded(clamp(plateDrag.x + (event.clientX - plateDrag.startX) / plateFrame.scale, -1000, 1000), 1);
    const y = rounded(clamp(plateDrag.y - (event.clientY - plateDrag.startY) / plateFrame.scale, -1000, 1000), 1);
    if (x === step.x && y === step.y) return;
    step.x = x; step.y = y;
    renderPlate();
  });
  function finish(event) {
    if (!plateDrag || plateDrag.pointerId !== event.pointerId) return;
    plateDrag = null;
    if (plot.hasPointerCapture(event.pointerId)) plot.releasePointerCapture(event.pointerId);
    plot.classList.remove("is-dragging");
    renderPlate();
  }
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) plot.addEventListener(name, finish);
}

document.addEventListener("DOMContentLoaded", () => {
  for (const [kind, definition] of Object.entries(outlines)) {
    const button = document.createElement("button");
    button.type = "button"; button.className = "shape-option"; button.dataset.kind = kind;
    button.setAttribute("aria-label", definition.name);
    const svg = svgNode(button, "svg", { viewBox: "0 0 28 22", "aria-hidden": "true" });
    svgNode(svg, "path", { d: definition.icon });
    const label = document.createElement("span");
    label.textContent = definition.name;
    button.append(label);
    button.addEventListener("click", () => selectOutline(kind));
    byId("shape-palette").append(button);
  }
  byId("mode-plates").addEventListener("click", () => showModel(false, byId("plate-lab").hidden ? mainPlate : plate));
  byId("mode-points").addEventListener("click", () => showModel(true));
  byId("plate-add").addEventListener("click", () => chooseTool("add"));
  byId("plate-cut").addEventListener("click", () => chooseTool("cut"));
  byId("cancel-tool").addEventListener("click", () => { plateTool = null; updatePlateEditor(plateResult); });
  byId("plate-piece").addEventListener("change", e => { plate.selected = Number(e.target.value); renderPlate(); });
  byId("plate-delete").addEventListener("click", () => {
    const index = plate.steps.findIndex(s => s.id === plate.selected);
    if (index < 0) return;
    const [removed] = plate.steps.splice(index, 1);
    plate.selected = plate.steps[Math.min(index, plate.steps.length - 1)]?.id ?? null;
    renderPlate();
    notifyUser(removed.operation === "cut" ? "Cut undone." : "Shape deleted.");
  });
  byId("plate-rotate").addEventListener("click", () => {
    const step = activeStep();
    if (step) { step.turn = (step.turn + 1) % 4; renderPlate(); }
  });
  byId("plate-reset").addEventListener("click", () => {
    Object.assign(plate, createPlate(plate.starting));
    plateTool = null; renderPlate(); notifyUser("Starting plate restored.");
  });
  byId("point-cut").addEventListener("click", () => {
    const p = selectedMass();
    if (state.masses.length !== 1 || !p || p.mass <= 0) return;
    const key = [p.id, p.mass, p.x, p.y].join("|");
    if (key !== conversionKey || !convertedPlate) {
      convertedPlate = createPlate(plateStep(0, "add", "square", 2, 2, rounded(p.x - 1, 1), rounded(p.y - 1, 1)));
      conversionKey = key;
    }
    showModel(false, convertedPlate);
    chooseTool("cut");
    notifyUser("The single mass is modeled as a 2 m square with the same starting center.");
  });
  for (const key of ["a","b","x","y","apex"]) bindPlateField(key);
  bindPlateDrag();
  showModel(false);
  const redraw = () => { if (!byId("plate-lab").hidden && plateResult) paintPlate(plateResult); };
  if ("ResizeObserver" in window) new ResizeObserver(redraw).observe(byId("plate-plot"));
  else window.addEventListener("resize", redraw);
});
