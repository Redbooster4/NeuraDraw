const mongoose = require("mongoose")

const userSchema = new mongoose.Schema({
    username: {
        type: String, 
        required: [true, "Username is required"],
        unique: [true, "Username must be unique"]
    },
    email: {
        type: String, 
        required: [true, "Email is required"],
        unique: [true, "Email must be unique"],
        trim: true,
        lowercase: true
    },
    password: {
        type: String, 
        required: [true, "Password is required"]
    },
});
const userModel = mongoose.model("user", userSchema);

module.exports = userModel;
