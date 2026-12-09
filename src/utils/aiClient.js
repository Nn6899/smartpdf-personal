// Browser-side AI client for ChatGPT (OpenAI), Google Gemini, and DeepSeek
// Keys are stored strictly in browser localStorage.

const STORAGE_KEY = 'spdf_ai_config_v1';

export const AI_PROVIDERS = [
  { id: 'gemini', name: 'Google Gemini (gemini-2.5-flash)', supportsVision: true },
  { id: 'openai', name: 'ChatGPT / OpenAI (gpt-4o-mini)', supportsVision: true },
  { id: 'deepseek', name: 'DeepSeek (deepseek-chat)', supportsVision: false },
];

export function loadAiSettings() {
  const defaults = {
    activeProvider: 'gemini',
    geminiKey: '',
    openaiKey: '',
    deepseekKey: '',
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
  if (prov === 'gemini') return { provider: 'gemini', apiKey: (cfg.geminiKey || '').trim() };
  if (prov === 'openai') return { provider: 'openai', apiKey: (cfg.openaiKey || '').trim() };
  return { provider: 'deepseek', apiKey: (cfg.deepseekKey || '').trim() };
}

export function hasAnyAiKey() {
  const cfg = loadAiSettings();
  return Boolean((cfg.geminiKey || '').trim() || (cfg.openaiKey || '').trim() || (cfg.deepseekKey || '').trim());
}

async function directBrowserCall({ provider, apiKey, systemPrompt, userPrompt, imageBase64, jsonMode }) {
  if (provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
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
  const model = provider === 'deepseek' ? 'deepseek-chat' : 'gpt-4o-mini';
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
    body: JSON.stringify({ model, messages, temperature: 0.2 }),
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
  const { provider, apiKey } = getActiveApiKey(cfg, providerOverride);
  if (!apiKey) {
    throw new Error(`Chưa nhập API Key cho ${provider.toUpperCase()}. Bấm nút "API Key AI" trên thanh tiêu đề để nhập.`);
  }

  // Prefer Vercel serverless proxy /api/ai when deployed; fallback to direct fetch on local static server
  try {
    const proxyResp = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, apiKey, systemPrompt, userPrompt, imageBase64, jsonMode }),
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

  return directBrowserCall({ provider, apiKey, systemPrompt, userPrompt, imageBase64, jsonMode });
}
