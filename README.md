# 🚛 SwiftHaul — Truck Dispatch Management System
### Stack: HTML/CSS/JS · Node.js + Express · Microsoft SQL Server

---

## ⚡ Quick Start (5 steps)

### Step 1 — Make sure SQL Server is running
Open **SQL Server Management Studio (SSMS)** and confirm your server is online.
Your server name is usually: `localhost` or `DESKTOP-XXXXX\SQLEXPRESS`

### Step 2 — Create the database
In SSMS, open a New Query and run:
```sql
CREATE DATABASE swifthaul;
```

### Step 3 — Configure your .env file
Open the `.env` file in the project root and fill in your values:
```
DB_SERVER=localhost
DB_PORT=1433
DB_NAME=swifthaul
DB_USER=sa
DB_PASSWORD=your_sa_password
DB_ENCRYPT=false
DB_TRUST_CERT=true

JWT_SECRET=any_random_64_character_string_change_this
JWT_REFRESH_SECRET=another_random_64_character_string_change_this

CLIENT_URL=http://127.0.0.1:5500
PORT=5000
```

> ⚠️ If you are using Windows Authentication instead of sa login, see the note below.

### Step 4 — Install dependencies and create all tables
```bash
cd server
npm install
node config/initDb.js
```

You should see:
```
Connected to SQL Server...
users table ready
drivers table ready
loads table ready
...
Admin user seeded
✅ Database initialised successfully!
   Admin login → admin@swifthaul.pk / Admin@123
```

### Step 5 — Start the server
```bash
npm run dev
```

Server starts at → http://localhost:5000

### Step 6 — Open the frontend
Open `client/index.html` using **VS Code Live Server**
(right-click the file → Open with Live Server)

Frontend runs at → http://127.0.0.1:5500

---

## 🔐 Login Credentials

| Role   | Email                 | Password  |
|--------|-----------------------|-----------|
| Admin  | admin@swifthaul.pk    | Admin@123 |
| Driver | Register via the site | —         |

---

## 🗄️ Database Tables (SQL Server)

| Table                  | Purpose                                    |
|------------------------|--------------------------------------------|
| `users`                | All accounts — admins and drivers          |
| `drivers`              | Driver profiles linked to user accounts    |
| `loads`                | All dispatch loads and assignments         |
| `load_status_history`  | Full audit trail of every status change    |
| `quotes`               | Customer quote requests                    |
| `contact_messages`     | Contact form submissions                   |
| `token_blacklist`      | Revoked JWT tokens for secure logout       |

---

## 🔌 API Endpoints

### Auth  `/api/auth`
| Method | Path               | Access  | What it does             |
|--------|--------------------|---------|--------------------------|
| POST   | /register          | Public  | Register a new driver    |
| POST   | /login             | Public  | Login (any role)         |
| POST   | /logout            | Private | Logout + revoke token    |
| GET    | /me                | Private | Get current user info    |
| POST   | /refresh           | Public  | Refresh access token     |
| PATCH  | /change-password   | Private | Change password          |

### Drivers  `/api/drivers`
| Method | Path               | Access        | What it does             |
|--------|--------------------|---------------|--------------------------|
| GET    | /                  | Admin         | List all drivers         |
| GET    | /my-loads          | Driver        | Get own assigned loads   |
| GET    | /my-stats          | Driver        | Get own stats            |
| GET    | /:id               | Private       | Get driver by ID         |
| PATCH  | /:id               | Private       | Update driver profile    |
| PATCH  | /:id/status        | Admin         | Suspend / activate       |

### Loads  `/api/loads`
| Method | Path               | Access        | What it does             |
|--------|--------------------|---------------|--------------------------|
| GET    | /                  | Private       | List all loads           |
| GET    | /dashboard-stats   | Admin         | Get dashboard analytics  |
| GET    | /:id               | Private       | Get load + history       |
| POST   | /                  | Admin         | Create new load          |
| PATCH  | /:id               | Admin         | Edit load details        |
| PATCH  | /:id/assign        | Admin         | Assign driver to load    |
| PATCH  | /:id/status        | Private       | Update load status       |
| DELETE | /:id               | Admin         | Delete load              |

### Quotes  `/api/quotes`
| Method | Path               | Access        | What it does             |
|--------|--------------------|---------------|--------------------------|
| POST   | /                  | Public        | Submit quote request     |
| GET    | /                  | Admin         | List all quotes          |
| PATCH  | /:id/approve       | Admin         | Approve → create load    |
| PATCH  | /:id/reject        | Admin         | Reject with reason       |

### Contact  `/api/contact`
| Method | Path               | Access        | What it does             |
|--------|--------------------|---------------|--------------------------|
| POST   | /                  | Public        | Submit contact message   |
| GET    | /                  | Admin         | View all messages        |
| PATCH  | /:id/read          | Admin         | Mark message as read     |

---

## 🔒 Security Features

- **JWT tokens** — access token (7 days) + refresh token (30 days)
- **Token blacklisting** — revoked tokens stored in DB, checked on every request
- **bcrypt** — passwords hashed with 12 salt rounds
- **Rate limiting** — 100 req/15min globally, 15 req/15min on auth routes
- **Helmet.js** — sets secure HTTP headers
- **Input validation** — express-validator on every route
- **SQL injection prevention** — all queries use named parameters (`@p1`, `@p2`)
- **CORS** — locked to your CLIENT_URL only
- **Role-based access** — Admin and Driver roles enforced on every protected route

---

## ⚡ Real-Time Features (Socket.io)

When any load is updated, all connected browsers refresh automatically:

| Event            | Triggered when                      |
|------------------|-------------------------------------|
| `LOAD_CREATED`   | Admin creates a new load            |
| `LOAD_ASSIGNED`  | Admin assigns a driver to a load    |
| `STATUS_UPDATED` | Anyone updates a load status        |

---

## 🪟 Windows Authentication (alternative to sa login)

If you prefer Windows Authentication instead of `sa`, update `.env`:
```
DB_SERVER=localhost
DB_USER=
DB_PASSWORD=
DB_TRUST_CERT=true
```

And update `server/config/db.js` connection config to add:
```js
options: {
  trustedConnection: true,
  ...
}
```

---

## 🚀 Deployment

### Backend → Render / Railway
1. Push `server/` to GitHub
2. Set environment variables in the dashboard
3. Set start command: `node server.js`
4. Use a hosted SQL Server (Azure SQL Free Tier recommended)

### Frontend → Netlify / Vercel
1. Update `API_BASE` in `client/js/api.js` to your deployed backend URL
2. Update the socket URL in `client/js/socket.js`
3. Deploy `client/` folder

### Database → Azure SQL (free tier)
1. Create a free Azure account
2. Create Azure SQL Database (free tier available)
3. Copy the connection string to `.env`
4. Set `DB_ENCRYPT=true` and `DB_TRUST_CERT=false`

---

## 📁 Project Structure

```
truck-dispatch-system/
├── client/                    ← Frontend (HTML + CSS + JS)
│   ├── index.html
│   ├── css/main.css
│   └── js/
│       ├── api.js             ← All API calls
│       ├── auth.js            ← Auth state
│       ├── socket.js          ← Real-time client
│       ├── app.js             ← Router + helpers
│       └── pages/             ← One file per page
│
├── server/                    ← Backend (Node.js + Express)
│   ├── config/
│   │   ├── db.js              ← SQL Server connection + query helper
│   │   └── initDb.js          ← Creates all tables + seeds admin
│   ├── controllers/           ← Business logic (5 controllers)
│   ├── middleware/            ← JWT auth, error handler, validator
│   ├── routes/                ← Express routers (5 route files)
│   ├── socket/                ← Socket.io real-time manager
│   ├── utils/                 ← Email + file upload helpers
│   └── server.js              ← App entry point
│
├── .env                       ← Your config (never commit this)
└── README.md
```
