require('dotenv').config({ path: '../.env' });
const mysql  = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const config = {
  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT) || 3306,
  database: process.env.DB_NAME     || 'swifthaul',
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASSWORD || '',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  multipleStatements: true,
};

const initDb = async () => {
  let conn;
  try {
    conn = await mysql.createConnection(config);
    console.log('Connected to MySQL...');

    // ── Users ─────────────────────────────────────────────────
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS users (
        id            CHAR(36)      PRIMARY KEY DEFAULT (UUID()),
        email         VARCHAR(255)  NOT NULL UNIQUE,
        password_hash TEXT          NOT NULL,
        role          VARCHAR(10)   NOT NULL DEFAULT 'driver',
        full_name     VARCHAR(255)  NOT NULL,
        phone         VARCHAR(30),
        is_active     TINYINT(1)    DEFAULT 1,
        last_login    DATETIME,
        refresh_token TEXT,
        created_at    DATETIME      DEFAULT CURRENT_TIMESTAMP,
        updated_at    DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CHECK (role IN ('admin','driver'))
      )
    `);
    console.log('users table ready');

    // ── Drivers ───────────────────────────────────────────────
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS drivers (
        id              CHAR(36)     PRIMARY KEY DEFAULT (UUID()),
        user_id         CHAR(36)     NOT NULL UNIQUE,
        truck_type      VARCHAR(100),
        license_number  VARCHAR(100) UNIQUE,
        license_expiry  DATE,
        truck_plate     VARCHAR(50),
        status          VARCHAR(20)  DEFAULT 'active',
        rating          DECIMAL(3,2) DEFAULT 5.00,
        total_loads     INT          DEFAULT 0,
        availability    TINYINT(1)   DEFAULT 1,
        city            VARCHAR(100),
        document_url    TEXT,
        license_url     TEXT,
        created_at      DATETIME     DEFAULT CURRENT_TIMESTAMP,
        updated_at      DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_drivers_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CHECK (status IN ('active','on-route','inactive','suspended'))
      )
    `);
    console.log('drivers table ready');

    // ── Vehicles ──────────────────────────────────────────────
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS vehicles (
        id              CHAR(36)     PRIMARY KEY DEFAULT (UUID()),
        driver_id       CHAR(36)     NOT NULL,
        truck_type      VARCHAR(100) NOT NULL,
        truck_plate     VARCHAR(50)  NOT NULL UNIQUE,
        capacity_tonnes DECIMAL(8,2) DEFAULT 5.0,
        is_primary      TINYINT(1)   DEFAULT 0,
        status          VARCHAR(20)  DEFAULT 'active',
        created_at      DATETIME     DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_vehicles_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE,
        CHECK (status IN ('active','inactive'))
      )
    `);
    console.log('vehicles table ready');

    // ── Loads ─────────────────────────────────────────────────
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS loads (
        id              CHAR(36)     PRIMARY KEY DEFAULT (UUID()),
        load_number     VARCHAR(30)  NOT NULL UNIQUE,
        driver_id       CHAR(36),
        from_location   VARCHAR(255) NOT NULL,
        to_location     VARCHAR(255) NOT NULL,
        cargo_type      VARCHAR(100) NOT NULL,
        weight_tonnes   DECIMAL(10,2) NOT NULL,
        revenue         DECIMAL(12,2) DEFAULT 0,
        status          VARCHAR(20)  DEFAULT 'pending',
        progress        INT          DEFAULT 0,
        pickup_date     DATE,
        notes           TEXT,
        customer_name   VARCHAR(255),
        customer_phone  VARCHAR(30),
        customer_email  VARCHAR(255),
        assigned_at     DATETIME,
        delivered_at    DATETIME,
        truck_owner_id  CHAR(36),
        distance_km     DECIMAL(10,2),
        created_at      DATETIME     DEFAULT CURRENT_TIMESTAMP,
        updated_at      DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_loads_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE SET NULL,
        CONSTRAINT fk_loads_truck_owner FOREIGN KEY (truck_owner_id) REFERENCES drivers(id) ON DELETE SET NULL,
        CHECK (status IN ('pending','assigned','transit','delivered','failed')),
        CHECK (progress >= 0 AND progress <= 100)
      )
    `);
    console.log('loads table ready');

    // ── Load status history ───────────────────────────────────
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS load_status_history (
        id          CHAR(36)    PRIMARY KEY DEFAULT (UUID()),
        load_id     CHAR(36)    NOT NULL,
        old_status  VARCHAR(20),
        new_status  VARCHAR(20) NOT NULL,
        changed_by  CHAR(36),
        note        TEXT,
        created_at  DATETIME    DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_history_load FOREIGN KEY (load_id) REFERENCES loads(id) ON DELETE CASCADE,
        CONSTRAINT fk_history_user FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE SET NULL
      )
    `);
    console.log('load_status_history table ready');

    // ── Quotes ────────────────────────────────────────────────
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS quotes (
        id              CHAR(36)      PRIMARY KEY DEFAULT (UUID()),
        quote_number    VARCHAR(30)   NOT NULL UNIQUE,
        from_location   VARCHAR(255)  NOT NULL,
        to_location     VARCHAR(255)  NOT NULL,
        cargo_type      VARCHAR(100)  NOT NULL,
        weight_tonnes   DECIMAL(10,2) NOT NULL,
        preferred_date  DATE,
        notes           TEXT,
        customer_name   VARCHAR(255)  NOT NULL,
        customer_email  VARCHAR(255)  NOT NULL,
        customer_phone  VARCHAR(30),
        estimated_low   DECIMAL(12,2),
        estimated_high  DECIMAL(12,2),
        status          VARCHAR(20)   DEFAULT 'pending',
        rejected_reason TEXT,
        load_id         CHAR(36),
        distance_km     DECIMAL(10,2),
        created_at      DATETIME      DEFAULT CURRENT_TIMESTAMP,
        updated_at      DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_quotes_load FOREIGN KEY (load_id) REFERENCES loads(id) ON DELETE SET NULL,
        CHECK (status IN ('pending','approved','rejected'))
      )
    `);
    console.log('quotes table ready');

    // ── Contact messages ──────────────────────────────────────
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS contact_messages (
        id          CHAR(36)     PRIMARY KEY DEFAULT (UUID()),
        name        VARCHAR(255) NOT NULL,
        email       VARCHAR(255) NOT NULL,
        message     TEXT         NOT NULL,
        is_read     TINYINT(1)   DEFAULT 0,
        created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('contact_messages table ready');

    // ── Token blacklist ───────────────────────────────────────
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS token_blacklist (
        id          CHAR(36)  PRIMARY KEY DEFAULT (UUID()),
        token       TEXT      NOT NULL,
        expires_at  DATETIME  NOT NULL,
        created_at  DATETIME  DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('token_blacklist table ready');

    // ── Payments ──────────────────────────────────────────────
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
    console.log('payments table ready');

    // ── Indexes ───────────────────────────────────────────────
    const indexes = [
      `CREATE INDEX IF NOT EXISTS idx_loads_driver   ON loads(driver_id)`,
      `CREATE INDEX IF NOT EXISTS idx_loads_status   ON loads(status)`,
      `CREATE INDEX IF NOT EXISTS idx_loads_created  ON loads(created_at)`,
      `CREATE INDEX IF NOT EXISTS idx_quotes_status  ON quotes(status)`,
      `CREATE INDEX IF NOT EXISTS idx_drivers_user   ON drivers(user_id)`,
      `CREATE INDEX IF NOT EXISTS idx_history_load   ON load_status_history(load_id)`,
      `CREATE INDEX IF NOT EXISTS idx_payments_load  ON payments(load_id)`,
      `CREATE INDEX IF NOT EXISTS idx_payments_driver ON payments(driver_id)`,
    ];
    for (const idx of indexes) {
      try { await conn.execute(idx); } catch (_) { /* index may already exist */ }
    }
    console.log('Indexes ready');

    // ── Seed admin user ───────────────────────────────────────
    const [rows] = await conn.execute(
      'SELECT id FROM users WHERE email = ?',
      ['admin@swifthaul.pk']
    );

    if (!rows.length) {
      const hash = await bcrypt.hash('Admin@123', 12);
      await conn.execute(
        `INSERT INTO users (id, email, password_hash, role, full_name, phone)
         VALUES (UUID(), ?, ?, 'admin', ?, ?)`,
        ['admin@swifthaul.pk', hash, 'Super Admin', '+92 42 3570 4821']
      );
      console.log('Admin user seeded');
    } else {
      console.log('Admin user already exists');
    }

    console.log('\n✅ Database initialised successfully!');
    console.log('   Admin login → admin@swifthaul.pk / Admin@123');
  } catch (err) {
    console.error('DB init failed:', err.message);
    process.exit(1);
  } finally {
    if (conn) await conn.end();
  }
};

initDb();