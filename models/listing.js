const mongoose = require("mongoose");
const review = require("./review");
const { listingSchema } = require("../schema");
const Schema = mongoose.Schema;
const Review=require("./review.js");
const { required } = require("joi");

const ListingSchema = new Schema({
    title: {
        type: String,
        required: true,
    },
    description: {
        type: String,
    },
    image: {
      url:String,
      filename:String,
  },
    images: [
      {
        url: String,
        filename: String,
      },
    ],
    price: {
        type: Number,
    },
    location: {
        type: String,
    },
    country: {
        type: String,
    },
    reviews:[
      {
        type:Schema.Types.ObjectId,
        ref:"Review",
      },
    ],
    owner:{
      type:Schema.Types.ObjectId,
      ref:"User",
    },

    geometry:{
      type:{
        type:String,
        enum:['Point'],
        required:true
      },
      coordinates:{
        type:[Number],
        required:true
      },
    },

    category:{
      type:String,
      enum:["Rooms","Iconic cities","Mountains","Castles","Amazing pools","Camping","Farms","Arctic","Domes","Boats"],
    },
    isTrending:{
      type:Boolean,
      default:false,
    },

});

ListingSchema.post("findOneAndDelete",async(listing)=>{
  if(listing){
    await Review.deleteMany({_id:{$in:listing.reviews}});
  }
});

const Listing = mongoose.model("Listing", ListingSchema);
module.exports = Listing;