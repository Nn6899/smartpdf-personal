// Browser-side AI client for ChatGPT (OpenAI), Google Gemini (multi-model), and DeepSeek
// Keys & selected models are stored strictly in browser localStorage.

const STORAGE_KEY = 'spdf_ai_config_v1';

export const GEMINI_MODELS = [
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Nhanh & Cân bằng)' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (Suy luận mạnh & Bảng biểu/Toán)' },
  { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash Preview (Thế hệ mới - Nhanh)' },
  { id: 'gemini-3-pro-preview', label: 'Gemini 3 Pro Preview (Thế hệ mới - Cao cấp)' },
  { id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro Preview (Cao cấp nhất)' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash (Ổn định)' },
];

export const OPENAI_MODELS = [
  { id: 'gpt-4o-mini', label: 'GPT-4o mini (Nhanh, tiết kiệm token)' },
  { id: 'gpt-4o', label: 'GPT-4o (Mạnh mẽ & Vision chuẩn)' },
  { id: 'gpt-4.1', label: 'GPT-4.1 (Suy luận nâng cao)' },
];

export const DEEPSEEK_MODELS = [
  { id: 'deepseek-chat', label: 'DeepSeek-V3 (deepseek-chat)' },
  { id: 'deepseek-reasoner', label: 'DeepSeek-R1 (deepseek-reasoner)' },
];

export const AI_PROVIDERS = [
  { id: 'gemini', name: 'Google Gemini', supportsVision: true },
  { id: 'openai', name: 'ChatGPT / OpenAI', supportsVision: true },
  { id: 'deepseek', name: 'DeepSeek', supportsVision: false },
];

export function loadAiSettings() {
  const defaults = {
    activeProvider: 'gemini',
    geminiKey: '',
    geminiModel: 'gemini-2.5-pro',
    openaiKey: '',
    openaiModel: 'gpt-4o-mini',
    deepseekKey: '',
    deepseekModel: 'deepseek-chat',
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

export function saveAiSettings(cfg) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  window.dispatchEvent(new CustomEvent('spdf-ai-updated', { detail: cfg }));
}

export function getActiveApiKey(cfg = loadAiSettings(), overrideProvider = null) {
  const prov = overrideProvider || cfg.activeProvider || 'gemini';
  if (prov === 'gemini') {
    return {
      provider: 'gemini',
      apiKey: (cfg.geminiKey || '').trim(),
      model: (cfg.geminiModel || 'gemini-2.5-pro').trim(),
    };
  }
  if (prov === 'openai') {
    return {
      provider: 'openai',
      apiKey: (cfg.openaiKey || '').trim(),
      model: (cfg.openaiModel || 'gpt-4o-mini').trim(),
    };
  }
  return {
    provider: 'deepseek',
    apiKey: (cfg.deepseekKey || '').trim(),
    model: (cfg.deepseekModel || 'deepseek-chat').trim(),
  };
}

export function hasAnyAiKey() {
  const cfg = loadAiSettings();
  return Boolean((cfg.geminiKey || '').trim() || (cfg.openaiKey || '').trim() || (cfg.deepseekKey || '').trim());
}

export async function fetchAvailableGeminiModels(apiKey) {
  const key = String(apiKey || '').trim();
  if (!key) throw new Error('Hãy nhập Gemini API Key trước khi tải danh sách model.');
  const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
  const data = await resp.json();
  if (!resp.ok) throw new Error(data?.error?.message || 'Không lấy được danh sách model từ Gemini.');
  const models = (data.models || [])
    .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
    .map((m) => ({
      id: m.name.replace(/^models\//, ''),
      label: `${m.displayName || m.name.replace(/^models\//, '')} (${m.name.replace(/^models\//, '')})`,
    }))
    .filter((m) => m.id.includes('gemini'));
  // Sort newer / pro models to top
  models.sort((a, b) => {
    const score = (id) =>
      (id.includes('3.1') ? 30 : id.includes('3') ? 20 : id.includes('2.5') ? 10 : 0) +
      (id.includes('pro') ? 5 : id.includes('flash') ? 2 : 0);
    return score(b.id) - score(a.id);
  });
  return models;
}

async function directBrowserCall({ provider, model, apiKey, systemPrompt, userPrompt, imageBase64, jsonMode }) {
  if (provider === 'gemini') {
    const m = model || 'gemini-2.5-pro';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const parts = [];
    if (userPrompt) parts.push({ text: userPrompt });
    if (imageBase64) {
      parts.push({ inlineData: { mimeType: 'image/jpeg', data: imageBase64.replace(/^data:image\/\w+;base64,/, '') } });
    }
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
        contents: [{ role: 'user', parts }],
        ...(jsonMode ? { generationConfig: { responseMimeType: 'application/json' } } : {}),
      }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data?.error?.message || 'Lỗi gọi Gemini API.');
    return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  }

  const endpoint =
    provider === 'deepseek'
      ? 'https://api.deepseek.com/chat/completions'
      : 'https://api.openai.com/v1/chat/completions';
  const chosenModel = model || (provider === 'deepseek' ? 'deepseek-chat' : 'gpt-4o-mini');
  if (provider === 'deepseek' && imageBase64) {
    throw new Error('DeepSeek chỉ hỗ trợ văn bản. Hãy dùng Gemini hoặc ChatGPT cho tính năng đọc ảnh.');
  }
  const userContent = imageBase64
    ? [
        { type: 'text', text: userPrompt || 'Đọc văn bản trong ảnh.' },
        { type: 'image_url', image_url: { url: imageBase64 } },
      ]
    : userPrompt;
  const messages = [];
  if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
  messages.push({ role: 'user', content: userContent });

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: chosenModel, messages, temperature: 0.2 }),
  });
  const data = await resp.json();
  if (!resp.ok) throw new Error(data?.error?.message || `Lỗi gọi ${provider} API.`);
  return data.choices?.[0]?.message?.content || '';
}

export async function callAI({
  systemPrompt = '',
  userPrompt = '',
  imageBase64 = '',
  jsonMode = false,
  providerOverride = null,
}) {
  const cfg = loadAiSettings();
  const { provider, apiKey, model } = getActiveApiKey(cfg, providerOverride);
  if (!apiKey) {
    throw new Error(`Chưa nhập API Key cho ${provider.toUpperCase()}. Bấm nút "API Key AI" trên thanh tiêu đề để nhập.`);
  }

  try {
    const proxyResp = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, model, apiKey, systemPrompt, userPrompt, imageBase64, jsonMode }),
    });
    if (proxyResp.status !== 404 && proxyResp.status !== 405 && proxyResp.status !== 501) {
      const data = await proxyResp.json();
      if (!proxyResp.ok) throw new Error(data?.error || 'Lỗi từ /api/ai');
      return data.text || '';
    }
  } catch (err) {
    if (err.message && !err.message.includes('Failed to fetch') && !err.message.includes('JSON')) {
      throw err;
    }
  }

  return directBrowserCall({ provider, model, apiKey, systemPrompt, userPrompt, imageBase64, jsonMode });
}
