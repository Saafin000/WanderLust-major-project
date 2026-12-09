const Listing = require("../models/listing");
const mbxGeocoding = require('@mapbox/mapbox-sdk/services/geocoding');
const mapToken = process.env.MAP_TOKEN;
const geocodingClient = mbxGeocoding({ accessToken: mapToken });


const VALID_CATEGORIES = [
    "Rooms",
    "Iconic cities",
    "Mountains",
    "Castles",
    "Amazing pools",
    "Camping",
    "Farms",
    "Arctic",
    "Domes",
    "Boats",
];

function escapeRegex(text) {
    return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&");
}

module.exports.index = async (req, res) => {
    const { category, q } = req.query;
    let filter = {};
    let selectedCategory = "All";

    if (category === "Trending") {
        filter.isTrending = true;
        selectedCategory = "Trending";
    } else if (category && VALID_CATEGORIES.includes(category)) {
        filter.category = category;
        selectedCategory = category;
    }

    const searchQuery = (q || "").trim();
    if (searchQuery) {
        const regex = new RegExp(escapeRegex(searchQuery), "i");
        filter.$or = [
            { title: regex },
            { location: regex },
            { country: regex },
        ];
    }

    const allListings = await Listing.find(filter);
    res.render("./listings/index.ejs", { allListings, selectedCategory, searchQuery });
}

module.exports.renderNewForm = (req, res) => {
    res.render("listings/new.ejs");
}

module.exports.showListing = async (req, res) => {
    let { id } = req.params;
    const listing = await Listing.findById(id).populate({ path: "reviews", populate: { path: "author" } }).populate("owner");
    if (!listing) {
        req.flash("error", "Listing you requested for does not exist!");
        return res.redirect("/listings");
    }
    console.log(listing);
    res.render("listings/show.ejs", { listing });

}

module.exports.createListing = async (req, res, next) => {
    if (!req.files || req.files.length === 0) {
        req.flash("error", "Please upload at least one listing image.");
        return res.redirect("/listings/new");
    }

    let geometry = { type: "Point", coordinates: [0, 0] };
    try {
        let response = await geocodingClient.forwardGeocode({
            query: req.body.listing.location,
            limit: 1
        }).send();

        if (!response.body.features || response.body.features.length === 0) {
            req.flash("error", "Could not find that location. Please enter a valid city or place.");
            return res.redirect("/listings/new");
        }
        geometry = response.body.features[0].geometry;
    } catch (geoErr) {
        console.warn("Geocoding unavailable during create:", geoErr.message);
    }

    const uploadedImages = req.files.map((f) => ({ url: f.path, filename: f.filename }));

    const listingData = {
        ...req.body.listing,
        isTrending: Boolean(req.body.listing.isTrending),
    };
    if (!listingData.category) {
        delete listingData.category;
    }

    const newListing = new Listing(listingData);
    newListing.owner = req.user._id;
    newListing.image = uploadedImages[0];
    newListing.images = uploadedImages;

    newListing.geometry = geometry;

    let savedListing=await newListing.save();
    console.log(savedListing);
    req.flash("success", "New Listing Created!");
    res.redirect("/listings");
}

module.exports.renderEditForm = async (req, res) => {
    let { id } = req.params;
    const listing = await Listing.findById(id);
    if (!listing) {
        req.flash("error", "Listing you requested for does not exist!");
        return res.redirect("/listings");
    }

    let originalImageUrl = listing.image.url;
    originalImageUrl = originalImageUrl.replace("/upload", "/upload/w_250");

    res.render("listings/edit.ejs", { listing, originalImageUrl });
}


module.exports.updateListing = async (req, res) => {
    let { id } = req.params;
    const updateData = {
        ...req.body.listing,
        isTrending: Boolean(req.body.listing.isTrending),
    };
    let updateOp = updateData;
    if (!updateData.category) {
        delete updateData.category;
        updateOp = { ...updateData, $unset: { category: 1 } };
    }

    let listing = await Listing.findByIdAndUpdate(id, updateOp, { new: true });

    if (!listing) {
        req.flash("error", "Listing you requested for does not exist!");
        return res.redirect("/listings");
    }

    if (req.body.listing && req.body.listing.location) {
        try {
            let response = await geocodingClient.forwardGeocode({
                query: req.body.listing.location,
                limit: 1
            }).send();
            if (response.body.features && response.body.features.length > 0) {
                listing.geometry = response.body.features[0].geometry;
            }
        } catch (geoErr) {
            console.warn("Geocoding unavailable during update:", geoErr.message);
        }
    }

    if (req.files && req.files.length > 0) {
        const uploadedImages = req.files.map((f) => ({ url: f.path, filename: f.filename }));
        const existingImages = (listing.images && listing.images.length > 0)
            ? listing.images
            : (listing.image && listing.image.url ? [listing.image] : []);
        listing.images = [...existingImages, ...uploadedImages];
        if (!listing.image || !listing.image.url) {
            listing.image = uploadedImages[0];
        }
    }

    await listing.save();
    req.flash("success", "Listing Updated!");
    res.redirect(`/listings/${id}`);
}

module.exports.destroyListing = async (req, res) => {
    let { id } = req.params;
    let deletedListing = await Listing.findByIdAndDelete(id);
    console.log(deletedListing);
    req.flash("success", "Listing Deleted!");
    res.redirect("/listings");
}