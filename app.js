// app.js
require("dotenv").config();   // ← must be FIRST
const express = require("express");
const app = express();
const path = require("node:path");
app.use(express.static(path.join(__dirname, "public")));
app.use(express.urlencoded({ extended: true }));


const newRouter = require("./routes/newRouter");
const indexRouter = require("./routes/indexRouter");
const viewMessageRouter = require("./routes/viewMessageRouter");



const PORT = process.env.PORT || 3000;




app.set("views", path.join(__dirname, "views")); // rmmber the include path willbe alays form views
app.set("view engine", "ejs");



app.use("/", indexRouter);
app.use("/new", newRouter);
app.use("/message", viewMessageRouter);

app.listen(PORT, () => console.log(`Listening on port ${PORT}`));