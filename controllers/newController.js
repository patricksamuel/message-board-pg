// newController.js

async function newController(req,res){
    await res.render("new",{}); // the app.set views in the app. js do the work to get main views folder
}

module.exports={newController};