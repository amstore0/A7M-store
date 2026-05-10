const mongoose = require("mongoose");

 const productSchema = new mongoose.Schema({
    name: String,
    price: Number,
    image: String,
    description: String,
    category: String,

    reviews: [
        {
            user: String,
            rating: Number,
            comment: String
        }
    ]
});


module.exports = mongoose.model("Product", productSchema);