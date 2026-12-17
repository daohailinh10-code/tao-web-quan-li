import { rows, one } from "./db.js";
import { readFile } from "node:fs/promises";
import { createXlsx } from "./xlsx.js";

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
  // XML 1.0 không cho phép một số ký tự điều khiển; loại bỏ để tránh hỏng toàn bộ workbook.
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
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

  const sheets = Object.entries(backup.tables).map(([name, records]) => {
    const columns = records.length ? Object.keys(records[0]) : [];
    const header = columns.length ? columns : ['Dữ liệu'];
    const body = records.map(record => columns.map(column => record[column]));
    return { name, rows: [header, ...body] };
  });
  sheets.push({
    name: 'Tong hop cham cong',
    rows: [
      ['Mã nhân viên', 'Họ tên nhân viên', 'Tổng ca được xếp', 'Số ca đã chấm công', 'Số ca vắng', 'Ca chưa chấm giờ ra', 'Tổng số công', 'Tổng giờ làm thực tế'],
      ...attendance.summary.map(record => [record.employee_id, record.employee_name, record.scheduled_shifts, record.attended_shifts, record.absent_shifts, record.unfinished_shifts, record.total_work_days, record.actual_hours])
    ]
  });
  sheets.push({
    name: 'Chi tiet cham cong',
    rows: [
      ['Mã nhân viên', 'Họ tên nhân viên', 'Ngày làm', 'Ca làm', 'Giờ bắt đầu dự kiến', 'Giờ kết thúc dự kiến', 'Giờ vào thực tế', 'Giờ ra thực tế', 'Số giờ thực tế', 'Số công', 'Trạng thái', 'Nhiệm vụ'],
      ...attendance.details.map(record => [record.employee_id, record.employee_name, record.work_date, record.shift_name, record.scheduled_start, record.scheduled_end, record.check_in, record.check_out, record.actual_hours, record.work_days, record.attendance_status, record.task])
    ]
  });
  return createXlsx(sheets);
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
