// Kết nối PostgreSQL dùng chung (Repository Pattern — mục 6.3 thuyết minh đề tài)
import pg from "pg";

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL
    || "postgresql://qlcv_user:qlcv_password@postgres:5432/qlcv_ocr_cks",
  max: 10,
});

// Mọi truy vấn dùng schema nghiệp vụ qlcv
pool.on("connect", client => {
  client.query("SET search_path TO qlcv, public").catch(() => {});
});

export async function query(text, params) {
  const result = await pool.query(text, params);
  return result;
}

/** Chạy nhiều thao tác trong một transaction (đảm bảo nhất quán khi đổi trạng thái) */
export async function withTransaction(handler) {
  const client = await pool.connect();
  try {
    await client.query("SET search_path TO qlcv, public");
    await client.query("BEGIN");
    const result = await handler(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function waitForDatabase(retries = 30) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await pool.query("SELECT 1");
      return;
    } catch (error) {
      if (attempt === retries) throw error;
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
}
