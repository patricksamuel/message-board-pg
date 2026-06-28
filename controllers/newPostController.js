//newPostController.js

const db = require("../data/queries")
const { body, validationResult, matchedData} = require("express-validator")


const alphaErr = "must only contain letters"
const lengthErr = "must be between 1 and 10 characters"

const validateUser = [
  body("messageUser").trim()
    .isAlpha().withMessage(`First name ${alphaErr}`)
    .isLength({ min: 1, max: 10 }).withMessage(`Name ${lengthErr}`),
  body("messageText").trim()
    .isLength({ min: 1, max: 100 }).withMessage(`Message text ${lengthErr}`),

]; // a function to validate the format of user



const newPostController = [
    validateUser,
    async (req,res) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
        return res.status(400).render("new", {
            errors: errors.array(),
        });
        }
        const { messageText,messageUser } = matchedData(req);

        await db.addMessage(messageText,messageText)
        await res.redirect("/")
    }
]


module.exports={newPostController};
