import { cp, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";

const projectRoot = resolve(".");
const sourceRoot = resolve(projectRoot, "data");
const sourceDb = join(sourceRoot, "db");
const envFile = join(projectRoot, ".env");
const targetRoot = resolve(
  process.env.PINKBOOK_DATA_TARGET ||
  (process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "PinkBook") :
   process.env.XDG_DATA_HOME ? join(process.env.XDG_DATA_HOME, "PinkBook") :
   join(homedir(), ".local", "share", "PinkBook"))
);

async function exists(path) {
  try { await readFile(path); return true; }
  catch (error) { if (error.code === "EISDIR") return true; if (error.code === "ENOENT") return false; throw error; }
}
async function files(root) {
  const found = [];
  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile()) found.push(path);
    }
  }
  await walk(root);
  return found.sort();
}
async function hash(path) {
  return createHash("sha256").update(await readFile(path)).digest("hex");
}

if (!(await exists(join(sourceDb, "PG_VERSION"))) ||
    !(await exists(join(sourceDb, "base"))) ||
    !(await exists(join(sourceDb, "global")))) {
  throw new Error("Database nguồn không đầy đủ (cần PG_VERSION, base và global).");
}
if (await exists(envFile)) throw new Error("Đã có .env; script không ghi đè cấu hình hiện tại.");
if (await exists(targetRoot) && (await readdir(targetRoot)).length) {
  throw new Error("Thư mục đích đã có dữ liệu; hãy chọn PINKBOOK_DATA_TARGET khác.");
}

await mkdir(dirname(targetRoot), { recursive: true });
await cp(sourceRoot, targetRoot, { recursive: true, errorOnExist: true, force: false });
const sourceFiles = await files(sourceRoot);
const targetFiles = await files(targetRoot);
if (sourceFiles.length !== targetFiles.length) throw new Error("Số lượng file sau sao chép không khớp.");
for (const source of sourceFiles) {
  const rel = relative(sourceRoot, source);
  const target = join(targetRoot, rel);
  if (!(await exists(target)) || await hash(source) !== await hash(target)) {
    throw new Error("Đối chiếu SHA-256 thất bại tại: " + rel);
  }
}
const dataDir = targetRoot.split(sep).join("/");
await writeFile(envFile, "DATA_DIR=" + dataDir + "\n", { flag: "wx" });
console.log("Sao chép và đối chiếu SHA-256 thành công:", sourceFiles.length, "file.");
console.log("DATA_DIR đã được ghi vào .env:", dataDir);
console.log("Dữ liệu nguồn vẫn được giữ nguyên.");
