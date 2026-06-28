# Express + EJS Quickstart Notes

Reference notes from building the Mini Message Board. Covers the project structure, the MVC-ish split (routes → controllers → views), and the bugs that bit most often so you can avoid them next time.

---

## 1. Project structure

```
project/
  app.js                  ← entry point: wiring, middleware, mount routers
  package.json
  data/
    messages.js           ← shared in-memory data, exported once
  routes/
    indexRouter.js        ← maps URLs to controller functions
    newRouter.js
    viewMessageRouter.js
  controllers/
    indexController.js     ← does the work: read data, res.render / res.redirect
    newController.js
    newPostController.js
    viewMessageController.js
  views/
    index.ejs             ← templates (res.render looks here)
    new.ejs
    viewMessage.ejs
  public/
    styles.css            ← static assets served at the URL root
```

The flow for any request: **URL → router (matches path) → controller (logic) → view (HTML)**. Routers only route; controllers hold logic and data; views only display.

---

## 2. Setup commands

```bash
npm init -y
npm install express ejs
```

Run with auto-restart on file save:

```bash
node --watch app.js
```

> Note: `--watch` restarts the server on every save. In-memory data resets on every restart — that's expected, not a bug.

---

## 3. app.js — the wiring skeleton

```javascript
const express = require("express");
const app = express();
const path = require("node:path");

// --- middleware (must come BEFORE routes) ---
app.use(express.urlencoded({ extended: true }));        // parses form POST data into req.body
app.use(express.static(path.join(__dirname, "public"))); // serves /public at URL root

// --- view engine ---
app.set("views", path.join(__dirname, "views"));
app.set("view engine", "ejs");

// --- routers ---
const indexRouter = require("./routes/indexRouter");
const newRouter = require("./routes/newRouter");
const viewMessageRouter = require("./routes/viewMessageRouter");

app.use("/", indexRouter);
app.use("/new", newRouter);
app.use("/message", viewMessageRouter);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Listening on port ${PORT}`));
```

Two ordering rules that matter:
- `express.urlencoded` and `express.static` go **before** your route mounts.
- `app.listen` goes **last**.

---

## 4. The mount + route path rule (the #1 gotcha)

The URL a route responds to is **mount prefix (in app.js) + path (inside the router)**. They stack. Put the prefix in one place only.

```javascript
// app.js
app.use("/message", viewMessageRouter);   // prefix = /message

// routes/viewMessageRouter.js
router.get("/:messageId", controller);    // path = /:messageId
// → real URL = /message/:messageId   ✓
```

If you also write `/message` inside the router, it becomes `/message/message/:messageId` and your links 404. **Never repeat the prefix in both halves.**

---

## 5. Router file pattern

```javascript
const express = require("express");
const router = express.Router();          // Router(), NOT express()

const { someController } = require("../controllers/someController");

router.get("/", someController);          // pass by name — no parentheses
router.post("/", someOtherController);    // GET and POST are separate handlers

module.exports = router;
```

- `express.Router()`, not `express()`.
- Pass the controller **by name** (`someController`), never call it (`someController()`).
- GET (visiting a page) and POST (submitting a form) to the same path are two separate handlers.

---

## 6. Controller file pattern

```javascript
const messages = require("../data/messages");

function indexController(req, res) {
  res.render("index", { messages: messages });  // 1st arg = view name, 2nd = data object
}

module.exports = { indexController };
```

- The **keys** in the `res.render` data object are the variable names the template sees. `{ messages: messages }` → template uses `messages`. Mismatch here = "X is not defined" in the view.
- `res.render` is **not** a promise — no need for `async`/`await`.

---

## 7. Shared data module (in-memory)

```javascript
// data/messages.js
const messages = [
  { text: "Hi there!", user: "Amando", added: new Date() },
  { text: "Hello World!", user: "Charles", added: new Date() }
];

module.exports = messages;
```

Because it's an array (an object), every file that `require`s it gets a reference to the **same** array. So a `push` in one controller is visible to all others. This is why the data lives in its own file — it avoids circular requires and keeps one shared source of truth.

> Don't reassign it (`messages = [...]`) — that breaks the shared reference. Pushing into it is fine.

**Circular require trap:** if file A requires file B and B requires A back, Node can hand back a half-built `undefined`. Keeping data in a dependency-free module (like `data/messages.js`) sidesteps this.

---

## 8. Handling form submissions (POST)

The form:

```html
<form method="POST" action="/new">
  <input type="text" name="messageUser">
  <input type="text" name="messageText">
  <button type="submit">Submit</button>
</form>
```

The handler:

```javascript
const messages = require("../data/messages");

function newPostController(req, res) {
  messages.push({
    text: req.body.messageText,   // keyed by the input's `name` attribute
    user: req.body.messageUser,
    added: new Date()
  });
  res.redirect("/");              // send user back to index after submit
}
```

Key chain:
- Input `name="messageText"` → arrives as `req.body.messageText`.
- `express.urlencoded()` middleware is what makes `req.body` exist. Without it, `req.body` is `undefined`.
- End a POST handler with a response — usually `res.redirect("/")` — or the browser hangs.

---

## 9. Reading a URL parameter (the detail page)

Route:

```javascript
router.get("/:messageId", viewMessageController);  // :messageId is a param
```

Controller:

```javascript
function viewMessageController(req, res) {
  const messageId = Number(req.params.messageId);  // URL params are STRINGS — convert
  const message = messages[messageId];

  if (!message) {                                  // guard against bad/missing index
    return res.status(404).send("Message not found");
  }

  res.render("viewMessage", {
    text: message.text,
    user: message.user,
    added: message.added
  });
}
```

- The param **key** (`messageId`) comes from the route definition (`:messageId`); the **value** comes from the URL.
- Everything in `req.params` is a **string** — `Number()` it before using as an array index.
- Always guard against a missing record before reading its properties.

---

## 10. EJS template essentials

```html
<!-- output a value (escaped) -->
<%= someVariable %>

<!-- run JS logic, output nothing (loops, ifs) -->
<% for (let i = 0; i < messages.length; i++) { %>
  <li><%= messages[i].text %></li>
<% } %>

<!-- include a partial and pass it data -->
<%- include('navbar', { links: links }) %>
```

Tag cheat sheet:
- `<%= %>` → prints a value (with HTML escaping). **The `=` is what makes it output.**
- `<% %>` → runs JavaScript, prints nothing (the `{` and `}` of a loop each go in their own tag).
- `<%- %>` → prints **raw/unescaped** HTML (use for `include`, since you don't want the partial's HTML escaped).

Building a dynamic link inside a loop:

```html
<a href="/message/<%= i %>">Open</a>
```

The `<%= i %>` is replaced with the value, so iteration N renders `href="/message/N"`.

**Common slips:**
- `<%= {message} %>` — wrong; the curly braces make it an object literal. Just `<%= message %>`.
- `<% animal %>` — prints nothing; you forgot the `=`. Use `<%= animal %>`.
- A template that loops over `messages` but the controller only passed a single value → "messages is not defined". Match what the controller sends to what the template expects.

---

## 11. Serving CSS / static files

```javascript
// app.js
app.use(express.static(path.join(__dirname, "public")));
```

```html
<!-- in template -->
<link rel="stylesheet" href="/styles.css">
```

The file lives at `public/styles.css`, but the URL is `/styles.css` — the `public` part is **not** in the URL. If styles don't load, check the Network tab in DevTools: a 404 on `styles.css` means `express.static` is missing or the file isn't in `public/`.

A `class="button"` does nothing until a matching CSS rule exists:

```css
.button {
  display: inline-block;
  padding: 6px 12px;
  background-color: #4a90d9;
  color: white;
  text-decoration: none;
  border-radius: 4px;
}
.button:hover { background-color: #357ab8; }
```

A link styled as a button (`<a class="button">`) is the simplest "button that navigates" — a real `<button>` needs a form or JS to go anywhere.

---

## 12. `name` vs `id` on inputs

- `name` → **server-side**. The key the value is sent under; becomes `req.body.<name>`. No `name` = not submitted. This is the one that matters for forms working.
- `id` → **client-side**. Unique on the page; links `<label for="...">` to the input and is used by CSS/JS. Never sent to the server.

---

## 13. require / module.exports / destructuring refresher

```javascript
// PACK — build an object to export
module.exports = { foo, bar };

// UNPACK — destructure specific pieces back out
const { foo } = require("./thing");          // variable `foo` = thing.foo
const { foo: myFoo } = require("./thing");   // rename: variable `myFoo` = thing.foo
```

- Same `{ }` symbol, **opposite jobs** depending on side of `=`: left of `=` unpacks, the export packs.
- Names must match the key exactly — a typo gives `undefined`.
- `module.exports` is **per file**. Each file has exactly one. To export multiple things, put them on one object: `module.exports = { router, messages }`.
- Path strings are relative to the requiring file: `./` = same folder, `../` = up one level. From `controllers/`, the data file is `../data/messages`.
- CommonJS uses `require` / `module.exports`. There is no `export default` (that's ES Modules).

---

## 14. Persistence (what's next)

The `messages` array is **in-memory** — it resets every server restart. That's by design for this project. To persist:
- **Quick hack:** read/write a JSON file on disk (read on startup, write on each push).
- **Proper way:** a database (PostgreSQL is the usual next step in the curriculum).

Don't bolt on persistence for a learning build — the database lesson replaces it properly.

---

## 15. Minimal checklist to start a new Express + EJS app

1. `npm init -y && npm install express ejs`
2. `app.js`: create app, add `urlencoded` + `static` middleware, set view engine, mount routers, `listen`.
3. `data/` for any shared in-memory data (export the array/object).
4. `routes/` — one router per resource; `express.Router()`, pass controllers by name, `module.exports = router`.
5. `controllers/` — `require` data, do logic, `res.render(view, { data })` or `res.redirect()`, export `{ fn }`.
6. `views/` — `.ejs` files; `<%= %>` to output, `<% %>` for logic, `<%- include() %>` for partials.
7. `public/` — CSS/JS/images, linked from the URL root.
8. Watch the mount-path stacking rule and the controller-key ↔ template-variable match.
