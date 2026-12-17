import { rows, one } from "./db.js";
import { readFile } from "node:fs/promises";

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
    return { format: "nhom31-backup-v1", created_at: new Date().toISOString(), tables };
  });
}

const xml = value => String(value ?? "")
  // XML 1.0 không cho phép một số ký tự điều khiển; loại bỏ để tránh hỏng toàn bộ workbook.
  .replace(/[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\uFFFE\\uFFFF]/g, "")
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
  const attendance = await db.transaction(async tx => {
    const summary = await rows(tx, `
      SELECT
        u.id AS employee_id,
        u.name AS employee_name,
        COUNT(w.id)::int AS scheduled_shifts,
        COUNT(w.id) FILTER (WHERE w.check_in IS NOT NULL)::int AS attended_shifts,
        COUNT(w.id) FILTER (WHERE w.work_date < CURRENT_DATE AND w.check_in IS NULL)::int AS absent_shifts,
        COUNT(w.id) FILTER (WHERE w.check_in IS NOT NULL AND w.check_out IS NULL)::int AS unfinished_shifts,
        COALESCE(SUM(w.credit), 0)::numeric(10,1) AS total_work_days,
        ROUND(COALESCE(SUM(
          CASE WHEN w.check_in IS NOT NULL AND w.check_out IS NOT NULL
            THEN GREATEST(0, EXTRACT(EPOCH FROM (w.check_out - w.check_in)) / 3600)
            ELSE 0 END
        ), 0)::numeric, 2) AS actual_hours
      FROM users u
      LEFT JOIN work_shifts w ON w.employee_id = u.id
      WHERE u.role = 'employee'
      GROUP BY u.id, u.name
      ORDER BY u.id
    `);
    const details = await rows(tx, `
      SELECT
        u.id AS employee_id,
        u.name AS employee_name,
        to_char(w.work_date, 'DD/MM/YYYY') AS work_date,
        CASE w.shift
          WHEN 'morning' THEN 'Ca sáng'
          WHEN 'afternoon' THEN 'Ca chiều'
          WHEN 'full' THEN 'Ca hành chính'
          ELSE w.shift
        END AS shift_name,
        to_char(w.starts_at, 'HH24:MI') AS scheduled_start,
        to_char(w.ends_at, 'HH24:MI') AS scheduled_end,
        COALESCE(to_char(w.check_in AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI'), '') AS check_in,
        COALESCE(to_char(w.check_out AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI'), '') AS check_out,
        ROUND(CASE WHEN w.check_in IS NOT NULL AND w.check_out IS NOT NULL
          THEN GREATEST(0, EXTRACT(EPOCH FROM (w.check_out - w.check_in)) / 3600)
          ELSE 0 END::numeric, 2) AS actual_hours,
        COALESCE(w.credit, 0)::numeric(3,1) AS work_days,
        CASE
          WHEN w.check_in IS NULL AND w.work_date < CURRENT_DATE THEN 'Vắng'
          WHEN w.check_in IS NULL THEN 'Chưa chấm công'
          WHEN w.check_out IS NULL THEN 'Chưa chấm giờ ra'
          ELSE 'Hoàn thành'
        END AS attendance_status,
        w.task
      FROM work_shifts w
      JOIN users u ON u.id = w.employee_id
      ORDER BY w.work_date DESC, u.id, w.starts_at
    `);
    return { summary, details };
  });

  const worksheet = (name, records, columns) => {
    const header = `<Row>${columns.map(([label]) => cell(label)).join("")}</Row>`;
    const body = records.map(record =>
      `<Row>${columns.map(([, key]) => cell(record[key])).join("")}</Row>`
    ).join("");
    return `<Worksheet ss:Name="${xml(name.slice(0,31))}"><Table>${header}${body}</Table></Worksheet>`;
  };

  const rawSheets = Object.entries(backup.tables).map(([name, records]) => {
    const columns = records.length ? Object.keys(records[0]) : [];
    const header = columns.length
      ? `<Row>${columns.map(cell).join("")}</Row>`
      : "<Row><Cell><Data ss:Type=\"String\">Không có dữ liệu</Data></Cell></Row>";
    const body = records.map(record =>
      `<Row>${columns.map(column => cell(record[column])).join("")}</Row>`
    ).join("");
    return `<Worksheet ss:Name="${xml(name.slice(0,31))}"><Table>${header}${body}</Table></Worksheet>`;
  });

  const summarySheet = worksheet("Tong hop cham cong", attendance.summary, [
    ["Mã nhân viên", "employee_id"],
    ["Họ tên nhân viên", "employee_name"],
    ["Tổng ca được xếp", "scheduled_shifts"],
    ["Số ca đã chấm công", "attended_shifts"],
    ["Số ca vắng", "absent_shifts"],
    ["Ca chưa chấm giờ ra", "unfinished_shifts"],
    ["Tổng số công", "total_work_days"],
    ["Tổng giờ làm thực tế", "actual_hours"],
  ]);
  const detailSheet = worksheet("Chi tiet cham cong", attendance.details, [
    ["Mã nhân viên", "employee_id"],
    ["Họ tên nhân viên", "employee_name"],
    ["Ngày làm", "work_date"],
    ["Ca làm", "shift_name"],
    ["Giờ bắt đầu dự kiến", "scheduled_start"],
    ["Giờ kết thúc dự kiến", "scheduled_end"],
    ["Giờ vào thực tế", "check_in"],
    ["Giờ ra thực tế", "check_out"],
    ["Số giờ thực tế", "actual_hours"],
    ["Số công", "work_days"],
    ["Trạng thái", "attendance_status"],
    ["Nhiệm vụ", "task"],
  ]);

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <DocumentProperties xmlns="urn:schemas-microsoft-com:office:office"><Title>PinkBook data backup</Title><Created>${xml(backup.created_at)}</Created></DocumentProperties>
 ${rawSheets.join("")}
 ${summarySheet}
 ${detailSheet}
</Workbook>`;
}


const jsonColumns = new Set([
  "permissions", "attributes", "specs", "lines", "history",
  "before_data", "after_data",
]);

// Giữ tương thích với lệnh npm run restore và các bản sao lưu JSON cũ.
export async function importData(db, payload) {
  if (!["nhom31-backup-v1", "pinkbook-backup-v2"].includes(payload?.format) || !payload.tables)
    throw Error("Không đúng định dạng backup.");

  await db.exec(await readFile(new URL("./schema.sql", import.meta.url), "utf8"));

  return db.transaction(async tx => {
    for (const table of TABLES) {
      const exists = await one(tx, "SELECT COUNT(*) n FROM information_schema.tables WHERE table_schema='public' AND table_name=$1", [table]);
      if (!Number(exists?.n)) continue;
      const count = await one(tx, `SELECT COUNT(*) n FROM "${table}"`);
      // schema.sql tạo sẵn một dòng cấu hình mặc định; thay bằng cấu hình trong bản sao lưu.
      if (table === "settings" && Number(count?.n) === 1) {
        await tx.query("DELETE FROM settings");
        continue;
      }
      if (Number(count?.n) > 0)
        throw Error("Chỉ khôi phục vào cơ sở dữ liệu trống để tránh ghi đè dữ liệu.");
    }

    for (const table of TABLES) {
      const records = payload.tables[table];
      if (!records) continue;
      if (!Array.isArray(records)) throw Error("Dữ liệu bảng không hợp lệ: " + table);
      const allowed = (await rows(tx,
        "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1",
        [table]
      )).map(column => column.column_name);

      for (const record of records) {
        const columns = Object.keys(record);
        if (!columns.length || columns.some(column => !allowed.includes(column)))
          throw Error("Cột không hợp lệ trong bảng " + table);
        const values = columns.map(column => {
          const value = record[column];
          return jsonColumns.has(column) && value !== null && typeof value === "object"
            ? JSON.stringify(value) : value;
        });
        await tx.query(
          `INSERT INTO "${table}"(${columns.map(c => `"${c}"`).join(",")}) VALUES(${columns.map((_, i) => "$" + (i + 1)).join(",")})`,
          values
        );
      }
      if (allowed.includes("id") && table !== "settings") {
        const max = Number((await one(tx, `SELECT COALESCE(MAX(id),0) n FROM "${table}"`))?.n || 0);
        await tx.query("SELECT setval(pg_get_serial_sequence($1,'id'),$2,$3)", [table, max || 1, max > 0]);
      }
    }
    return { tables: TABLES.length };
  });
}
