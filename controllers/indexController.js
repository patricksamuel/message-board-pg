
const db = require("../data/queries.js")

async function indexController(req,res){
    const allMessages = await db.getAllMessages()
    console.log("FROM DB:", allMessages);
    await res.render("index",{messages:allMessages}); // the app.set views in the app. js do the work to get main views folder
}


module.exports={indexController};