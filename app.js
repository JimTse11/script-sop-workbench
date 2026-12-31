"use strict";

/* 脚本执行 SOP 工作台（脱敏开源版）
   零依赖单页应用：数据保存在浏览器 localStorage，可导出/导入 JSON。
   内置内容均为虚构的通用短视频脚本生产示例。 */

const STORAGE_KEY = "script-sop-workbench-v1";
const NODE_W = 224;
const NODE_H = 118;

function uid() {
  return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}

function seedData() {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    steps: [
      { id: uid(), title: "选题确认", desc: "明确本条视频的主题、目标观众和核心看点，一句话说清。", enabled: true, x: 40, y: 60 },
      { id: uid(), title: "素材收集", desc: "收集参考片段、图片和数据，标注来源与可用范围。", enabled: true, x: 340, y: 60 },
      { id: uid(), title: "脚本大纲", desc: "按钩子、展开、转折、收尾四段列出大纲。", enabled: true, x: 640, y: 60 },
      { id: uid(), title: "初稿撰写", desc: "把大纲扩写成口播稿，控制在目标时长内。", enabled: true, x: 640, y: 280 },
      { id: uid(), title: "拍摄清单", desc: "列出镜头、道具、场地和出镜顺序，逐项打勾。", enabled: true, x: 340, y: 280 },
      { id: uid(), title: "发布复盘", desc: "记录发布时间与数据表现，沉淀下一条的改进点。", enabled: false, x: 40, y: 280 }
    ],
    rules: [
      { id: uid(), category: "流程", content: "每一步完成后再进入下一步，未确认的选题不写稿。", enabled: true },
      { id: uid(), category: "文案", content: "开头三秒给出看点，避免长铺垫。", enabled: true },
      { id: uid(), category: "文案", content: "一句话只讲一个信息点，口播稿按呼吸断句。", enabled: true },
      { id: uid(), category: "发布", content: "标题包含主题关键词，封面文字不超过十二个字。", enabled: false }
    ],
    quotes: [
      { id: uid(), text: "先说结论，再讲过程。", category: "开场", scene: "观点类视频开头", risk: "低", enabled: true },
      { id: uid(), text: "这一步很多人会跳过，但它决定了后面的效果。", category: "转折", scene: "教程类视频中段", risk: "低", enabled: true },
      { id: uid(), text: "把复杂的事情拆成三步，一步一步来。", category: "讲解", scene: "方法拆解", risk: "低", enabled: true },
      { id: uid(), text: "你平时是怎么处理的？评论区聊聊。", category: "互动", scene: "视频结尾引导评论", risk: "中", enabled: false }
    ],
    docs: [
      {
        id: uid(),
        title: "口播脚本模板",
        content: "【钩子】一句话点明看点\n【展开】背景与问题\n【方法】分步骤讲解\n【收尾】总结加互动引导"
      },
      {
        id: uid(),
        title: "标题模板",
        content: "主题关键词 + 具体场景 + 结果预期\n示例：新手剪辑避坑：三个设置先改好"
      }
    ]
  };
}

function normalize(raw) {
  const base = seedData();
  if (!raw || typeof raw !== "object") return base;
  const arr = (v) => (Array.isArray(v) ? v : []);
  return {
    version: Number.isFinite(raw.version) ? raw.version : 1,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date().toISOString(),
    steps: arr(raw.steps).map((s, i) => ({
      id: String(s.id || uid()),
      title: String(s.title || "未命名步骤"),
      desc: String(s.desc || ""),
      enabled: s.enabled !== false,
      x: Number.isFinite(s.x) ? s.x : 40 + (i % 3) * 300,
      y: Number.isFinite(s.y) ? s.y : 60 + Math.floor(i / 3) * 220
    })),
    rules: arr(raw.rules).map((r) => ({
      id: String(r.id || uid()),
      category: String(r.category || "通用"),
      content: String(r.content || ""),
      enabled: r.enabled !== false
    })),
    quotes: arr(raw.quotes).map((q) => ({
      id: String(q.id || uid()),
      text: String(q.text || ""),
      category: String(q.category || "通用"),
      scene: String(q.scene || ""),
      risk: ["低", "中", "高"].includes(q.risk) ? q.risk : "低",
      enabled: q.enabled !== false
    })),
    docs: arr(raw.docs).map((d) => ({
      id: String(d.id || uid()),
      title: String(d.title || "未命名模板"),
      content: String(d.content || "")
    }))
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return normalize(JSON.parse(raw));
  } catch (e) { /* 存储不可用时退回示例数据 */ }
  return seedData();
}

let state = loadState();
let selectedStepId = state.steps.length ? state.steps[0].id : null;
let activeTab = "step";
const view = { x: 0, y: 0, scale: 1 };

const $ = (id) => document.getElementById(id);
const viewport = $("viewport");
const world = $("world");
const nodesEl = $("nodes");
const linksEl = $("links");

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function persist(bump) {
  if (bump) {
    state.version += 1;
    state.updatedAt = new Date().toISOString();
  }
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* 忽略配额错误 */ }
  renderMeta();
}

function renderMeta() {
  $("versionLabel").textContent = "版本 v" + state.version;
  const d = new Date(state.updatedAt);
  $("updatedLabel").textContent = "更新于 " + (isNaN(d) ? state.updatedAt : d.toLocaleString("zh-CN", { hour12: false }));
}

/* ---------- 画布 ---------- */

function applyView() {
  world.style.transform = "translate(" + view.x + "px," + view.y + "px) scale(" + view.scale + ")";
  $("zoomLabel").textContent = Math.round(view.scale * 100) + "%";
}

function renderLinks() {
  let html = "";
  for (let i = 0; i + 1 < state.steps.length; i++) {
    const a = state.steps[i];
    const b = state.steps[i + 1];
    const x1 = a.x + NODE_W, y1 = a.y + NODE_H / 2;
    const x2 = b.x, y2 = b.y + NODE_H / 2;
    const bend = Math.max(40, Math.abs(x2 - x1) / 2);
    const cls = a.enabled && b.enabled ? "" : ' class="disabled-link"';
    html += '<path' + cls + ' d="M ' + x1 + " " + y1 +
      " C " + (x1 + bend) + " " + y1 + ", " + (x2 - bend) + " " + y2 +
      ", " + x2 + " " + y2 + '"/>';
    html += '<circle cx="' + x2 + '" cy="' + y2 + '" r="4" fill="#6c7cff"/>';
  }
  linksEl.innerHTML = html;
}

function renderCanvas() {
  $("emptyCanvas").hidden = state.steps.length > 0;
  nodesEl.innerHTML = state.steps.map((s, i) =>
    '<article class="node' + (s.id === selectedStepId ? " selected" : "") + (s.enabled ? "" : " disabled") +
    '" data-id="' + esc(s.id) + '" style="left:' + s.x + "px;top:" + s.y + 'px" tabindex="0" aria-label="步骤 ' +
    (i + 1) + " " + esc(s.title) + '">' +
    '<div class="node-head"><span class="node-order">' + (i + 1) + '</span>' +
    '<span class="node-title">' + esc(s.title) + "</span></div>" +
    '<p class="node-desc">' + esc(s.desc) + "</p>" +
    '<div class="node-state">' + (s.enabled ? "● 启用中" : "○ 已停用") + "</div></article>"
  ).join("");
  renderLinks();
}

function autoLayout() {
  const cols = 3;
  state.steps.forEach((s, i) => {
    const row = Math.floor(i / cols);
    const colInRow = i % cols;
    const col = row % 2 === 0 ? colInRow : cols - 1 - colInRow; // 蛇形排布，连线更顺
    s.x = 40 + col * 300;
    s.y = 60 + row * 220;
  });
  persist(true);
  renderCanvas();
}

/* 节点拖拽与画布平移/缩放 */
let drag = null;

nodesEl.addEventListener("pointerdown", (e) => {
  const nodeEl = e.target.closest(".node");
  if (!nodeEl) return;
  const step = state.steps.find((s) => s.id === nodeEl.dataset.id);
  if (!step) return;
  selectedStepId = step.id;
  renderCanvas();
  renderStepEditor();
  drag = { type: "node", id: step.id, startX: e.clientX, startY: e.clientY, origX: step.x, origY: step.y, moved: false };
  e.preventDefault();
});

viewport.addEventListener("pointerdown", (e) => {
  if (e.target.closest(".node")) return;
  drag = { type: "pan", startX: e.clientX, startY: e.clientY, origX: view.x, origY: view.y };
  viewport.classList.add("panning");
});

window.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.startX;
  const dy = e.clientY - drag.startY;
  if (drag.type === "pan") {
    view.x = drag.origX + dx;
    view.y = drag.origY + dy;
    applyView();
  } else {
    const step = state.steps.find((s) => s.id === drag.id);
    if (!step) return;
    step.x = Math.max(0, Math.round(drag.origX + dx / view.scale));
    step.y = Math.max(0, Math.round(drag.origY + dy / view.scale));
    drag.moved = true;
    const el = nodesEl.querySelector('[data-id="' + CSS.escape(step.id) + '"]');
    if (el) { el.style.left = step.x + "px"; el.style.top = step.y + "px"; }
    renderLinks();
  }
});

window.addEventListener("pointerup", () => {
  if (drag && drag.type === "node" && drag.moved) persist(true);
  drag = null;
  viewport.classList.remove("panning");
});

viewport.addEventListener("wheel", (e) => {
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.1 : 0.9;
  setZoom(view.scale * factor);
}, { passive: false });

function setZoom(scale) {
  view.scale = Math.min(2, Math.max(0.3, scale));
  applyView();
}

/* ---------- 侧栏：步骤编辑 ---------- */

function selectedStep() {
  return state.steps.find((s) => s.id === selectedStepId) || null;
}

function renderStepEditor() {
  const box = $("tab-step");
  const step = selectedStep();
  if (!step) {
    box.innerHTML = '<p class="hint-text">暂无步骤。点击画布上方的「新增步骤」创建第一步。</p>';
    return;
  }
  const idx = state.steps.indexOf(step);
  box.innerHTML =
    '<h2 class="section-title">编辑步骤 ' + (idx + 1) + " / " + state.steps.length + "</h2>" +
    '<label class="field"><span>标题</span><input type="text" id="stepTitle" value="' + esc(step.title) + '"></label>' +
    '<label class="field"><span>说明</span><textarea id="stepDesc">' + esc(step.desc) + "</textarea></label>" +
    '<div class="switch-row"><span>启用该步骤</span>' +
    '<label class="switch"><input type="checkbox" id="stepEnabled"' + (step.enabled ? " checked" : "") +
    '><span class="track"></span></label></div>' +
    '<div class="row-actions">' +
    '<button type="button" class="btn small" id="stepUp"' + (idx === 0 ? " disabled" : "") + ">↑ 上移</button>" +
    '<button type="button" class="btn small" id="stepDown"' + (idx === state.steps.length - 1 ? " disabled" : "") + ">↓ 下移</button>" +
    '<button type="button" class="btn small danger" id="stepDelete">删除步骤</button></div>' +
    '<p class="hint-text">顺序决定画布连线与生效版 SOP 的执行次序；停用的步骤不会出现在生效版预览中。</p>';

  $("stepTitle").addEventListener("input", (e) => { step.title = e.target.value; renderCanvas(); });
  $("stepTitle").addEventListener("change", () => persist(true));
  $("stepDesc").addEventListener("input", (e) => { step.desc = e.target.value; renderCanvas(); });
  $("stepDesc").addEventListener("change", () => persist(true));
  $("stepEnabled").addEventListener("change", (e) => {
    step.enabled = e.target.checked; persist(true); renderCanvas();
  });
  $("stepUp").addEventListener("click", () => moveStep(idx, -1));
  $("stepDown").addEventListener("click", () => moveStep(idx, 1));
  $("stepDelete").addEventListener("click", () => {
    if (!confirm("确定删除步骤「" + step.title + "」吗？")) return;
    state.steps = state.steps.filter((s) => s.id !== step.id);
    selectedStepId = state.steps.length ? state.steps[Math.min(idx, state.steps.length - 1)].id : null;
    persist(true); renderCanvas(); renderStepEditor();
  });
}

function moveStep(idx, delta) {
  const target = idx + delta;
  if (target < 0 || target >= state.steps.length) return;
  const tmp = state.steps[idx];
  state.steps[idx] = state.steps[target];
  state.steps[target] = tmp;
  persist(true); renderCanvas(); renderStepEditor();
}

/* ---------- 侧栏：通用列表（规则 / 素材句 / 模板） ---------- */

function switchHtml(checked, dataAttr) {
  return '<label class="switch"><input type="checkbox" ' + dataAttr + (checked ? " checked" : "") +
    '><span class="track"></span></label>';
}

function renderRules() {
  const box = $("tab-rules");
  box.innerHTML =
    '<button type="button" class="btn primary add-btn" id="addRule">＋ 新增规则</button>' +
    (state.rules.length ? "" : '<p class="hint-text">暂无规则。</p>') +
    state.rules.map((r) =>
      '<div class="card' + (r.enabled ? "" : " disabled") + '" data-id="' + esc(r.id) + '">' +
      '<label><span>分类</span><input type="text" data-field="category" value="' + esc(r.category) + '"></label>' +
      '<label><span>内容</span><textarea data-field="content">' + esc(r.content) + "</textarea></label>" +
      '<div class="switch-row"><span>启用</span>' + switchHtml(r.enabled, 'data-field="enabled"') + "</div>" +
      '<div class="row-actions"><button type="button" class="btn small danger" data-action="delete">删除规则</button></div></div>'
    ).join("");
  bindList(box, state.rules, renderRules);
  $("addRule").addEventListener("click", () => {
    state.rules.push({ id: uid(), category: "通用", content: "新规则内容", enabled: true });
    persist(true); renderRules();
  });
}

function renderQuotes() {
  const box = $("tab-quotes");
  box.innerHTML =
    '<button type="button" class="btn primary add-btn" id="addQuote">＋ 新增素材句</button>' +
    (state.quotes.length ? "" : '<p class="hint-text">暂无素材句。</p>') +
    state.quotes.map((q) =>
      '<div class="card' + (q.enabled ? "" : " disabled") + '" data-id="' + esc(q.id) + '">' +
      '<label><span>素材句</span><textarea data-field="text">' + esc(q.text) + "</textarea></label>" +
      '<div class="grid-2">' +
      '<label><span>分类</span><input type="text" data-field="category" value="' + esc(q.category) + '"></label>' +
      '<label><span>适用场景</span><input type="text" data-field="scene" value="' + esc(q.scene) + '"></label>' +
      "</div>" +
      '<label><span>风险等级</span><select data-field="risk">' +
      ["低", "中", "高"].map((lv) =>
        '<option value="' + lv + '"' + (q.risk === lv ? " selected" : "") + ">" + lv + "</option>").join("") +
      "</select></label>" +
      '<div class="switch-row"><span>启用</span>' + switchHtml(q.enabled, 'data-field="enabled"') + "</div>" +
      '<div class="row-actions"><button type="button" class="btn small danger" data-action="delete">删除素材句</button></div></div>'
    ).join("");
  bindList(box, state.quotes, renderQuotes);
  $("addQuote").addEventListener("click", () => {
    state.quotes.push({ id: uid(), text: "新的通用素材句。", category: "通用", scene: "通用场景", risk: "低", enabled: true });
    persist(true); renderQuotes();
  });
}

function renderDocs() {
  const box = $("tab-docs");
  box.innerHTML =
    '<button type="button" class="btn primary add-btn" id="addDoc">＋ 新增模板文档</button>' +
    (state.docs.length ? "" : '<p class="hint-text">暂无模板文档。</p>') +
    state.docs.map((d) =>
      '<div class="card" data-id="' + esc(d.id) + '">' +
      '<label><span>标题</span><input type="text" data-field="title" value="' + esc(d.title) + '"></label>' +
      '<label><span>内容</span><textarea data-field="content" rows="6">' + esc(d.content) + "</textarea></label>" +
      '<div class="row-actions"><button type="button" class="btn small danger" data-action="delete">删除模板</button></div></div>'
    ).join("");
  bindList(box, state.docs, renderDocs);
  $("addDoc").addEventListener("click", () => {
    state.docs.push({ id: uid(), title: "新模板", content: "模板内容" });
    persist(true); renderDocs();
  });
}

/* 列表卡片的字段绑定：输入即更新数据，失焦/切换时落盘并升版本 */
function bindList(box, list, rerender) {
  box.querySelectorAll(".card").forEach((card) => {
    const item = list.find((x) => x.id === card.dataset.id);
    if (!item) return;
    card.querySelectorAll("[data-field]").forEach((input) => {
      const field = input.dataset.field;
      if (input.type === "checkbox") {
        input.addEventListener("change", () => {
          item[field] = input.checked;
          persist(true); rerender();
        });
      } else {
        input.addEventListener("input", () => { item[field] = input.value; });
        input.addEventListener("change", () => persist(true));
      }
    });
    const del = card.querySelector('[data-action="delete"]');
    if (del) del.addEventListener("click", () => {
      if (!confirm("确定删除这一条吗？")) return;
      const i = list.indexOf(item);
      if (i >= 0) list.splice(i, 1);
      persist(true); rerender();
    });
  });
}

/* ---------- 生效版预览 ---------- */

function renderPreview() {
  const steps = state.steps.filter((s) => s.enabled);
  const rules = state.rules.filter((r) => r.enabled);
  const quotes = state.quotes.filter((q) => q.enabled);
  $("previewMeta").textContent = "版本 v" + state.version + " · 仅包含启用项 · " +
    new Date(state.updatedAt).toLocaleString("zh-CN", { hour12: false });
  $("previewBody").innerHTML =
    "<h3>执行步骤（" + steps.length + "）</h3>" +
    (steps.length
      ? "<ol>" + steps.map((s) => "<li><strong>" + esc(s.title) + "</strong>：" + esc(s.desc) + "</li>").join("") + "</ol>"
      : '<p class="hint-text">没有启用的步骤。</p>') +
    "<h3>生效规则（" + rules.length + "）</h3>" +
    (rules.length
      ? "<ul>" + rules.map((r) => '<li><span class="tag">' + esc(r.category) + "</span>" + esc(r.content) + "</li>").join("") + "</ul>"
      : '<p class="hint-text">没有启用的规则。</p>') +
    "<h3>可用素材句（" + quotes.length + "）</h3>" +
    (quotes.length
      ? "<ul>" + quotes.map((q) =>
          '<li><span class="tag">' + esc(q.category) + '</span><span class="tag">风险 ' + esc(q.risk) + "</span>" +
          esc(q.text) + ' <span class="hint-text">（' + esc(q.scene) + "）</span></li>").join("") + "</ul>"
      : '<p class="hint-text">没有启用的素材句。</p>') +
    "<h3>模板文档（" + state.docs.length + "）</h3>" +
    (state.docs.length
      ? state.docs.map((d) => "<p><strong>" + esc(d.title) + "</strong></p><pre>" + esc(d.content) + "</pre>").join("")
      : '<p class="hint-text">暂无模板文档。</p>');
}

/* ---------- 导入 / 导出 / 恢复 ---------- */

function exportJson() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "script-sop-workbench-v" + state.version + ".json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function importJson(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!parsed || typeof parsed !== "object" ||
          !Array.isArray(parsed.steps) || !Array.isArray(parsed.rules) ||
          !Array.isArray(parsed.quotes) || !Array.isArray(parsed.docs)) {
        alert("导入失败：文件格式不正确，需要包含 steps / rules / quotes / docs 四个数组。");
        return;
      }
      if (!confirm("导入将覆盖当前全部数据，确定继续吗？")) return;
      state = normalize(parsed);
      selectedStepId = state.steps.length ? state.steps[0].id : null;
      persist(true);
      renderAll();
    } catch (e) {
      alert("导入失败：无法解析该 JSON 文件。");
    }
  };
  reader.readAsText(file);
}

/* ---------- 初始化与全局事件 ---------- */

function renderAll() {
  renderMeta();
  applyView();
  renderCanvas();
  renderStepEditor();
  renderRules();
  renderQuotes();
  renderDocs();
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    activeTab = tab.dataset.tab;
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t === tab));
    ["step", "rules", "quotes", "docs"].forEach((name) => {
      $("tab-" + name).hidden = name !== activeTab;
    });
  });
});

$("addStepBtn").addEventListener("click", () => {
  const n = state.steps.length;
  const step = {
    id: uid(), title: "新步骤 " + (n + 1), desc: "填写这一步要做什么。",
    enabled: true, x: 40 + (n % 3) * 300, y: 60 + Math.floor(n / 3) * 220
  };
  state.steps.push(step);
  selectedStepId = step.id;
  persist(true); renderCanvas(); renderStepEditor();
});

$("autoLayoutBtn").addEventListener("click", autoLayout);
$("zoomInBtn").addEventListener("click", () => setZoom(view.scale * 1.2));
$("zoomOutBtn").addEventListener("click", () => setZoom(view.scale / 1.2));
$("resetViewBtn").addEventListener("click", () => {
  view.x = 0; view.y = 0; view.scale = 1; applyView();
});

$("previewBtn").addEventListener("click", () => {
  renderPreview();
  $("previewOverlay").hidden = false;
});
$("closePreviewBtn").addEventListener("click", () => { $("previewOverlay").hidden = true; });
$("previewOverlay").addEventListener("click", (e) => {
  if (e.target === $("previewOverlay")) $("previewOverlay").hidden = true;
});

$("exportBtn").addEventListener("click", exportJson);
$("importFile").addEventListener("change", (e) => {
  if (e.target.files && e.target.files[0]) importJson(e.target.files[0]);
  e.target.value = "";
});
$("resetBtn").addEventListener("click", () => {
  if (!confirm("恢复示例数据将覆盖当前全部内容，确定继续吗？")) return;
  state = seedData();
  selectedStepId = state.steps.length ? state.steps[0].id : null;
  persist(false);
  renderAll();
});

renderAll();
