import { rows } from "./db.js";

// Các bảng nghiệp vụ thực tế trong schema hiện tại. Không xuất sessions vì chứa token đăng nhập.
export const TABLES = [
  "users", "categories", "suppliers", "locations", "products", "stock",
  "carts", "boms", "orders", "vouchers", "movements", "audit",
  "settings", "work_shifts", "customer_points",
];

export async function exportData(db) {
  return db.transaction(async (tx) => {
    const tables = {};
    for (const table of TABLES) tables[table] = await rows(tx, `SELECT * FROM "${table}" ORDER BY 1`);
    return { format: "pinkbook-backup-v2", created_at: new Date().toISOString(), tables };
  });
}

const xml = value => String(value ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;")
  .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const cell = value => {
  if (value === null || value === undefined) return "<Cell><Data ss:Type=\"String\"></Data></Cell>";
  if (typeof value === "number" && Number.isFinite(value))
    return `<Cell><Data ss:Type="Number">${value}</Data></Cell>`;
  if (typeof value === "boolean")
    return `<Cell><Data ss:Type="String">${value ? "Có" : "Không"}</Data></Cell>`;
  const text = typeof value === "object" ? JSON.stringify(value) : String(value);
  return `<Cell><Data ss:Type="String">${xml(text)}</Data></Cell>`;
};

// SpreadsheetML 2003: Excel mở trực tiếp được, mỗi bảng là một worksheet.
export async function exportExcel(db) {
  const backup = await exportData(db);
  const sheets = Object.entries(backup.tables).map(([name, records]) => {
    const columns = records.length ? Object.keys(records[0]) : [];
    const header = columns.length
      ? `<Row>${columns.map(cell).join("")}</Row>`
      : "<Row><Cell><Data ss:Type=\"String\">Không có dữ liệu</Data></Cell></Row>";
    const body = records.map(record =>
      `<Row>${columns.map(column => cell(record[column])).join("")}</Row>`
    ).join("");
    return `<Worksheet ss:Name="${xml(name.slice(0,31))}"><Table>${header}${body}</Table></Worksheet>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <DocumentProperties xmlns="urn:schemas-microsoft-com:office:office"><Title>PinkBook data backup</Title><Created>${xml(backup.created_at)}</Created></DocumentProperties>
 ${sheets}
</Workbook>`;
}
