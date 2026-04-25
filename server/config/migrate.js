/**
 * SwiftHaul DB Migration — MySQL version
 * Run once after initDb.js: node server/config/migrate.js
 * Adds columns/tables that were added after the initial schema.
 * Safe to re-run — all changes are guarded with IF NOT EXISTS / column checks.
 */
require('dotenv').config({ path: '../.env' });
const mysql = require('mysql2/promise');

const config = {
  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT) || 3306,
  database: process.env.DB_NAME     || 'swifthaul',
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASSWORD || '',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
};

// Helper: check if a column exists in a table
const columnExists = async (conn, table, column) => {
  const [rows] = await conn.execute(
    `SELECT COUNT(*) AS cnt
     FROM information_schema.columns
     WHERE table_schema = DATABASE()
       AND table_name   = ?
       AND column_name  = ?`,
    [table, column]
  );
  return rows[0].cnt > 0;
};

const migrate = async () => {
  let conn;
  try {
    conn = await mysql.createConnection(config);
    console.log('Connected to MySQL...\n');

    // ── 1. loads.truck_owner_id ───────────────────────────────
    if (!(await columnExists(conn, 'loads', 'truck_owner_id'))) {
      await conn.execute(`
        ALTER TABLE loads
        ADD COLUMN truck_owner_id CHAR(36),
        ADD CONSTRAINT fk_loads_truck_owner
            FOREIGN KEY (truck_owner_id) REFERENCES drivers(id) ON DELETE SET NULL
      `);
      console.log('✅  loads.truck_owner_id added');
    } else {
      console.log('ℹ️   loads.truck_owner_id already exists');
    }

    // ── 2. loads.distance_km ─────────────────────────────────
    if (!(await columnExists(conn, 'loads', 'distance_km'))) {
      await conn.execute(`ALTER TABLE loads ADD COLUMN distance_km DECIMAL(10,2)`);
      console.log('✅  loads.distance_km added');
    } else {
      console.log('ℹ️   loads.distance_km already exists');
    }

    // ── 3. quotes.distance_km ────────────────────────────────
    if (!(await columnExists(conn, 'quotes', 'distance_km'))) {
      await conn.execute(`ALTER TABLE quotes ADD COLUMN distance_km DECIMAL(10,2)`);
      console.log('✅  quotes.distance_km added');
    } else {
      console.log('ℹ️   quotes.distance_km already exists');
    }

    // ── 4. payments table ────────────────────────────────────
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS payments (
        id          CHAR(36)      PRIMARY KEY DEFAULT (UUID()),
        load_id     CHAR(36)      NOT NULL,
        driver_id   CHAR(36)      NOT NULL,
        type        VARCHAR(20)   NOT NULL,
        amount      DECIMAL(12,2) NOT NULL DEFAULT 0,
        percentage  DECIMAL(5,2),
        status      VARCHAR(20)   NOT NULL DEFAULT 'pending',
        paid_at     DATETIME,
        note        TEXT,
        created_at  DATETIME      DEFAULT CURRENT_TIMESTAMP,
        updated_at  DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_payments_load   FOREIGN KEY (load_id)   REFERENCES loads(id)   ON DELETE CASCADE,
        CONSTRAINT fk_payments_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE RESTRICT,
        CHECK (type   IN ('truck_owner','rider','single')),
        CHECK (status IN ('pending','paid'))
      )
    `);
    console.log('✅  payments table ready');

    // ── 5. Payment indexes ────────────────────────────────────
    try {
      await conn.execute(`CREATE INDEX idx_payments_load   ON payments(load_id)`);
      await conn.execute(`CREATE INDEX idx_payments_driver ON payments(driver_id)`);
      console.log('✅  Payment indexes created');
    } catch (_) {
      console.log('ℹ️   Payment indexes already exist');
    }

    console.log('\n✅  Migration complete!');
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exit(1);
  } finally {
    if (conn) await conn.end();
  }
};

migrate();