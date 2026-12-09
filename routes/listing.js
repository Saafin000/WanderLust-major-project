const express=require("express");
const router=express.Router();
const wrapAsync=require("../utils/wrapAsync.js");
const Listing = require("../models/listing.js");
const { isLoggedIn ,isOwner,validateListing} = require("../middleware.js");
const multer=require("multer");
const {storage}=require("../cloudConfig.js");
const upload = multer({ storage });

function handleImageUpload(redirectFallback) {
    const uploadMiddleware = upload.array("listing[image]", 5);
    return (req, res, next) => {
        uploadMiddleware(req, res, (err) => {
            if (err) {
                console.error("Image upload failed:", err.message);
                req.flash("error", "Unable to upload images right now. Please check your internet connection and try again.");
                const target = typeof redirectFallback === "function" ? redirectFallback(req) : redirectFallback;
                return res.redirect(target);
            }
            next();
        });
    };
}

const listingController=require("../controllers/listings.js");


router
    .route("/")
    .get(wrapAsync(listingController.index))
    .post(isLoggedIn, handleImageUpload("/listings/new"), validateListing, wrapAsync(listingController.createListing))


//New Route
router.get("/new",isLoggedIn,listingController.renderNewForm);


router.route("/:id")
    .get(wrapAsync(listingController.showListing))
    .put(isLoggedIn, isOwner, handleImageUpload((req) => `/listings/${req.params.id}/edit`), validateListing, wrapAsync(listingController.updateListing))
    .delete(isLoggedIn,isOwner,wrapAsync(listingController.destroyListing));


//Edit Route
router.get("/:id/edit",isLoggedIn,isOwner,wrapAsync(listingController.renderEditForm));


module.exports=router;