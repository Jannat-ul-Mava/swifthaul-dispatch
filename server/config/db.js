const mysql = require('mysql2/promise');

const config = {
  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT) || 3306,
  database: process.env.DB_NAME     || 'swifthaul',
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASSWORD || '',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  waitForConnections: true,
  connectionLimit:    20,
  queueLimit:         0,
  connectTimeout:     15000,
};

let pool;

const connectDB = async () => {
  try {
    pool = mysql.createPool(config);
    // test the connection
    const conn = await pool.getConnection();
    conn.release();
    console.log('MySQL connected to ' + process.env.DB_HOST + ':' + (process.env.DB_PORT || 3306) + '/' + process.env.DB_NAME);
    return pool;
  } catch (err) {
    console.error('MySQL connection failed:', err.message);
    process.exit(1);
  }
};

// ── query helper ─────────────────────────────────────────────
// Converts PostgreSQL-style $1,$2 placeholders → ? for mysql2
// and returns { rows: [...] } to match the existing code
const query = async (text, params = []) => {
  try {
    // Replace $1, $2, ... with ?
    const sqlText = text.replace(/\$\d+/g, '?');
    const [rows] = await pool.execute(sqlText, params);
    return { rows };
  } catch (err) {
    console.error('Query error:', err.message);
    console.error('Query text:', text);
    throw err;
  }
};

// ── transaction helper ────────────────────────────────────────
const getClient = async () => {
  const conn = await pool.getConnection();
  await conn.beginTransaction();

  return {
    query: async (text, params = []) => {
      const trimmed = text.trim().toUpperCase();
      if (trimmed === 'BEGIN' || trimmed === 'BEGIN TRANSACTION') return { rows: [] };
      if (trimmed === 'COMMIT') {
        await conn.commit();
        return { rows: [] };
      }
      if (trimmed === 'ROLLBACK') {
        await conn.rollback();
        return { rows: [] };
      }
      const sqlText = text.replace(/\$\d+/g, '?');
      const [rows] = await conn.execute(sqlText, params);
      return { rows };
    },
    commit:   async () => { await conn.commit(); },
    rollback: async () => { try { await conn.rollback(); } catch (_) {} },
    release:  ()       => { conn.release(); },
  };
};

const getPool = () => pool;

module.exports = { connectDB, query, getClient, getPool };