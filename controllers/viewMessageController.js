// viewMessageController.js


const db = require("../data/queries.js")


async function viewMessageController(req,res){
    const messageId = Number(req.params.messageId)
    const message = await db.getMessageFromId(messageId)
    if (!message){
        return res.status(404).send("Message not found")
    }
    const text = message.text
    const user = message.username
    const added = message.added
    await res.render("viewMessageView",{text:text, user:user, added:added}); // 
}

module.exports={viewMessageController};

