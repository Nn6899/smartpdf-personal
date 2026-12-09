// Main SPA controller & router for SmartPDF Personal (White / Soft-Blue, zero ads/login, AI API Key Hub)

import { CATEGORIES, TOOLS, getToolById } from './tools/catalog.js';
import { renderFlipbookTool } from './tools/flipbook3d.js';
import { renderOrganizeTool } from './tools/organizeTools.js';
import { renderAnnotateTool } from './tools/annotateTools.js';
import { renderConvertTool } from './tools/convertTools.js';
import { renderSecurityTool } from './tools/securityTools.js';
import { renderBrightenTool } from './tools/brightenTool.js';
import { renderAiAssistantTool } from './tools/aiAssistant.js';
import {
  DEEPSEEK_MODELS,
  GEMINI_MODELS,
  OPENAI_MODELS,
  callAI,
  fetchAvailableGeminiModels,
  hasAnyAiKey,
  loadAiSettings,
  saveAiSettings,
} from './utils/aiClient.js';
import { renderIcon } from './utils/icons.js';

const appRoot = document.getElementById('app-main');
const themeBtn = document.getElementById('btn-theme');
const homeBtn = document.getElementById('btn-home');
const flipBtn = document.getElementById('btn-quick-flip');
const aiAssistBtn = document.getElementById('btn-ai-assistant');
const aiKeysBtn = document.getElementById('btn-ai-keys');
const aiDot = document.getElementById('ai-dot');

const aiModal = document.getElementById('ai-modal');
const aiModalClose = document.getElementById('ai-modal-close');
const aiProvSel = document.getElementById('ai-provider');
const aiKeyGemini = document.getElementById('ai-key-gemini');
const aiModelGemini = document.getElementById('ai-model-gemini');
const aiModelGeminiCustom = document.getElementById('ai-model-gemini-custom');
const aiKeyOpenai = document.getElementById('ai-key-openai');
const aiModelOpenai = document.getElementById('ai-model-openai');
const aiKeyDeepseek = document.getElementById('ai-key-deepseek');
const aiModelDeepseek = document.getElementById('ai-model-deepseek');
const aiModalStatus = document.getElementById('ai-modal-status');

function populateModelSelect(sel, list, selectedId) {
  sel.innerHTML = list.map((m) => `<option value="${m.id}">${m.label}</option>`).join('');
  if (selectedId && list.some((m) => m.id === selectedId)) {
    sel.value = selectedId;
  }
}

populateModelSelect(aiModelGemini, GEMINI_MODELS, 'gemini-2.5-pro');
populateModelSelect(aiModelOpenai, OPENAI_MODELS, 'gpt-4o-mini');
populateModelSelect(aiModelDeepseek, DEEPSEEK_MODELS, 'deepseek-chat');

aiModelGemini.addEventListener('change', () => {
  aiModelGeminiCustom.value = aiModelGemini.value;
});

const state = {
  activeCat: 'all',
  query: '',
  theme: localStorage.getItem('spdf_theme') || 'soft-blue',
};

function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
  themeBtn.textContent = state.theme === 'soft-blue' ? 'Nền: Xanh nhẹ' : 'Nền: Trắng';
}

function updateAiDot() {
  aiDot.classList.toggle('ready', hasAnyAiKey());
}

function openAiModal() {
  const cfg = loadAiSettings();
  aiProvSel.value = cfg.activeProvider || 'gemini';
  aiKeyGemini.value = cfg.geminiKey || '';
  populateModelSelect(aiModelGemini, GEMINI_MODELS, cfg.geminiModel);
  aiModelGeminiCustom.value = cfg.geminiModel || 'gemini-2.5-pro';
  aiKeyOpenai.value = cfg.openaiKey || '';
  populateModelSelect(aiModelOpenai, OPENAI_MODELS, cfg.openaiModel);
  aiKeyDeepseek.value = cfg.deepseekKey || '';
  populateModelSelect(aiModelDeepseek, DEEPSEEK_MODELS, cfg.deepseekModel);
  aiModalStatus.textContent = '';
  aiModal.style.display = 'flex';
}

function collectAiModal() {
  return {
    activeProvider: aiProvSel.value,
    geminiKey: aiKeyGemini.value.trim(),
    geminiModel: (aiModelGeminiCustom.value || aiModelGemini.value || 'gemini-2.5-pro').trim(),
    openaiKey: aiKeyOpenai.value.trim(),
    openaiModel: aiModelOpenai.value || 'gpt-4o-mini',
    deepseekKey: aiKeyDeepseek.value.trim(),
    deepseekModel: aiModelDeepseek.value || 'deepseek-chat',
  };
}

document.getElementById('ai-fetch-gemini-models').addEventListener('click', async () => {
  aiModalStatus.textContent = 'Đang tải danh sách model khả dụng từ Google Gemini...';
  try {
    const models = await fetchAvailableGeminiModels(aiKeyGemini.value);
    if (!models.length) throw new Error('Không tìm thấy model Gemini nào phù hợp.');
    const cur = aiModelGeminiCustom.value.trim();
    populateModelSelect(aiModelGemini, models, cur);
    aiModelGeminiCustom.value = aiModelGemini.value;
    aiModalStatus.textContent = `Đã tải ${models.length} model Gemini trực tiếp từ API Key của bạn!`;
  } catch (err) {
    aiModalStatus.textContent = `Lỗi tải model: ${err.message}`;
  }
});

aiKeysBtn.addEventListener('click', openAiModal);
aiModalClose.addEventListener('click', () => (aiModal.style.display = 'none'));
aiModal.addEventListener('click', (e) => {
  if (e.target === aiModal) aiModal.style.display = 'none';
});

document.getElementById('ai-toggle-vis').addEventListener('click', () => {
  const nextType = aiKeyGemini.type === 'password' ? 'text' : 'password';
  [aiKeyGemini, aiKeyOpenai, aiKeyDeepseek].forEach((inp) => (inp.type = nextType));
});

document.getElementById('ai-save-btn').addEventListener('click', () => {
  saveAiSettings(collectAiModal());
  updateAiDot();
  aiModalStatus.textContent = 'Đã lưu API Key vào trình duyệt!';
});

document.getElementById('ai-clear-btn').addEventListener('click', () => {
  [aiKeyGemini, aiKeyOpenai, aiKeyDeepseek].forEach((inp) => (inp.value = ''));
  saveAiSettings(collectAiModal());
  updateAiDot();
  aiModalStatus.textContent = 'Đã xóa toàn bộ API Key khỏi trình duyệt.';
});

document.getElementById('ai-test-btn').addEventListener('click', async () => {
  const cfg = collectAiModal();
  saveAiSettings(cfg);
  updateAiDot();
  aiModalStatus.textContent = `Đang kiểm tra kết nối ${cfg.activeProvider.toUpperCase()}...`;
  try {
    const res = await callAI({
      providerOverride: cfg.activeProvider,
      userPrompt: 'Trả lời ngắn gọn: OK',
    });
    aiModalStatus.textContent = `Kết nối thành công! Phản hồi: "${res.slice(0, 60)}"`;
  } catch (err) {
    aiModalStatus.textContent = `Lỗi kiểm tra: ${err.message}`;
  }
});

themeBtn.addEventListener('click', () => {
  state.theme = state.theme === 'soft-blue' ? 'pure-white' : 'soft-blue';
  localStorage.setItem('spdf_theme', state.theme);
  applyTheme();
});

function navigate(route) {
  window.location.hash = route;
}

homeBtn.addEventListener('click', () => navigate('#/'));
flipBtn.addEventListener('click', () => navigate('#/tools/flipbook'));
aiAssistBtn.addEventListener('click', () => navigate('#/tools/ai-assistant'));

function getCurrentRouteToolId() {
  const hash = window.location.hash || '';
  const mHash = hash.match(/#\/tools\/([^/?#]+)/);
  if (mHash) return mHash[1];
  const mPath = window.location.pathname.match(/\/tools\/([^/?#]+)/);
  if (mPath) return mPath[1];
  return null;
}

function renderHome() {
  const catButtons = CATEGORIES.map(
    (c) => `<button class="cat-pill ${state.activeCat === c.id ? 'active' : ''}" data-cat="${c.id}">${c.label}</button>`
  ).join('');

  const q = state.query.trim().toLowerCase();
  const filtered = TOOLS.filter((t) => {
    if (state.activeCat !== 'all' && t.category !== state.activeCat) return false;
    if (q && !t.title.toLowerCase().includes(q) && !t.desc.toLowerCase().includes(q)) return false;
    return true;
  });

  const cardsHtml = filtered
    .map(
      (t) => `
      <a class="tool-card" href="#/tools/${t.id}" data-tool="${t.id}">
        <div class="tool-card-top">
          <div class="tool-icon">${renderIcon(t.icon)}</div>
          ${t.badge ? `<span class="tool-badge">${t.badge}</span>` : ''}
        </div>
        <h4>${t.title}</h4>
        <p>${t.desc}</p>
      </a>
    `
    )
    .join('');

  appRoot.innerHTML = `
    <section class="home-toolbar">
      <div class="cat-bar">${catButtons}</div>
      <input type="search" id="home-search" class="input home-search" placeholder="Tìm nhanh công cụ (VD: 3D, ghép, nén, ký tên, OCR...)" value="${state.query.replace(/"/g, '&quot;')}" />
    </section>
    <section class="tools-grid">${cardsHtml || '<p class="muted">Không tìm thấy công cụ phù hợp.</p>'}</section>
  `;

  appRoot.querySelectorAll('.cat-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeCat = btn.dataset.cat;
      renderHome();
    });
  });

  const searchInp = appRoot.querySelector('#home-search');
  searchInp.addEventListener('input', () => {
    state.query = searchInp.value;
    renderHome();
    const nextInp = appRoot.querySelector('#home-search');
    if (nextInp) {
      nextInp.focus();
      nextInp.setSelectionRange(nextInp.value.length, nextInp.value.length);
    }
  });
}

function renderToolWorkspace(toolId) {
  if (toolId === 'ai-assistant') {
    appRoot.innerHTML = `
      <div class="workspace-bar">
        <button id="ws-back" class="btn btn-soft btn-sm">← Tất cả công cụ</button>
        <div class="ws-title"><h2>Trợ lý AI Đọc Hiểu PDF</h2></div>
        <button id="ws-open-keys" class="btn btn-soft btn-sm">Cài đặt API Key AI</button>
      </div>
      <div id="ws-body"></div>
    `;
    appRoot.querySelector('#ws-back').addEventListener('click', () => navigate('#/'));
    appRoot.querySelector('#ws-open-keys').addEventListener('click', openAiModal);
    renderAiAssistantTool(appRoot.querySelector('#ws-body'));
    return;
  }

  const tool = getToolById(toolId);
  if (!tool) {
    renderHome();
    return;
  }

  const quickSwitcher = TOOLS.map(
    (t) => `<option value="${t.id}" ${t.id === toolId ? 'selected' : ''}>${t.title}</option>`
  ).join('');

  appRoot.innerHTML = `
    <div class="workspace-bar">
      <button id="ws-back" class="btn btn-soft btn-sm">← Tất cả công cụ</button>
      <div class="ws-title">
        <span class="tool-icon-sm">${renderIcon(tool.icon)}</span>
        <h2>${tool.title}</h2>
      </div>
      <select id="ws-switch" class="input ws-switch" title="Chuyển nhanh công cụ">${quickSwitcher}</select>
    </div>
    <div id="ws-body"></div>
  `;

  appRoot.querySelector('#ws-back').addEventListener('click', () => navigate('#/'));
  appRoot.querySelector('#ws-switch').addEventListener('change', (e) => {
    navigate(`#/tools/${e.target.value}`);
  });

  const body = appRoot.querySelector('#ws-body');
  if (toolId === 'flipbook') renderFlipbookTool(body);
  else if (toolId === 'brighten-pdf') renderBrightenTool(body);
  else if (['merge-pdf', 'split-pdf', 'compress-pdf', 'rotate-pdf', 'delete-pages', 'crop-pdf'].includes(toolId))
    renderOrganizeTool(toolId, body);
  else if (['watermark-pdf', 'stamp-pdf', 'sign-pdf', 'redact-pdf'].includes(toolId))
    renderAnnotateTool(toolId, body);
  else if (['images-to-pdf', 'pdf-to-images', 'pdf-to-word', 'pdf-to-excel', 'grayscale-pdf', 'ocr-pdf'].includes(toolId))
    renderConvertTool(toolId, body);
  else if (['protect-pdf', 'unlock-pdf'].includes(toolId))
    renderSecurityTool(toolId, body);
}

function route() {
  const toolId = getCurrentRouteToolId();
  if (toolId) renderToolWorkspace(toolId);
  else renderHome();
}

applyTheme();
updateAiDot();
window.addEventListener('hashchange', route);
window.addEventListener('popstate', route);
route();
