/* Reads Excel (.xlsx) and CSV files in the browser, with no library and no upload: the file never leaves the
   device unless the person sends it to the AI coach. Exposes window.FMSheets.read(file) -> { name, sheets: [{ name, rows }] }. */
(function () {
  const MAX_ROWS = 500, MAX_COLS = 40;

  // Minimal ZIP reader (central directory + deflate-raw via DecompressionStream).
  async function unzip(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf), files = {};
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('This file is not a valid Excel (.xlsx) file.');
    let p = dv.getUint32(eocd + 16, true); const n = dv.getUint16(eocd + 10, true), dec = new TextDecoder();
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
      files[name] = { method, csize, off };
      p += 46 + nl + el + cl;
    }
    const get = async name => {
      const f = files[name]; if (!f) return null;
      const lh = f.off, start = lh + 30 + dv.getUint16(lh + 26, true) + dv.getUint16(lh + 28, true), raw = u8.subarray(start, start + f.csize);
      if (f.method === 0) return dec.decode(raw);
      if (f.method !== 8) throw new Error('Unsupported compression in this file.');
      if (!window.DecompressionStream) throw new Error('This browser cannot open Excel files. Save the sheet as CSV and attach that instead.');
      const s = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return await new Response(s).text();
    };
    return { get, names: Object.keys(files) };
  }

  const xml = t => new DOMParser().parseFromString(t, 'application/xml');
  const colIdx = ref => { let c = 0; for (const ch of ref.replace(/\d+/g, '')) c = c * 26 + ch.charCodeAt(0) - 64; return c - 1; };
  const tags = (el, name) => Array.from(el.getElementsByTagNameNS('*', name));

  async function readXlsx(buf) {
    const z = await unzip(buf);
    const wb = xml(await z.get('xl/workbook.xml') || '');
    const rels = xml(await z.get('xl/_rels/workbook.xml.rels') || '<r/>');
    const relMap = {}; tags(rels, 'Relationship').forEach(r => { relMap[r.getAttribute('Id')] = r.getAttribute('Target'); });
    const ssTxt = await z.get('xl/sharedStrings.xml');
    const ss = ssTxt ? tags(xml(ssTxt), 'si').map(si => tags(si, 't').map(t => t.textContent).join('')) : [];
    // Date formats: built-in ids 14–22 and 45–47, or custom formats with d/m/y.
    const stTxt = await z.get('xl/styles.xml'); let dateStyle = [];
    if (stTxt) {
      const st = xml(stTxt), custom = {};
      tags(st, 'numFmt').forEach(f => { custom[f.getAttribute('numFmtId')] = /[dmy]/i.test((f.getAttribute('formatCode') || '').replace(/"[^"]*"|\[[^\]]*\]/g, '')); });
      const xfs = tags(st, 'cellXfs')[0]; if (xfs) dateStyle = tags(xfs, 'xf').map(x => { const id = +x.getAttribute('numFmtId'); return (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || !!custom[id]; });
    }
    const toDate = v => { const d = new Date(Math.round((v - 25569) * 864e5)); return isNaN(d) ? v : d.toISOString().slice(0, v % 1 ? 16 : 10).replace('T', ' '); };
    const sheets = [];
    for (const s of tags(wb, 'sheet')) {
      const rid = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id');
      let target = relMap[rid] || ''; target = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
      const t = await z.get(target); if (!t) continue;
      const rows = [];
      for (const r of tags(xml(t), 'row')) {
        if (rows.length >= MAX_ROWS) break;
        const row = [];
        for (const c of tags(r, 'c')) {
          const i = c.getAttribute('r') ? colIdx(c.getAttribute('r')) : row.length; if (i >= MAX_COLS) continue;
          const type = c.getAttribute('t'), v = tags(c, 'v')[0]?.textContent;
          let val = '';
          if (type === 's') val = ss[+v] ?? '';
          else if (type === 'inlineStr') val = tags(c, 't').map(x => x.textContent).join('');
          else if (type === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
          else if (v != null) { const num = +v; val = !isNaN(num) && dateStyle[+c.getAttribute('s')] ? toDate(num) : (isNaN(num) ? v : String(Math.round(num * 1e6) / 1e6)); }
          row[i] = val;
        }
        if (row.some(x => x !== undefined && x !== '')) rows.push(Array.from(row, x => x ?? ''));
      }
      sheets.push({ name: s.getAttribute('name') || 'Sheet', rows });
    }
    if (!sheets.length) throw new Error('No sheets found in this file.');
    return sheets;
  }

  function readCsv(text) {
    const sep = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : text.includes('\t') && !text.includes(',') ? '\t' : ',';
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length && rows.length < MAX_ROWS; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => x.trim())) rows.push(row.slice(0, MAX_COLS)); row = []; }
      else cur += ch;
    }
    if (cur || row.length) { row.push(cur); if (row.some(x => x.trim())) rows.push(row.slice(0, MAX_COLS)); }
    return [{ name: 'Sheet1', rows }];
  }

  async function read(file) {
    if (file.size > 10 * 1024 * 1024) throw new Error('That file is over 10 MB. Attach a smaller sheet.');
    const n = file.name.toLowerCase();
    if (/\.(csv|tsv|txt)$/.test(n)) return { name: file.name, sheets: readCsv((await file.text()).replace(/^﻿/, '')) };
    if (/\.(xlsx|xlsm)$/.test(n)) return { name: file.name, sheets: await readXlsx(await file.arrayBuffer()) };
    if (/\.xls$/.test(n)) throw new Error('Old .xls files are not supported. In Excel, use Save As > Excel Workbook (.xlsx) or CSV.');
    throw new Error('Attach an Excel (.xlsx) or CSV file.');
  }

  // Plain-text table for the AI coach, capped so it fits in a chat message.
  function toText(book, limit = 12000) {
    let out = '';
    for (const s of book.sheets) {
      out += `Sheet "${s.name}" (${s.rows.length} rows):\n`;
      for (const r of s.rows) { const line = r.map(x => String(x).replace(/[\t\n]+/g, ' ')).join('\t') + '\n'; if (out.length + line.length > limit) { out += '…(more rows not shown)\n'; return out; } out += line; }
    }
    return out;
  }

  // Quick on-device summary: columns, row count, and min/avg/max for numeric columns.
  function summary(book) {
    return book.sheets.map(s => {
      const [head, ...body] = s.rows; if (!head) return { sheet: s.name, rows: 0, cols: [], stats: [] };
      const stats = head.map((h, i) => {
        const nums = body.map(r => String(r[i] ?? '').replace(/,/g, '').trim()).filter(v => v !== '').map(Number).filter(v => isFinite(v));
        if (nums.length < Math.max(2, body.length * 0.6)) return null;
        const sum = nums.reduce((a, b) => a + b, 0), r1 = v => Math.round(v * 10) / 10;
        return { col: h || `Column ${i + 1}`, min: r1(Math.min(...nums)), max: r1(Math.max(...nums)), avg: r1(sum / nums.length), first: r1(nums[0]), last: r1(nums[nums.length - 1]) };
      }).filter(Boolean);
      return { sheet: s.name, rows: body.length, cols: head.map((h, i) => h || `Column ${i + 1}`), stats };
    });
  }

  window.FMSheets = { read, toText, summary };
})();
