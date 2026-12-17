import { readFile, mkdir, writeFile } from "node:fs/promises";
import { one } from "./db.js";
import { hashPassword, verifyPassword } from "./security.js";
import { randomUUID, randomBytes } from "node:crypto";
import { BOOK_CATALOG } from "./book_catalog.js";
import { VERIFIED_COVERS } from "./verified_covers.js";

async function ensureBookCatalog(db) {
  if (!BOOK_CATALOG.length) return;
  await db.transaction(async (tx) => {
    const misspelled = await one(tx, "SELECT id FROM categories WHERE name='Truyện tranh tiếu nhi'");
    const canonical = await one(tx, "SELECT id FROM categories WHERE name='Truyện tranh thiếu nhi'");
    if (misspelled && canonical) {
      await tx.query("UPDATE products SET category_id=$1 WHERE category_id=$2", [canonical.id, misspelled.id]);
      await tx.query("DELETE FROM categories WHERE id=$1", [misspelled.id]);
    } else if (misspelled) {
      await tx.query("UPDATE categories SET name='Truyện tranh thiếu nhi' WHERE id=$1", [misspelled.id]);
    }
    const retainedSkus = BOOK_CATALOG.map((book) => book.sku);
    const placeholders = retainedSkus.map((_, index) => `$${index + 1}`).join(",");
    await tx.query(
      `UPDATE products SET active=FALSE
       WHERE (sku LIKE 'S___' OR sku LIKE 'BK___')
       AND sku NOT IN (${placeholders})`,
      retainedSkus,
    );
    const categoryIds = new Map();
    for (const name of [...new Set(BOOK_CATALOG.map((book) => book.category))]) {
      const category = await one(
        tx,
        "INSERT INTO categories(name,attributes) VALUES($1,'[]'::jsonb) ON CONFLICT(name) DO UPDATE SET active=TRUE RETURNING id",
        [name],
      );
      categoryIds.set(name, category.id);
    }
    const location = await one(tx, "SELECT id FROM locations WHERE active ORDER BY id LIMIT 1");
    if (!location) return;
    for (const book of BOOK_CATALOG) {
      const product = await one(
        tx,
        `INSERT INTO products(sku,name,category_id,price,description,image,specs,unit)
         VALUES($1,$2,$3,$4,'',$5,$6,'cuốn')
         ON CONFLICT(sku) DO UPDATE SET name=$2,category_id=$3,price=$4,image=CASE WHEN products.image='' THEN $5 ELSE products.image END,specs=$6,active=TRUE
         RETURNING id`,
        [
          book.sku,
          book.name,
          categoryIds.get(book.category),
          book.price,
          book.image || VERIFIED_COVERS[book.sku] || "",
          JSON.stringify({ author: book.author }),
        ],
      );
      await tx.query(
        "INSERT INTO stock(product_id,location_id,quantity) VALUES($1,$2,20) ON CONFLICT DO NOTHING",
        [product.id, location.id],
      );
    }
  });
}

async function ensureDemoEmployee(db) {
  const demoUser = await one(db, "SELECT id FROM users WHERE phone='0999999999'");
  if (!demoUser) await db.query(
    "INSERT INTO users(phone,name,password,role,active,demo) VALUES('0999999999','Nhân viên dùng thử',$1,'employee',TRUE,TRUE)",
    [await hashPassword(randomUUID())],
  );
}

export async function initialize(
  db,
  { password, credentialDir = "./data", demo = true } = {},
) {
  // Chạy file schema.sql để tạo các bảng
  await db.exec(
    await readFile(new URL("./schema.sql", import.meta.url), "utf8"),
  );

  // Mặc định tài khoản chủ cửa hàng dùng số điện thoại chuẩn
  const ownerPhone = "0901234567";
  const configuredPassword = password || process.env.OWNER_PASSWORD;
  const pass = configuredPassword || randomBytes(24).toString("base64url");
  const writeCredentials = async () => {
    if (!credentialDir) return;
    await mkdir(credentialDir, { recursive: true });
    await writeFile(
      `${credentialDir}/first-login.txt`,
      `TAI KHOAN CHU CUA HANG (PINKBOOK MANAGER)\nSo dien thoai: ${ownerPhone}\nMat khau: ${pass}\n\nHay su dung so dien thoai tren de dang nhap. Doi mat khau trong muc Mat khau sau khi dang nhap.\n`,
      { mode: 0o600 },
    );
  };

  // Mật khẩu đã đổi trong web phải được giữ nguyên sau khi khởi động lại.
  const existingOwner = await one(db, "SELECT id,password FROM users WHERE role='owner' LIMIT 1");
  if (existingOwner) {
    await ensureBookCatalog(db);
    await ensureDemoEmployee(db);
    console.log(`Tài khoản quản lý: ${ownerPhone}`);
    let savedPassword = configuredPassword;
    if (!savedPassword && credentialDir) {
      try {
        const savedFile = await readFile(credentialDir + "/first-login.txt", "utf8");
        savedPassword = savedFile.match(/Mat khau: (.+)/)?.[1] || null;
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    if (savedPassword && await verifyPassword(savedPassword, existingOwner.password)) {
      if (configuredPassword) await writeCredentials();
    } else if (!configuredPassword && credentialDir) {
      const passwordChanged = await one(db, "SELECT id FROM audit WHERE actor=$1 AND action='password.change' LIMIT 1", [existingOwner.id]);
      if (passwordChanged) {
        await mkdir(credentialDir, { recursive: true });
        await writeFile(credentialDir + "/first-login.txt", "TAI KHOAN CHU CUA HANG\nSo dien thoai: " + ownerPhone + "\nMat khau da duoc doi trong web. Hay dung mat khau moi da dat.\n", { mode: 0o600 });
      }
    } else if (configuredPassword && credentialDir) {
      await mkdir(credentialDir, { recursive: true });
      await writeFile(credentialDir + "/first-login.txt", "TAI KHOAN CHU CUA HANG\nSo dien thoai: " + ownerPhone + "\nMat khau da duoc doi trong web. Hay dung mat khau moi da dat.\n", { mode: 0o600 });
      console.log("Mật khẩu quản lý đã được đổi trong web; dùng mật khẩu mới đã đặt.");
    }
    return null;
  }

  // Nếu đã có dữ liệu nhưng thiếu owner thì tạo lại tài khoản quản lý mặc định.
  if (await one(db, "SELECT id FROM users LIMIT 1")) {
    await db.query(
      "INSERT INTO users(phone,email,name,password,role) VALUES($1,$2,$3,$4,'owner')",
      [ownerPhone, "owner@pinkbook.local", "Chủ cửa hàng", await hashPassword(pass)],
    );
    await ensureBookCatalog(db);
    await ensureDemoEmployee(db);
    await writeCredentials();
    console.log(`Tài khoản quản lý: ${ownerPhone}`);
    return pass;
  }

  await db.transaction(async (tx) => {
    // 1. Tạo tài khoản chủ cửa hàng (Owner) với Số điện thoại
    await tx.query(
      "INSERT INTO users(phone,email,name,password,role) VALUES($1,$2,$3,$4,'owner')",
      [ownerPhone, "owner@pinkbook.local", "Chủ cửa hàng", await hashPassword(pass)],
    );

    // 2. Cài đặt thông tin cửa hàng sách
    await tx.query(
      `INSERT INTO settings(id,store_name,phone,address,low_stock)
      VALUES(1,'PinkBook Store','0901234567','Hà Nội',10)
      ON CONFLICT (id) DO NOTHING`,
    );

    // 3. Khởi tạo danh mục sách & văn phòng phẩm
    await tx.query(
      "INSERT INTO categories(name,attributes) VALUES('Văn học',$1),('Kỹ năng sống',$2),('Khoa học - Công nghệ',$3),('Thiếu nhi',$4) ON CONFLICT(name) DO NOTHING",
      [
        JSON.stringify([
          { name: "Tác giả", unit: "" },
          { name: "Nhà xuất bản", unit: "" },
        ]),
        JSON.stringify([
          { name: "Tác giả", unit: "" },
          { name: "Số trang", unit: "trang" },
        ]),
        JSON.stringify([
          { name: "Chuyên ngành", unit: "" },
          { name: "Năm xuất bản", unit: "" },
        ]),
        JSON.stringify([
          { name: "Độ tuổi", unit: "tuổi" },
          { name: "Loại bìa", unit: "" },
        ]),
      ],
    );

    // 4. Khởi tạo vị trí lưu trữ trong kho sách
    await tx.query(
      "INSERT INTO locations(name) VALUES('Khu A • Kệ Văn Học'),('Khu B • Kệ Kỹ Năng'),('Khu C • Kho Tổng')",
    );

    // 5. Nhà cung cấp mẫu
    await tx.query(
      "INSERT INTO suppliers(name,phone,address) VALUES('Nhà Xuất Bản Trẻ','02839316289','TP. Hồ Chí Minh')",
    );

  });

  await ensureBookCatalog(db);
  await ensureDemoEmployee(db);

  // 8. Lưu thông tin đăng nhập để sử dụng khi chạy lần đầu.
  await writeCredentials();
  console.log(`Tài khoản quản lý: ${ownerPhone}`);
  if (credentialDir) console.log(`Thông tin đăng nhập lưu tại: ${credentialDir}/first-login.txt`);

  return pass;
}
