// 3D PDF Flipbook & Profile Studio (CSS 3D perspective + spine lighting + 48kHz foley + HTML export)

import { callAI } from '../utils/aiClient.js';
import { createDemoPdfBytes, downloadBytes, extractStructuredPages, loadPdfJsDoc, readFileBytes, renderPageToCanvas } from '../utils/pdfCore.js';
import { playPageFlipSound } from '../utils/soundFoley.js';

export function renderFlipbookTool(container) {
  container.innerHTML = `
    <div class="tool-grid-flipbook">
      <aside class="panel control-panel">
        <h3>Sách Lật 3D & Hồ Sơ (Profile)</h3>
        <div class="field">
          <label>1. Chọn file PDF hoặc dùng mẫu</label>
          <input type="file" id="fb-file" accept="application/pdf" class="input-file" />
          <button id="fb-demo" class="btn btn-soft btn-sm" style="margin-top:6px;width:100%">Dùng PDF mẫu có sẵn (3 trang)</button>
        </div>

        <div class="field">
          <label>Tiêu đề Sách / Profile</label>
          <input type="text" id="fb-title" class="input" value="Hồ Sơ Tài Liệu 3D" />
        </div>
        <div class="field">
          <label>Tác giả / Mô tả ngắn</label>
          <input type="text" id="fb-author" class="input" value="Xuất bản cá nhân • SmartPDF" />
          <button id="fb-ai-profile" class="btn btn-soft btn-xs" style="margin-top:5px;width:100%" disabled>AI gợi ý Tiêu đề &amp; Mô tả từ PDF</button>
        </div>

        <div class="row-2">
          <div class="field">
            <label>Chế độ xem</label>
            <select id="fb-spread" class="input">
              <option value="double">2 trang (Sách mở)</option>
              <option value="single">1 trang (Di động)</option>
            </select>
          </div>
          <div class="field">
            <label>Nền sân khấu</label>
            <select id="fb-stage-bg" class="input">
              <option value="light-blue">Xanh nhẹ thanh lịch</option>
              <option value="pure-white">Trắng tối giản</option>
              <option value="slate-studio">Studio Xanh Navy</option>
              <option value="warm-paper">Giấy ấm cổ điển</option>
            </select>
          </div>
        </div>

        <div class="checks">
          <label class="check"><input type="checkbox" id="fb-sound" checked /> Tiếng lật giấy 48kHz</label>
          <label class="check"><input type="checkbox" id="fb-hardcover" checked /> Viền bìa cứng & bóng gáy 3D</label>
          <label class="check"><input type="checkbox" id="fb-profile-card" checked /> Hiện thẻ Profile đầu sách</label>
        </div>

        <div class="field">
          <label>Thu phóng: <span id="fb-zoom-val">100%</span></label>
          <input type="range" id="fb-zoom" min="70" max="150" value="100" />
        </div>

        <div class="btn-col">
          <button id="fb-fullscreen" class="btn btn-soft">Xem Toàn Màn Hình</button>
          <button id="fb-export-html" class="btn btn-primary" disabled>Tải Flipbook HTML Độc Lập</button>
        </div>
        <p id="fb-status" class="status-text">Chưa nạp PDF. Chọn file hoặc bấm "Dùng PDF mẫu có sẵn".</p>
      </aside>

      <section class="panel flipbook-stage stage-light-blue" id="fb-stage">
        <div class="fb-profile-banner" id="fb-profile-banner">
          <div>
            <strong id="fb-banner-title">Hồ Sơ Tài Liệu 3D</strong>
            <span id="fb-banner-author">Xuất bản cá nhân • SmartPDF</span>
          </div>
          <span class="pill" id="fb-page-indicator">Trang 0 / 0</span>
        </div>

        <div class="fb-viewport" id="fb-viewport">
          <div class="fb-book hardcover" id="fb-book">
            <div class="fb-empty-hint">
              <p>Tải lên file PDF để mở sách lật 3D tương tác</p>
            </div>
          </div>
        </div>

        <div class="fb-controls">
          <button id="fb-first" class="btn btn-soft btn-sm" disabled>⏮ Đầu</button>
          <button id="fb-prev" class="btn btn-primary btn-sm" disabled>◀ Trang trước</button>
          <input type="number" id="fb-jump" class="input input-jump" min="1" value="1" disabled />
          <button id="fb-next" class="btn btn-primary btn-sm" disabled>Trang sau ▶</button>
          <button id="fb-last" class="btn btn-soft btn-sm" disabled>Cuối ⏭</button>
        </div>

        <div class="fb-thumbs" id="fb-thumbs"></div>
      </section>
    </div>
  `;

  const state = {
    pageImages: [], // dataURL strings
    currentIdx: 0,  // 0-based left page (double mode) or current page (single mode)
    spread: 'double',
    zoom: 1,
    animating: false,
  };

  const els = {
    file: container.querySelector('#fb-file'),
    demo: container.querySelector('#fb-demo'),
    title: container.querySelector('#fb-title'),
    author: container.querySelector('#fb-author'),
    spread: container.querySelector('#fb-spread'),
    stageBg: container.querySelector('#fb-stage-bg'),
    sound: container.querySelector('#fb-sound'),
    hardcover: container.querySelector('#fb-hardcover'),
    profileCard: container.querySelector('#fb-profile-card'),
    zoom: container.querySelector('#fb-zoom'),
    zoomVal: container.querySelector('#fb-zoom-val'),
    fullscreen: container.querySelector('#fb-fullscreen'),
    exportHtml: container.querySelector('#fb-export-html'),
    status: container.querySelector('#fb-status'),
    stage: container.querySelector('#fb-stage'),
    banner: container.querySelector('#fb-profile-banner'),
    bannerTitle: container.querySelector('#fb-banner-title'),
    bannerAuthor: container.querySelector('#fb-banner-author'),
    indicator: container.querySelector('#fb-page-indicator'),
    book: container.querySelector('#fb-book'),
    first: container.querySelector('#fb-first'),
    prev: container.querySelector('#fb-prev'),
    next: container.querySelector('#fb-next'),
    last: container.querySelector('#fb-last'),
    jump: container.querySelector('#fb-jump'),
    thumbs: container.querySelector('#fb-thumbs'),
  };

  let loadedPdfDoc = null;
  const aiProfileBtn = container.querySelector('#fb-ai-profile');

  async function loadPdfBytes(bytes, label) {
    try {
      els.status.textContent = 'Đang kết xuất các trang 3D độ nét cao...';
      const pdfDoc = await loadPdfJsDoc(bytes);
      loadedPdfDoc = pdfDoc;
      state.pageImages = [];
      for (let p = 1; p <= pdfDoc.numPages; p++) {
        els.status.textContent = `Đang render trang ${p}/${pdfDoc.numPages}...`;
        const { canvas } = await renderPageToCanvas(pdfDoc, p, 1.75);
        state.pageImages.push(canvas.toDataURL('image/jpeg', 0.92));
      }
      state.currentIdx = 0;
      els.status.textContent = `Đã nạp "${label}" (${pdfDoc.numPages} trang). Dùng chuột hoặc phím ← / → để lật trang.`;
      [els.first, els.prev, els.next, els.last, els.jump, els.exportHtml, aiProfileBtn].forEach((b) => (b.disabled = false));
      els.jump.max = String(state.pageImages.length);
      renderThumbs();
      renderSpread('none');
    } catch (err) {
      els.status.textContent = `Lỗi nạp PDF: ${err.message}`;
    }
  }

  aiProfileBtn.addEventListener('click', async () => {
    if (!loadedPdfDoc) return;
    aiProfileBtn.disabled = true;
    els.status.textContent = 'AI đang đọc trang đầu để gợi ý tiêu đề & mô tả Profile 3D...';
    try {
      const pages = await extractStructuredPages(loadedPdfDoc);
      const snippet = pages.slice(0, 2).map((p) => p.lines.join(' ')).join('\n').slice(0, 4000);
      const raw = await callAI({
        jsonMode: true,
        systemPrompt: 'Hãy đặt 1 tiêu đề ngắn (dưới 8 từ) và 1 câu mô tả ngắn (dưới 15 từ) cho hồ sơ sách lật 3D từ nội dung sau. Trả về JSON {"title":"...","author":"..."}.',
        userPrompt: snippet || 'Hồ sơ tài liệu PDF',
      });
      const data = JSON.parse(raw.replace(/```json|```/g, '').trim());
      if (data.title) { els.title.value = data.title; els.bannerTitle.textContent = data.title; }
      if (data.author) { els.author.value = data.author; els.bannerAuthor.textContent = data.author; }
      els.status.textContent = 'AI đã cập nhật Tiêu đề & Mô tả Profile!';
    } catch (err) {
      els.status.textContent = `Lỗi AI: ${err.message}`;
    } finally {
      aiProfileBtn.disabled = false;
    }
  });

  function stepSize() {
    return state.spread === 'double' ? 2 : 1;
  }

  function renderThumbs() {
    els.thumbs.innerHTML = '';
    state.pageImages.forEach((src, i) => {
      const btn = document.createElement('button');
      btn.className = 'fb-thumb-item';
      btn.innerHTML = `<img src="${src}" alt="Trang ${i + 1}" /><span>${i + 1}</span>`;
      btn.addEventListener('click', () => {
        const target = state.spread === 'double' ? i - (i % 2) : i;
        goToIndex(target, target > state.currentIdx ? 'next' : 'prev');
      });
      els.thumbs.appendChild(btn);
    });
  }

  function renderSpread(direction = 'none') {
    const total = state.pageImages.length;
    if (!total) return;
    els.book.className = `fb-book ${els.hardcover.checked ? 'hardcover' : ''} ${state.spread === 'single' ? 'single-mode' : 'double-mode'}`;
    els.book.style.transform = `scale(${state.zoom})`;

    if (direction !== 'none' && els.sound.checked) {
      playPageFlipSound();
    }

    if (state.spread === 'single') {
      const idx = Math.max(0, Math.min(total - 1, state.currentIdx));
      state.currentIdx = idx;
      els.indicator.textContent = `Trang ${idx + 1} / ${total}`;
      els.jump.value = String(idx + 1);
      els.book.innerHTML = `
        <div class="fb-page fb-page-single ${direction !== 'none' ? 'flip-anim-' + direction : ''}">
          <img src="${state.pageImages[idx]}" alt="Trang ${idx + 1}" />
          <div class="fb-page-num">${idx + 1}</div>
        </div>
      `;
    } else {
      const leftIdx = Math.max(0, Math.min(total - 1, state.currentIdx - (state.currentIdx % 2)));
      state.currentIdx = leftIdx;
      const rightIdx = leftIdx + 1 < total ? leftIdx + 1 : null;
      els.indicator.textContent = rightIdx !== null ? `Trang ${leftIdx + 1}–${rightIdx + 1} / ${total}` : `Trang ${leftIdx + 1} / ${total}`;
      els.jump.value = String(leftIdx + 1);

      const leftHtml = `<img src="${state.pageImages[leftIdx]}" alt="Trang ${leftIdx + 1}" /><div class="fb-page-num">${leftIdx + 1}</div>`;
      const rightHtml =
        rightIdx !== null
          ? `<img src="${state.pageImages[rightIdx]}" alt="Trang ${rightIdx + 1}" /><div class="fb-page-num">${rightIdx + 1}</div>`
          : `<div class="fb-end-cover"><strong>Hết tài liệu</strong><span>${els.title.value}</span></div>`;

      els.book.innerHTML = `
        <div class="fb-page fb-page-left ${direction === 'prev' ? 'flip-anim-prev' : ''}" title="Click để lật lại">
          ${leftHtml}
          <div class="fb-spine-shadow-left"></div>
        </div>
        <div class="fb-spine-crease"></div>
        <div class="fb-page fb-page-right ${direction === 'next' ? 'flip-anim-next' : ''}" title="Click để lật tiếp">
          ${rightHtml}
          <div class="fb-spine-shadow-right"></div>
        </div>
      `;
      els.book.querySelector('.fb-page-left')?.addEventListener('click', () => goPrev());
      els.book.querySelector('.fb-page-right')?.addEventListener('click', () => goNext());
    }

    Array.from(els.thumbs.children).forEach((el, idx) => {
      const active = state.spread === 'single' ? idx === state.currentIdx : idx === state.currentIdx || idx === state.currentIdx + 1;
      el.classList.toggle('active', active);
    });
  }

  function goToIndex(idx, dir) {
    const total = state.pageImages.length;
    if (!total) return;
    const clamped = Math.max(0, Math.min(total - 1, idx));
    if (clamped === state.currentIdx && dir !== 'none') return;
    state.currentIdx = clamped;
    renderSpread(dir);
  }

  function goNext() {
    if (state.currentIdx + stepSize() < state.pageImages.length) {
      goToIndex(state.currentIdx + stepSize(), 'next');
    }
  }

  function goPrev() {
    if (state.currentIdx - stepSize() >= 0) {
      goToIndex(state.currentIdx - stepSize(), 'prev');
    }
  }

  els.file.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    await loadPdfBytes(await readFileBytes(f), f.name);
  });

  els.demo.addEventListener('click', async () => {
    const bytes = await createDemoPdfBytes(els.title.value || 'Hồ Sơ Tài Liệu 3D');
    await loadPdfBytes(bytes, 'Tai_lieu_mau_3D.pdf');
  });

  els.title.addEventListener('input', () => (els.bannerTitle.textContent = els.title.value));
  els.author.addEventListener('input', () => (els.bannerAuthor.textContent = els.author.value));
  els.profileCard.addEventListener('change', () => {
    els.banner.style.display = els.profileCard.checked ? 'flex' : 'none';
  });
  els.spread.addEventListener('change', () => {
    state.spread = els.spread.value;
    renderSpread('none');
  });
  els.stageBg.addEventListener('change', () => {
    els.stage.className = `panel flipbook-stage stage-${els.stageBg.value}`;
  });
  els.hardcover.addEventListener('change', () => renderSpread('none'));
  els.zoom.addEventListener('input', () => {
    state.zoom = Number(els.zoom.value) / 100;
    els.zoomVal.textContent = `${els.zoom.value}%`;
    els.book.style.transform = `scale(${state.zoom})`;
  });

  els.first.addEventListener('click', () => goToIndex(0, 'prev'));
  els.prev.addEventListener('click', goPrev);
  els.next.addEventListener('click', goNext);
  els.last.addEventListener('click', () => {
    const total = state.pageImages.length;
    const target = state.spread === 'double' ? total - 1 - ((total - 1) % 2) : total - 1;
    goToIndex(target, 'next');
  });
  els.jump.addEventListener('change', () => {
    const p = Math.max(1, Math.min(state.pageImages.length, parseInt(els.jump.value || '1', 10)));
    const target = state.spread === 'double' ? (p - 1) - ((p - 1) % 2) : p - 1;
    goToIndex(target, target >= state.currentIdx ? 'next' : 'prev');
  });

  els.fullscreen.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      els.stage.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  });

  els.exportHtml.addEventListener('click', () => {
    if (!state.pageImages.length) return;
    const standalone = buildStandaloneFlipbookHtml({
      title: els.title.value,
      author: els.author.value,
      pages: state.pageImages,
    });
    downloadBytes(new Blob([standalone], { type: 'text/html;charset=utf-8' }), 'Flipbook_3D.html', 'text/html');
  });

  const onKey = (ev) => {
    if (!container.isConnected) {
      window.removeEventListener('keydown', onKey);
      return;
    }
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if (ev.key === 'ArrowRight') goNext();
    if (ev.key === 'ArrowLeft') goPrev();
  };
  window.addEventListener('keydown', onKey);
}

function buildStandaloneFlipbookHtml({ title, author, pages }) {
  const safeTitle = String(title || '').replace(/</g, '&lt;');
  const safeAuthor = String(author || '').replace(/</g, '&lt;');
  return `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${safeTitle}</title>
<style>
  body{margin:0;font-family:system-ui,sans-serif;background:#eef5ff;color:#0f172a;display:flex;flex-direction:column;align-items:center;min-height:100vh;padding:20px;box-sizing:border-box}
  header{text-align:center;margin-bottom:16px} h1{margin:0;font-size:22px;color:#1e3a8a} p{margin:4px 0 0;color:#475569;font-size:14px}
  .book{display:flex;gap:2px;perspective:2000px;background:#1e3a8a;padding:10px;border-radius:10px;box-shadow:0 20px 45px rgba(15,23,42,.2)}
  .page{background:#fff;width:min(42vw,420px);aspect-ratio:210/297;display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative}
  .page img{width:100%;height:100%;object-fit:contain}
  .bar{margin-top:16px;display:flex;gap:10px;align-items:center}
  button{background:#2563eb;color:#fff;border:none;padding:9px 16px;border-radius:8px;font-weight:600;cursor:pointer}
  button:disabled{opacity:.45;cursor:default}
</style></head><body>
<header><h1>${safeTitle}</h1><p>${safeAuthor}</p></header>
<div class="book"><div class="page"><img id="l"></div><div class="page"><img id="r"></div></div>
<div class="bar"><button id="prev">◀ Trước</button><span id="ind"></span><button id="next">Sau ▶</button></div>
<script>
const pages=${JSON.stringify(pages)};let i=0;
const l=document.getElementById('l'),r=document.getElementById('r'),ind=document.getElementById('ind');
function draw(){l.src=pages[i]||'';r.src=pages[i+1]||'';r.style.visibility=pages[i+1]?'visible':'hidden';ind.textContent='Trang '+(i+1)+(pages[i+1]?'-'+(i+2):'')+' / '+pages.length;document.getElementById('prev').disabled=i===0;document.getElementById('next').disabled=i+2>=pages.length;}
document.getElementById('prev').onclick=()=>{if(i>=2){i-=2;draw()}};
document.getElementById('next').onclick=()=>{if(i+2<pages.length){i+=2;draw()}};
draw();
</script></body></html>`;
}
