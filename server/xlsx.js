import { deflateRawSync } from 'node:zlib';

const encoder = new TextEncoder();
const u16 = value => { const b = Buffer.alloc(2); b.writeUInt16LE(value); return b; };
const u32 = value => { const b = Buffer.alloc(4); b.writeUInt32LE(value >>> 0); return b; };
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); table[n] = c >>> 0; }
  return table;
})();
const crc32 = data => { let crc = 0xFFFFFFFF; for (const byte of data) crc = crcTable[(crc ^ byte) & 0xFF] ^ (crc >>> 8); return (crc ^ 0xFFFFFFFF) >>> 0; };
const xml = value => String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const colName = number => { let name = ''; while (number > 0) { const rem = (number - 1) % 26; name = String.fromCharCode(65 + rem) + name; number = Math.floor((number - 1) / 26); } return name; };
const cellXml = (value, ref) => {
  if (value === null || value === undefined || value === '') return '<c r="' + ref + '"/>';
  if (typeof value === 'number' && Number.isFinite(value)) return '<c r="' + ref + '"><v>' + value + '</v></c>';
  if (typeof value === 'boolean') return '<c r="' + ref + '" t="b"><v>' + (value ? 1 : 0) + '</v></c>';
  const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xml(text) + '</t></is></c>';
};
const sheetXml = rows => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData>' +
  rows.map((row, rowIndex) => '<row r="' + (rowIndex + 1) + '">' + row.map((value, colIndex) => cellXml(value, colName(colIndex + 1) + (rowIndex + 1))).join('') + '</row>').join('') + '</sheetData></worksheet>';
const filesFor = sheets => {
  const names = sheets.map((sheet, i) => '<sheet name="' + xml(sheet.name.slice(0, 31)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('');
  const overrides = sheets.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('');
  const rels = sheets.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('');
  const files = [
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' + overrides + '</Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + names + '</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + rels + '</Relationships>']
  ];
  sheets.forEach((sheet, i) => files.push(['xl/worksheets/sheet' + (i + 1) + '.xml', sheetXml(sheet.rows)]));
  return files;
};
export function createXlsx(sheets) {
  const local = []; const central = []; let offset = 0;
  for (const [name, content] of filesFor(sheets)) {
    const nameBytes = encoder.encode(name); const raw = Buffer.from(content, 'utf8'); const compressed = deflateRawSync(raw); const crc = crc32(raw);
    const header = Buffer.concat([u32(0x04034B50), u16(20), u16(0x0800), u16(8), u16(0), u16(0), u32(crc), u32(compressed.length), u32(raw.length), u16(nameBytes.length), u16(0), nameBytes]);
    local.push(header, compressed);
    const directory = Buffer.concat([u32(0x02014B50), u16(20), u16(20), u16(0x0800), u16(8), u16(0), u16(0), u32(crc), u32(compressed.length), u32(raw.length), u16(nameBytes.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), nameBytes]);
    central.push(directory); offset += header.length + compressed.length;
  }
  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = Buffer.concat([u32(0x06054B50), u16(0), u16(0), u16(central.length), u16(central.length), u32(centralSize), u32(offset), u16(0)]);
  return Buffer.concat([...local, ...central, end]);
}