// Shared PDF core utilities built on pdf-lib + pdfjs-dist (100% client-side)

import * as pdfjsLib from '../../vendor/pdf.min.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('../../vendor/pdf.worker.min.mjs', import.meta.url).href;

export { pdfjsLib };

export function getPDFLib() {
  if (!window.PDFLib) throw new Error('Thư viện pdf-lib chưa sẵn sàng.');
  return window.PDFLib;
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`;
}

export async function readFileBytes(file) {
  const buf = await file.arrayBuffer();
  return new Uint8Array(buf);
}

export function downloadBytes(bytes, filename, mime = 'application/pdf') {
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1500);
}

export async function loadPdfJsDoc(bytes, password = '') {
  const task = pdfjsLib.getDocument({
    data: bytes.slice(0),
    password: password || undefined,
  });
  return task.promise;
}

export async function renderPageToCanvas(pdfDoc, pageNum, scale = 1.5, canvas = null) {
  const page = await pdfDoc.getPage(pageNum);
  const viewport = page.getViewport({ scale });
  const target = canvas || document.createElement('canvas');
  target.width = Math.max(1, Math.floor(viewport.width));
  target.height = Math.max(1, Math.floor(viewport.height));
  const ctx = target.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, target.width, target.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  return { canvas: target, width: viewport.width, height: viewport.height };
}

export async function renderTextToPngBytes(text, {
  fontSize = 36,
  color = '#dc2626',
  fontFamily = 'Arial, sans-serif',
  bold = true,
  italic = false,
  padding = 16,
  borderStyle = 'none', // 'none' | 'rect' | 'circle'
} = {}) {
  const tmp = document.createElement('canvas');
  const tctx = tmp.getContext('2d');
  const fontSpec = `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${fontSize}px ${fontFamily}`;
  tctx.font = fontSpec;
  const lines = String(text || ' ').split('\n');
  const maxW = Math.max(...lines.map((l) => tctx.measureText(l).width), 40);
  const lineH = fontSize * 1.25;
  const w = Math.ceil(maxW + padding * 2);
  const h = Math.ceil(lines.length * lineH + padding * 2);
  const size = borderStyle === 'circle' ? Math.max(w, h) + 24 : w;

  tmp.width = borderStyle === 'circle' ? size : w;
  tmp.height = borderStyle === 'circle' ? size : h;
  const ctx = tmp.getContext('2d');
  ctx.clearRect(0, 0, tmp.width, tmp.height);

  if (borderStyle === 'rect') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, tmp.width - 8, tmp.height - 8);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(10, 10, tmp.width - 20, tmp.height - 20);
  } else if (borderStyle === 'circle') {
    const cx = tmp.width / 2;
    const cy = tmp.height / 2;
    const r = tmp.width / 2 - 6;
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 7, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.font = fontSpec;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const startY = tmp.height / 2 - ((lines.length - 1) * lineH) / 2;
  lines.forEach((line, idx) => {
    ctx.fillText(line, tmp.width / 2, startY + idx * lineH);
  });

  const dataUrl = tmp.toDataURL('image/png');
  const bin = atob(dataUrl.split(',')[1]);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return { bytes: out, width: tmp.width, height: tmp.height };
}

/**
 * Parse page range strings like "1-3, 5, 7-9" into sorted 1-based page numbers.
 */
export function parsePageRanges(spec, maxPage) {
  const clean = String(spec || '').trim();
  if (!clean) return [];
  const selected = new Set();
  for (const part of clean.split(',')) {
    const tok = part.trim();
    if (!tok) continue;
    if (tok.includes('-')) {
      const [aStr, bStr] = tok.split('-');
      const a = Math.max(1, parseInt(aStr, 10));
      const b = Math.min(maxPage, parseInt(bStr, 10));
      if (!Number.isNaN(a) && !Number.isNaN(b) && a <= b) {
        for (let i = a; i <= b; i++) selected.add(i);
      }
    } else {
      const p = parseInt(tok, 10);
      if (!Number.isNaN(p) && p >= 1 && p <= maxPage) selected.add(p);
    }
  }
  return Array.from(selected).sort((a, b) => a - b);
}

/**
 * Extract structured text lines and table rows from a PDF using coordinate clustering.
 */
export async function extractStructuredPages(pdfDoc) {
  const result = [];
  for (let p = 1; p <= pdfDoc.numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const tc = await page.getTextContent();
    const items = tc.items
      .filter((it) => it.str && it.str.trim() !== '')
      .map((it) => ({
        str: it.str,
        x: it.transform[4],
        y: it.transform[5],
        w: it.width || 0,
      }));

    // Group into rows by Y tolerance (4.5 pt)
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows = [];
    for (const it of items) {
      let placed = false;
      for (const row of rows) {
        if (Math.abs(row.y - it.y) <= 4.5) {
          row.cells.push(it);
          placed = true;
          break;
        }
      }
      if (!placed) rows.push({ y: it.y, cells: [it] });
    }

    const lines = [];
    const tableRows = [];
    for (const row of rows) {
      row.cells.sort((a, b) => a.x - b.x);
      lines.push(row.cells.map((c) => c.str.trim()).join(' '));
      // Cluster cells separated by large horizontal gaps into columns
      const cols = [];
      let cur = '';
      let prevEnd = null;
      for (const cell of row.cells) {
        if (prevEnd !== null && cell.x - prevEnd > 14) {
          cols.push(cur.trim());
          cur = cell.str;
        } else {
          cur = cur ? `${cur} ${cell.str}` : cell.str;
        }
        prevEnd = cell.x + cell.w;
      }
      if (cur.trim()) cols.push(cur.trim());
      if (cols.length) tableRows.push(cols);
    }
    result.push({ pageNum: p, lines, tableRows });
  }
  return result;
}

/**
 * Create a clean built-in sample PDF (3 pages with Vietnamese text + tables + shapes) for instant testing!
 */
export async function createDemoPdfBytes(title = 'Tài liệu mẫu SmartPDF') {
  const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' });
  const pagesInfo = [
    { heading: title, sub: 'Trang 1 — Giới thiệu & Hồ sơ 3D Flipbook', body: 'Tai lieu mau dung de thu nghiem Sach Lat 3D, Ghep, Tach, Nen, Xoay, Cat, Ky ten, Ma hoa va Chuyen doi PDF.', bg: '#eff6ff', accent: '#1d4ed8' },
    { heading: 'Bang so lieu mau (PDF sang Excel)', sub: 'Trang 2 — Du lieu bang bieu', body: 'STT   Hang muc          So luong   Don gia\n01    Sach 3D Profile   12         150000\n02    Tai lieu PDF      25         80000\n03    Ho so du an       08         220000', bg: '#f0fdf4', accent: '#0f766e' },
    { heading: 'Trang ky xac nhan & Bao mat', sub: 'Trang 3 — Ky ten, Dong dau, Redact', body: 'Khu vuc ky ten va dong dau moc.\nThong tin noi bo: Ma ho so #2026-SPDF-999.', bg: '#fefce8', accent: '#b45309' },
  ];

  // Render each page on an offscreen canvas so Vietnamese & styling look crisp
  for (let i = 0; i < pagesInfo.length; i++) {
    if (i > 0) doc.addPage();
    const info = pagesInfo[i];
    const canvas = document.createElement('canvas');
    canvas.width = 1190;
    canvas.height = 1684;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = info.bg;
    ctx.fillRect(60, 60, canvas.width - 120, 220);
    ctx.strokeStyle = info.accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(60, 60, canvas.width - 120, 220);

    ctx.fillStyle = info.accent;
    ctx.font = 'bold 44px Arial, sans-serif';
    ctx.fillText(info.heading, 100, 145);
    ctx.fillStyle = '#334155';
    ctx.font = '28px Arial, sans-serif';
    ctx.fillText(info.sub, 100, 210);

    ctx.fillStyle = '#0f172a';
    ctx.font = '26px Arial, sans-serif';
    info.body.split('\n').forEach((ln, idx) => {
      ctx.fillText(ln, 80, 380 + idx * 54);
    });

    ctx.fillStyle = '#94a3b8';
    ctx.font = '22px Arial, sans-serif';
    ctx.fillText(`Trang ${i + 1} / 3`, 540, 1600);

    const img = canvas.toDataURL('image/jpeg', 0.92);
    doc.addImage(img, 'JPEG', 0, 0, 595.28, 841.89);

    // Also add invisible selectable text layer for PDF->Word/Excel/Searchable testing
    const toAscii = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text(toAscii(info.heading), 40, 40);
    info.body.split('\n').forEach((ln, idx) => {
      doc.text(toAscii(ln), 40, 120 + idx * 18);
    });
  }

  return new Uint8Array(doc.output('arraybuffer'));
}
