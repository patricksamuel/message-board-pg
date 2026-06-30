# Node.js + Express + PostgreSQL Cheatsheet

---

## 1. Project Setup

```bash
mkdir myapp && cd myapp
npm init -y
npm install express
npm install ejs
npm install pg
npm install dotenv
npm install express-validator
npm install --save-dev nodemon
```

**package.json scripts:**
```json
"scripts": {
  "start": "node app.js",
  "dev": "nodemon app.js"
}
```

---

## 2. App Entry Point (app.js)

```js
require("dotenv").config();           // MUST be first — before any require that reads process.env

const express = require("express");
const path = require("node:path");
const app = express();

// Middleware
app.use(express.static(path.join(__dirname, "public")));   // serve CSS/static files
app.use(express.urlencoded({ extended: true }));            // parse POST form data into req.body
app.use(express.json());                                    // parse JSON bodies

// View engine
app.set("views", path.join(__dirname, "views"));
app.set("view engine", "ejs");

// Routes
const indexRouter = require("./routes/indexRouter");
app.use("/", indexRouter);

// Start
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Listening on port ${PORT}`));
```

**Key rule:** `require("dotenv").config()` must run before anything reads `process.env`. If the pool is required first, env vars are `undefined` and pg silently connects to the wrong database.

---

## 3. Environment Variables (.env)

```
PORT=3000
DBUSERNAME= XXXXX
DBPASSWORD= XXXXX
DBDATABASE= XXXXX
```

- No spaces around `=`
- No quotes needed for simple values
- Variable names are case-sensitive — `DBUSERNAME` in `.env` must match `process.env.DBUSERNAME` exactly
- Add `.env` to `.gitignore` — never commit passwords

**Read with:** `process.env.VARIABLE_NAME`

---

## 4. Router

```js
// routes/indexRouter.js
const express = require("express");
const router = express.Router();
const { indexController } = require("../controllers/indexController");

router.get("/", indexController);
router.get("/message/:id", messageController);   // :id becomes req.params.id
router.post("/new", newPostController);

module.exports = router;                          // MUST export or app.use() crashes
```

**Common crash:** `app.use("/", router)` throws `argument handler must be a function` if the router file forgot `module.exports = router`.

---

## 5. Controllers

```js
// controllers/indexController.js
const db = require("../data/queries");

// Basic async controller
async function indexController(req, res) {
  const messages = await db.getAllMessages();     // await = wait for DB, get actual data
  res.render("index", { title: "Home", messages });
}

module.exports = { indexController };
```

**With express-validator (array export pattern):**

```js
const { body, validationResult, matchedData } = require("express-validator");
const db = require("../data/queries");

const validateMessage = [
  body("messageUser").trim()
    .isAlpha().withMessage("Name must only contain letters")
    .isLength({ min: 1, max: 10 }).withMessage("Name must be 1-10 characters"),
  body("messageText").trim()
    .isLength({ min: 1, max: 100 }).withMessage("Message must be 1-100 characters"),
];

const newPostController = [
  validateMessage,
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).render("new", { errors: errors.array() });
    }
    const { messageText, messageUser } = matchedData(req);  // sanitized values
    await db.addMessage(messageText, messageUser);
    res.redirect("/");
  },
];

module.exports = { newPostController };
```

---

## 6. PostgreSQL Connection Pool

```js
// data/pool.js
const { Pool } = require("pg");

module.exports = new Pool({
  host: "localhost",
  user: process.env.DBUSERNAME,
  database: process.env.DBDATABASE,
  password: process.env.DBPASSWORD,
  port: 5432,
});
```

**Connection string alternative:**
```js
module.exports = new Pool({
  connectionString: `postgresql://${process.env.DBUSERNAME}:${process.env.DBPASSWORD}@localhost:5432/top_messages`,
});
```

Note: use backticks `` ` `` with `${}` for template literals — regular quotes `"..."` treat `process.env.X` as literal text.

---

## 7. Database Queries

```js
// data/queries.js
const pool = require("./pool");

// Get all rows
exports.getAllMessages = async () => {
  const { rows } = await pool.query("SELECT * FROM messages");
  return rows;           // returns array of objects
};

// Get single row by ID
exports.getMessageById = async (id) => {
  const { rows } = await pool.query("SELECT * FROM messages WHERE id = $1", [id]);
  return rows[0];        // returns single object (not array)
};

// Insert a row
exports.addMessage = async (text, username) => {
  await pool.query(
    "INSERT INTO messages (text, username, added) VALUES ($1, $2, NOW())",
    [text, username]
  );
};

// Search (case-insensitive partial match)
exports.searchMessages = async (query) => {
  const { rows } = await pool.query(
    "SELECT * FROM messages WHERE username ILIKE $1",
    [`%${query}%`]
  );
  return rows;
};
```

**pool.query() returns:** `{ rows, rowCount, fields, command }`
- `rows` — your data (array of objects)
- `rows[0]` — use when expecting one result (e.g. by ID)
- `rows` — use when expecting multiple results

---

## 8. Parameterized Queries ($1, $2)

```js
pool.query("SELECT * FROM users WHERE name = $1 AND age > $2", ["Odin", 25]);
//         $1 → first array item → "Odin"
//         $2 → second array item → 25
```

**Why:** SQL and data travel separately — the database parses the query structure first, then plugs values in. User input can never become executable SQL. This prevents SQL injection.

**Rules:**
- Numbering starts at `$1` (not `$0`)
- Position maps to array index: `$1` → `[0]`, `$2` → `[1]`
- Can reuse: `WHERE first = $1 OR last = $1` with `["Smith"]`
- Only for **values**, NOT table/column names
- For dynamic column names → validate against a whitelist, then interpolate

---

## 9. Seed Script

```js
#! /usr/bin/env node
require("dotenv").config();
const { Client } = require("pg");

const SQL = `
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  text VARCHAR(255),
  username VARCHAR(255),
  added TIMESTAMP NOT NULL DEFAULT NOW()
);

INSERT INTO messages (text, username, added)
VALUES
  ('Hi there', 'Bryan', NOW()),
  ('Hello', 'Amanda', NOW());
`;

async function main() {
  console.log("seeding...");
  const client = new Client({
    connectionString: process.argv[2]
      || `postgresql://${process.env.DBUSERNAME}:${process.env.DBPASSWORD}@localhost:5432/top_messages`,
  });
  await client.connect();
  await client.query(SQL);
  await client.end();
  console.log("done");
}

main();
```

**Run locally:** `node data/populatedb.js`

**Run with explicit connection string:** `node data/populatedb.js "postgresql://user:pass@host:5432/dbname"`

**process.argv:**
- `[0]` = node executable (automatic)
- `[1]` = script path (automatic)
- `[2]` = first argument you typed

---

## 10. EJS Templates

**Three tags:**
- `<%= value %>` — print value (HTML-escaped, safe from XSS)
- `<% code %>` — run JS logic (prints nothing)
- `<%- html %>` — print raw HTML (unescaped, use carefully)

**Loop:**
```html
<% messages.forEach(message => { %>
  <li><%= message.username %>: <%= message.text %></li>
<% }) %>
```

**Conditional:**
```html
<% if (locals.errors) { %>
  <ul>
    <% errors.forEach(err => { %>
      <li><%= err.msg %></li>
    <% }) %>
  </ul>
<% } %>
```

**locals vs bare variable:**
- `<%= title %>` — crashes with ReferenceError if not passed → use for required data
- `<%= locals.users %>` — safely returns `undefined` if not passed → use for optional data

**Form:**
```html
<form action="/new" method="POST">
  <input type="text" name="username" required>
  <!-- name="username" → becomes req.body.username -->
  <button type="submit">Submit</button>
</form>
```

- `method="GET"` → data in URL as query string → read with `req.query`
- `method="POST"` → data in body → read with `req.body` (needs `express.urlencoded()` middleware)

---

## 11. Async / Await

```js
async function getUsers() {
  const users = await db.getAllUsers();  // pauses HERE until DB responds
  console.log(users);                    // only runs AFTER data arrives
  return users;
}
```

- `await` pauses the function it's in — not the whole program
- Every function using `await` must be marked `async`
- Without `await`, you get a Promise object instead of actual data
- If you see `[object Promise]` in a log → you forgot `await`
- Wrap in `try/catch` for error handling

---

## 12. psql Commands

**Terminal (outside psql):**
```bash
psql                          # connect (default DB = your username)
psql -d dbname                # connect to specific database
psql -d dbname -c "SQL;"      # run one query and exit
createdb mydb                 # create database
createuser -s username        # create superuser role
```

**Inside psql (meta-commands):**
```
\q          quit
\l          list all databases
\c dbname   switch to database
\dt         list tables in current database
\d table    show table structure (columns, types)
\du         list all roles/users
\?          list all meta-commands
\h          list all SQL commands
\h CREATE   show syntax for a specific command
```

**Every SQL statement must end with `;`** — if you see the `-#` prompt (dash), psql is waiting for you to finish a statement. Type `;` to end it, or `Ctrl+C` to cancel.

---

## 13. Database & Table Setup

**Create a database (from terminal):**
```bash
createdb myapp_db
```

**Or from inside psql:**
```sql
CREATE DATABASE myapp_db;
\c myapp_db          -- switch into it
```

**Create tables with a one-to-many relationship:**
```sql
-- Parent table (the "one" side)
CREATE TABLE categories (
  id INTEGER PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  name VARCHAR(255) NOT NULL,
  description TEXT
);

-- Child table (the "many" side) — each item belongs to one category
CREATE TABLE items (
  id INTEGER PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  price DECIMAL(10,2),
  quantity INTEGER DEFAULT 0,
  category_id INTEGER REFERENCES categories(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
```

**Key concepts:**

`GENERATED ALWAYS AS IDENTITY` — auto-incrementing ID, don't include it in INSERT statements.

`REFERENCES categories(id)` — **foreign key**. This column must hold an `id` that exists in the `categories` table. Postgres rejects inserts with a `category_id` that doesn't match any category.

`DEFAULT NOW()` — auto-fills with current timestamp if you don't pass a value.

`DECIMAL(10,2)` — for money: 10 digits total, 2 after the decimal point. Never use `FLOAT` for prices.

**Foreign key delete behaviors (what happens to items when their category is deleted):**
```sql
-- Default: block the delete if items still reference this category
category_id INTEGER REFERENCES categories(id)

-- CASCADE: delete the category AND all its items automatically
category_id INTEGER REFERENCES categories(id) ON DELETE CASCADE

-- SET NULL: keep the items, but set their category_id to NULL
category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL
```

**Many-to-many (for reference — uses a join table):**
```sql
CREATE TABLE items (
  id INTEGER PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  name VARCHAR(255) NOT NULL
);

CREATE TABLE categories (
  id INTEGER PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  name VARCHAR(255) NOT NULL
);

-- Join table — each row is one item-category pairing
CREATE TABLE item_categories (
  item_id INTEGER REFERENCES items(id) ON DELETE CASCADE,
  category_id INTEGER REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (item_id, category_id)  -- prevents duplicate pairings
);
```

**Querying across related tables — JOIN:**
```sql
-- Get all items with their category name
SELECT items.*, categories.name AS category_name
FROM items
JOIN categories ON items.category_id = categories.id;

-- Get all items in a specific category
SELECT * FROM items WHERE category_id = $1;

-- Get category with a count of its items
SELECT categories.*, COUNT(items.id) AS item_count
FROM categories
LEFT JOIN items ON categories.id = items.category_id
GROUP BY categories.id;
```

**In Node/pg:**
```js
exports.getItemsByCategory = async (categoryId) => {
  const { rows } = await pool.query(
    "SELECT * FROM items WHERE category_id = $1",
    [categoryId]
  );
  return rows;
};

exports.getItemWithCategory = async (itemId) => {
  const { rows } = await pool.query(
    `SELECT items.*, categories.name AS category_name
     FROM items
     JOIN categories ON items.category_id = categories.id
     WHERE items.id = $1`,
    [itemId]
  );
  return rows[0];
};
```

**Grant permissions on a new database (if using a non-owner role):**
```bash
psql -d myapp_db
```
```sql
GRANT ALL ON SCHEMA public TO myrole;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO myrole;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO myrole;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO myrole;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO myrole;
```
Remember: dropping and recreating a database wipes all grants — re-run these each time.

---

## 14. Common SQL

```sql
-- Database management
CREATE DATABASE mydb;
DROP DATABASE mydb;                    -- must be connected to a DIFFERENT db

-- Table management
CREATE TABLE users (
  id INTEGER PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  username VARCHAR(255),
  email VARCHAR(255),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
DROP TABLE users;
DROP TABLE IF EXISTS users;

-- CRUD
SELECT * FROM users;
SELECT * FROM users WHERE id = 1;
SELECT * FROM users WHERE username ILIKE '%pattern%';   -- case-insensitive search
INSERT INTO users (username, email) VALUES ('Odin', 'odin@example.com');
UPDATE users SET email = 'new@email.com' WHERE id = 1;
DELETE FROM users WHERE id = 1;

-- Permissions (run as superuser/owner)
GRANT ALL ON SCHEMA public TO myrole;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO myrole;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO myrole;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO myrole;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO myrole;
```

**Postgres date/time types:** `TIMESTAMP` (no timezone), `TIMESTAMPTZ` (with timezone, preferred), `DATE`, `TIME`

**Reserved words to avoid as column names:** `user`, `order`, `table`, `group`, `select`. If you must use one, wrap in double quotes (`"user"`) everywhere — or just pick a different name (`username`).

**New database = re-run grants.** Dropping and recreating a database wipes all permissions.

---

## 15. Debugging Quick Reference

| Symptom | Cause |
|---|---|
| `argument handler must be a function` | Forgot `module.exports = router` or exported wrong thing |
| `[object Promise]` in output | Missing `await` |
| `permission denied for table/schema` | Role needs GRANT permissions |
| `relation "x" does not exist` | Table doesn't exist or connected to wrong database |
| `role "x" does not exist` | Need to `createuser` or `CREATE ROLE` |
| Socket error / no such file | PostgreSQL server not running |
| `Cannot find module` | Wrong path in `require()` or forgot `npm install` |
| Wrong data showing | Check which database you're actually connected to |

**Stack trace rule:** read from the bottom up, find the first line pointing to YOUR file (not `node_modules` or `node:internal`). That's where the bug is. Combine with the error message at the top.

---

## 16. Project Structure

```
myapp/
├── app.js                    # entry point — dotenv FIRST
├── .env                      # secrets (gitignored)
├── .gitignore                # node_modules, .env
├── package.json
├── public/                   # static files (CSS, images)
├── views/                    # EJS templates
│   ├── index.ejs
│   ├── new.ejs
│   └── viewMessage.ejs
├── routes/                   # route definitions
│   └── indexRouter.js
├── controllers/              # request handlers
│   ├── indexController.js
│   └── newPostController.js
└── data/                     # database layer
    ├── pool.js               # pg Pool connection
    ├── queries.js             # SQL query functions
    └── populatedb.js          # seed script
```
