// Global AI PDF Assistant (Summarize, Translate, Q&A) powered by user's ChatGPT / Gemini / DeepSeek API Key

import { callAI, loadAiSettings } from '../utils/aiClient.js';
import { createDemoPdfBytes, extractStructuredPages, loadPdfJsDoc, readFileBytes } from '../utils/pdfCore.js';

export function renderAiAssistantTool(container) {
  const cfg = loadAiSettings();
  container.innerHTML = `
    <div class="panel tool-box" style="max-width:960px;margin:0 auto">
      <h3>Trợ lý AI Đọc Hiểu PDF (ChatGPT • Gemini • DeepSeek)</h3>
      <div class="toolbar-row">
        <input type="file" id="aia-file" accept="application/pdf" class="input-file" style="max-width:300px" />
        <button id="aia-demo" class="btn btn-soft">Dùng PDF mẫu</button>
        <select id="aia-provider" class="input" style="max-width:210px">
          <option value="gemini" ${cfg.activeProvider === 'gemini' ? 'selected' : ''}>Google Gemini</option>
          <option value="openai" ${cfg.activeProvider === 'openai' ? 'selected' : ''}>ChatGPT (OpenAI)</option>
          <option value="deepseek" ${cfg.activeProvider === 'deepseek' ? 'selected' : ''}>DeepSeek</option>
        </select>
      </div>

      <div class="toolbar-row" style="margin-top:10px">
        <button class="btn btn-soft btn-sm" data-task="summary" disabled>Tóm tắt nội dung PDF</button>
        <button class="btn btn-soft btn-sm" data-task="translate-vi" disabled>Dịch sang Tiếng Việt</button>
        <button class="btn btn-soft btn-sm" data-task="translate-en" disabled>Dịch sang Tiếng Anh</button>
        <button class="btn btn-soft btn-sm" data-task="bullets" disabled>Trích xuất ý chính &amp; số liệu</button>
      </div>

      <div class="toolbar-row" style="margin-top:10px">
        <input type="text" id="aia-prompt" class="input" placeholder="Hoặc nhập yêu cầu riêng về tài liệu PDF này..." />
        <button id="aia-ask" class="btn btn-primary" disabled>Gửi AI</button>
      </div>

      <p id="aia-status" class="status-text">Nạp file PDF để bắt đầu phân tích bằng AI.</p>
      <div class="row-2" style="margin-top:10px">
        <div class="field">
          <label>Văn bản trích xuất từ PDF</label>
          <textarea id="aia-src" class="input" rows="13" readonly></textarea>
        </div>
        <div class="field">
          <label>Kết quả từ AI</label>
          <textarea id="aia-out" class="input" rows="13" placeholder="Câu trả lời của AI sẽ hiển thị tại đây..."></textarea>
        </div>
      </div>
    </div>
  `;

  let pdfText = '';
  const srcEl = container.querySelector('#aia-src');
  const outEl = container.querySelector('#aia-out');
  const statusEl = container.querySelector('#aia-status');
  const provEl = container.querySelector('#aia-provider');
  const askBtn = container.querySelector('#aia-ask');
  const taskBtns = Array.from(container.querySelectorAll('[data-task]'));

  async function load(bytes, name) {
    statusEl.textContent = 'Đang trích xuất văn bản từ PDF...';
    const jsDoc = await loadPdfJsDoc(bytes);
    const pages = await extractStructuredPages(jsDoc);
    pdfText = pages.map((p) => `[Trang ${p.pageNum}]\n${p.lines.join('\n')}`).join('\n\n');
    srcEl.value = pdfText;
    askBtn.disabled = false;
    taskBtns.forEach((b) => (b.disabled = false));
    statusEl.textContent = `Đã nạp "${name}" (${pages.length} trang, ${pdfText.length} ký tự).`;
  }

  container.querySelector('#aia-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (f) await load(await readFileBytes(f), f.name);
  });
  container.querySelector('#aia-demo').addEventListener('click', async () => {
    await load(await createDemoPdfBytes('Tài liệu mẫu phân tích AI'), 'Mau_AI.pdf');
  });

  async function runPrompt(instruction) {
    if (!pdfText.trim()) return;
    statusEl.textContent = `Đang gửi yêu cầu tới ${provEl.value.toUpperCase()}...`;
    askBtn.disabled = true;
    try {
      const reply = await callAI({
        providerOverride: provEl.value,
        systemPrompt: 'Bạn là trợ lý phân tích tài liệu PDF thông minh. Trả lời rõ ràng, chính xác theo đúng nội dung PDF được cung cấp.',
        userPrompt: `${instruction}\n\n--- NỘI DUNG PDF ---\n${pdfText.slice(0, 28000)}`,
      });
      outEl.value = reply;
      statusEl.textContent = 'AI đã xử lý xong!';
    } catch (err) {
      statusEl.textContent = `Lỗi AI: ${err.message}`;
    } finally {
      askBtn.disabled = false;
    }
  }

  const taskPrompts = {
    summary: 'Hãy tóm tắt ngắn gọn, mạch lạc các nội dung chính của tài liệu PDF này bằng Tiếng Việt.',
    'translate-vi': 'Hãy dịch toàn bộ nội dung tài liệu PDF này sang Tiếng Việt tự nhiên, giữ nguyên cấu trúc.',
    'translate-en': 'Translate the full content of this PDF document into clear, natural English.',
    bullets: 'Hãy trích xuất các ý chính, mốc thời gian, thông số và số liệu quan trọng dưới dạng gạch đầu dòng.',
  };

  taskBtns.forEach((b) => {
    b.addEventListener('click', () => runPrompt(taskPrompts[b.dataset.task]));
  });
  askBtn.addEventListener('click', () => {
    const q = container.querySelector('#aia-prompt').value.trim();
    if (q) runPrompt(q);
  });
}
