const pool = require("./pool")

exports.getAllMessages = async ()=>{
    const {rows} = await pool.query("SELECT * FROM messages")
    return rows;
}

exports.getMessageFromId = async (id)=>{
    const {rows} = await pool.query("SELECT * FROM messages WHERE id = $1", [id])
    return rows[0];
}

exports.addMessage = async (text,username)=>{
    await pool.query(
        "INSERT INTO messages (text,username, added) VALUES ($1, $2, NOW())",
        [text, username]
    );
}