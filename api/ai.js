// Vercel Serverless Function: AI Proxy for ChatGPT (OpenAI), Google Gemini, DeepSeek (Text + Vision)

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const {
      provider = 'gemini',
      model,
      apiKey,
      systemPrompt = '',
      userPrompt = '',
      imageBase64 = '',
      jsonMode = false,
    } = req.body || {};

    const key = String(apiKey || '').trim();
    if (!key) {
      return res.status(400).json({ error: 'Thiếu API Key.' });
    }

    if (provider === 'gemini') {
      const m = model || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(key)}`;
      const parts = [];
      if (userPrompt) parts.push({ text: userPrompt });
      if (imageBase64) {
        const b64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
        parts.push({ inlineData: { mimeType: 'image/jpeg', data: b64 } });
      }
      const body = {
        ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
        contents: [{ role: 'user', parts }],
        ...(jsonMode ? { generationConfig: { responseMimeType: 'application/json' } } : {}),
      };
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await resp.json();
      if (!resp.ok) return res.status(resp.status).json({ error: data?.error?.message || JSON.stringify(data) });
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      return res.status(200).json({ text });
    }

    if (provider === 'openai' || provider === 'deepseek') {
      const isDeepSeek = provider === 'deepseek';
      if (isDeepSeek && imageBase64) {
        return res.status(400).json({ error: 'DeepSeek chưa hỗ trợ đọc ảnh trực tiếp; hãy chọn Gemini hoặc ChatGPT cho AI Vision OCR.' });
      }
      const endpoint = isDeepSeek
        ? 'https://api.deepseek.com/chat/completions'
        : 'https://api.openai.com/v1/chat/completions';
      const chosenModel = model || (isDeepSeek ? 'deepseek-chat' : 'gpt-4o-mini');

      const userContent = imageBase64
        ? [
            { type: 'text', text: userPrompt || 'Đọc toàn bộ văn bản trong ảnh.' },
            {
              type: 'image_url',
              image_url: {
                url: imageBase64.startsWith('data:') ? imageBase64 : `data:image/jpeg;base64,${imageBase64}`,
              },
            },
          ]
        : userPrompt;

      const messages = [];
      if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
      messages.push({ role: 'user', content: userContent });

      const body = {
        model: chosenModel,
        messages,
        temperature: 0.2,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      };

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify(body),
      });
      const data = await resp.json();
      if (!resp.ok) return res.status(resp.status).json({ error: data?.error?.message || JSON.stringify(data) });
      const text = data.choices?.[0]?.message?.content || '';
      return res.status(200).json({ text });
    }

    return res.status(400).json({ error: `Nhà cung cấp AI không hợp lệ: ${provider}` });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Lỗi máy chủ AI.' });
  }
}
