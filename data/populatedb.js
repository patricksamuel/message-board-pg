#! /usr/bin/env node

const { Client } = require("pg");
require("dotenv").config();

const SQL = `
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  TEXT VARCHAR (255),
  username VARCHAR ( 255 ),
  added TIMESTAMP NOT NULL
  
);

INSERT INTO messages (text, username, added) 
VALUES
  ('Hi ther','Bryan', NOW()),
  ('Hello','Amanda', NOW()),
  ('Yikes','Denny', NOW())
`;

async function main() {
  console.log("seeding...");
  const client = new Client({
// ← take the connection string from the command line
  connectionString: process.argv[2] || `postgresql://${process.env.DBUSERNAME}:${process.env.DBPASSWORD}@localhost:5432/top_messages`,

});
  await client.connect();
  await client.query(SQL);
  await client.end();
  console.log("done");
}

main();
