const mongoose = require("mongoose");
const Schema = mongoose.Schema;
const passportLocalMongoose=require("passport-local-mongoose");


const userSchema = new Schema({
    email: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
    },
    isVerified: {
        type: Boolean,
    },
    otpHash: String,
    otpExpires: Date,
    otpAttempts: {
        type: Number,
        default: 0,
    },
    otpLastSentAt: Date,
    otpResendCount: {
        type: Number,
        default: 0,
    },
    resetTokenHash: String,
    resetTokenExpires: Date,
    welcomeEmailSent: {
        type: Boolean,
        default: false,
    },
});

userSchema.plugin(passportLocalMongoose);

module.exports=mongoose.model("User",userSchema);