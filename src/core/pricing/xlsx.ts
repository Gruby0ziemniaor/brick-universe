/** Writes a small Excel workbook: text, numbers, sums, a bold header and column widths. */
import { strToU8, zipSync } from 'fflate';
export interface Sheet {
  name: string;
  rows: (string | number | null)[][];
  widths?: number[];
  /** adds a row with sums of these columns */ sum?: number[];
  /** columns shown with two decimals */ money?: number[];
}
const esc = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!);
export const col = (i: number): string => (i >= 26 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
export function xlsx(sheets: Sheet[]): Uint8Array {
  const cell = (v: string | number | null, r: number, c: number, s: number) =>
    v === null || v === ''
      ? ''
      : typeof v === 'number'
        ? `<c r="${col(c)}${r}" s="${s}"><v>${Number.isFinite(v) ? v : 0}</v></c>`
        : `<c r="${col(c)}${r}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  const body = (s: Sheet) => {
    const n = s.rows.length;
    const w = s.widths ?? [];
    const rows = s.rows.map(
      (r, i) => `<row r="${i + 1}">${r.map((v, c) => cell(v, i + 1, c, i ? (s.money?.includes(c) ? 2 : 0) : 1)).join('')}</row>`,
    );
    if (s.sum?.length && n > 1)
      rows.push(
        `<row r="${n + 1}">${s.rows[0].map((_, c) => (c === 0 ? cell('Total', n + 1, 0, 1) : s.sum!.includes(c) ? `<c r="${col(c)}${n + 1}" s="${s.money?.includes(c) ? 3 : 1}"><f>SUM(${col(c)}2:${col(c)}${n})</f><v>${s.rows.slice(1).reduce((t, r) => t + (Number(r[c]) || 0), 0)}</v></c>` : '')).join('')}</row>`,
      );
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${w.length ? `<cols>${w.map((x, i) => `<col min="${i + 1}" max="${i + 1}" width="${x}" customWidth="1"/>`).join('')}</cols>` : ''}<sheetData>${rows.join('')}</sheetData>${n > 1 ? `<autoFilter ref="A1:${col(s.rows[0].length - 1)}${n}"/>` : ''}</worksheet>`;
  };
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const names = sheets.map((s, i) => esc(s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || `Sheet${i + 1}`));
  const f: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    ),
    '_rels/.rels': strToU8(
      `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    'xl/workbook.xml': strToU8(
      `${H}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ),
    'xl/styles.xml': strToU8(
      `${H}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    ),
  };
  sheets.forEach((s, i) => {
    f[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(body(s));
  });
  return zipSync(f, { level: 6 });
}
