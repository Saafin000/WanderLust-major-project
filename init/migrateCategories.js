if (process.env.NODE_ENV !== "production") {
    require("dotenv").config();
}

const mongoose = require("mongoose");
const Listing = require("../models/listing.js");

const MONGO_URL = process.env.ATLASDB_URL || "mongodb://127.0.0.1:27017/wanderlust";

function inferCategory(listing) {
    const text = `${listing.title || ""} ${listing.description || ""} ${listing.location || ""}`.toLowerCase();

    if (text.includes("castle")) return "Castles";
    if (text.includes("pool")) return "Amazing pools";
    if (text.includes("ski") || text.includes("arctic") || text.includes("snow")) return "Arctic";
    if (text.includes("mountain") || text.includes("alps") || text.includes("rockies")) return "Mountains";
    if (text.includes("camp") || text.includes("treehouse") || text.includes("safari")) return "Camping";
    if (text.includes("farm") || text.includes("cotswolds")) return "Farms";
    if (text.includes("dome") || text.includes("igloo")) return "Domes";
    if (text.includes("boat") || text.includes("island") || text.includes("overwater")) return "Boats";
    if (
        text.includes("new york") ||
        text.includes("tokyo") ||
        text.includes("florence") ||
        text.includes("amsterdam") ||
        text.includes("boston") ||
        text.includes("miami") ||
        text.includes("los angeles")
    ) {
        return "Iconic cities";
    }
    if (text.includes("loft") || text.includes("apartment") || text.includes("cottage") || text.includes("condo") || text.includes("room")) {
        return "Rooms";
    }

    return null;
}

async function migrateCategories() {
    await mongoose.connect(MONGO_URL);
    console.log("Connected to DB for non-destructive category migration.");

    const listings = await Listing.find({});
    let scanned = listings.length;
    let updated = 0;
    let uncategorized = 0;

    const bulkOps = [];

    for (const listing of listings) {
        if (listing.category && listing.category.trim() !== "") {
            continue;
        }

        const matchedCategory = inferCategory(listing);
        if (matchedCategory) {
            bulkOps.push({
                updateOne: {
                    filter: { _id: listing._id, $or: [{ category: { $exists: false } }, { category: null }, { category: "" }] },
                    update: { $set: { category: matchedCategory } },
                },
            });
            updated++;
        } else {
            uncategorized++;
        }
    }

    if (bulkOps.length > 0) {
        await Listing.bulkWrite(bulkOps);
    }

    console.log(`Migration complete. Scanned: ${scanned}, Updated: ${updated}, Left uncategorized: ${uncategorized}`);
    await mongoose.connection.close();
}

migrateCategories().catch((err) => {
    console.error("Migration failed:", err);
    mongoose.connection.close();
});
