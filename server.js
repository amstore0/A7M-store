const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
const fs = require("fs");
const bcrypt = require("bcrypt");
const session = require("express-session");
const multer = require("multer");

const User = require("./models/User");
const Product = require("./models/Product");
const Cart = require("./models/Cart");
const Order = require("./models/Order");
const Wishlist = require("./models/Wishlist");

const app = express();

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, "uploads/");
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + "-" + file.originalname);
    }
});

const upload = multer({ storage: storage });

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(session({
    secret: "a7mstore-secret-key",
    resave: false,
    saveUninitialized: false
}));

app.use(express.static(__dirname));

mongoose.connect("mongodb://127.0.0.1:27017/A7M-store")
.then(() => console.log("MongoDB Connected"))
.catch(err => console.log(err));


// حماية الصفحات
function isAuth(req, res, next) {
    if (req.session.user) {
        next();
    } else {
        res.redirect("/");
    }
}


// حماية الأدمن
function isAdmin(req, res, next) {
    if (req.session.user && req.session.isAdmin) {
        next();
    } else {
        res.send("Access denied");
    }
}


// LOGIN PAGE
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "login.html"));
});


// REGISTER PAGE
app.get("/register", (req, res) => {
    res.sendFile(path.join(__dirname, "register.html"));
});


// STORE PAGE
app.get("/store", isAuth, async (req, res) => {
    const user = await User.findById(req.session.user);

    let html = fs.readFileSync(
        path.join(__dirname, "store.html"),
        "utf8"
    );

    html = html.replace("{{EMAIL}}", user.email);

    res.send(html);
});


// LOGIN
app.post("/login", async (req, res) => {
    const { email, password } = req.body;

    try {
        const user = await User.findOne({ email });

        if (!user) {
            return res.send("User not found");
        }

        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.sendFile(
                path.join(__dirname, "wrong-password.html")
            );
        }

        req.session.user = user._id;
        req.session.isAdmin = user.isAdmin;

        res.redirect("/store");

    } catch (err) {
        console.log(err);
        res.send("Error");
    }
});


// REGISTER
app.post("/register", async (req, res) => {
    const { email, password } = req.body;

    try {
        const existingUser = await User.findOne({ email });

        if (existingUser) {
            return res.sendFile(
                path.join(__dirname, "user-exists.html")
            );
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const newUser = new User({
            email,
            password: hashedPassword
        });

        await newUser.save();

        res.redirect("/");

    } catch (err) {
        console.log(err);
        res.send("Error");
    }
});


// USERS
app.get("/users", async (req, res) => {
    const users = await User.find();
    res.json(users);
});


// MAKE ADMINS
app.get("/make-admin", async (req, res) => {
    await User.updateMany(
        {
            email: {
                $in: [
                    "amstore5197@gmail.com",
                    "amjadrabatah334@gmail.com"
                ]
            }
        },
        {
            isAdmin: true
        }
    );

    res.send("Admins added");
});


// ADD DEFAULT PRODUCTS
app.get("/add-products", async (req, res) => {
    await Product.insertMany([
        {
            name: "iPhone 15",
            price: 999,
            image: "iphone.jpg",
            description: "Apple smartphone"
        },
        {
            name: "PlayStation 5",
            price: 699,
            image: "ps5.jpg",
            description: "Gaming console"
        }
    ]);

    res.send("Products Added");
});


// LOGOUT
app.get("/logout", (req, res) => {
    req.session.destroy(() => {
        res.redirect("/");
    });
});


// PRODUCTS PAGE
app.get("/products", isAuth, async (req, res) => {
    const search = req.query.search || "";
    const priceFilter = req.query.price || "";
    const categoryFilter = req.query.category || "";

    let query = {
        $or: [
            {
                name: {
                    $regex: search,
                    $options: "i"
                }
            },
            {
                description: {
                    $regex: search,
                    $options: "i"
                }
            }
        ]
    };

    if (priceFilter === "under100") {
        query.price = { $lt: 100 };
    }

    if (priceFilter === "100to500") {
        query.price = { $gte: 100, $lte: 500 };
    }

    if (priceFilter === "over500") {
        query.price = { $gt: 500 };
    }

    if (categoryFilter) {
        query.category = categoryFilter;
    }

    const products = await Product.find(query);

    let productsHtml = "";

    products.forEach(product => {
        let reviewsHtml = "";

        product.reviews.forEach(review => {
            reviewsHtml += `
                <div class="review-box">
                    ⭐ ${review.rating}/5
                    <p>${review.comment}</p>
                    <small>${review.user}</small>
                </div>
            `;
        });

        let averageRating = 0;

        if (product.reviews.length > 0) {
            const totalRatings = product.reviews.reduce(
                (sum, review) => sum + review.rating,
                0
            );

            averageRating = (
                totalRatings / product.reviews.length
            ).toFixed(1);
        }

        productsHtml += `
            <div class="card">
                <img src="${product.image}" alt="${product.name}">

                <h2>${product.name}</h2>

                <div class="rating-box">
                    ⭐ ${averageRating} / 5
                </div>

                <p>${product.description}</p>

                <div class="price">
                    $${product.price}
                </div>

                <a href="/add-to-cart/${product._id}" class="buy-btn">
                    Add to Cart
                </a>

                <a href="/add-wishlist/${product._id}" class="wishlist-btn">
                    ❤️ Add to Wishlist
                </a>

                <form action="/add-review/${product._id}" method="POST" class="review-form">

                    <input
                        type="text"
                        name="comment"
                        class="review-input"
                        placeholder="Write your review"
                        required
                    >

                    <input
                        type="number"
                        name="rating"
                        class="rating-input"
                        min="1"
                        max="5"
                        placeholder="1-5"
                        required
                    >

                    <button type="submit" class="review-btn">
                        Add Review
                    </button>

                </form>

                ${reviewsHtml}
            </div>
        `;
    });

    let html = fs.readFileSync(
        path.join(__dirname, "products.html"),
        "utf8"
    );

    html = html.replace(
        "{{PRODUCTS}}",
        productsHtml
    );

    res.send(html);
});

app.get("/edit-product/:id", isAdmin, async (req, res) => {
    const product = await Product.findById(req.params.id);

    res.send(`
        <html>
        <head>
            <title>Edit Product</title>
            <style>
                *{
                    margin:0;
                    padding:0;
                    box-sizing:border-box;
                    font-family:Arial,sans-serif;
                }

                body{
                    background:#0b0b0b;
                    color:white;
                    display:flex;
                    justify-content:center;
                    align-items:center;
                    min-height:100vh;
                }

                .box{
                    width:450px;
                    background:rgba(255,255,255,0.05);
                    padding:30px;
                    border-radius:20px;
                    backdrop-filter:blur(15px);
                    box-shadow:0 0 25px rgba(0,255,255,0.15);
                }

                h1{
                    text-align:center;
                    margin-bottom:25px;
                    color:#00ffff;
                    text-shadow:0 0 15px #00ffff;
                }

                input{
                    width:100%;
                    padding:14px;
                    margin-bottom:15px;
                    border:none;
                    border-radius:12px;
                    outline:none;
                    background:#1a1a1a;
                    color:white;
                }

                button{
                    width:100%;
                    padding:14px;
                    border:none;
                    border-radius:12px;
                    background:#00ffff;
                    color:black;
                    font-weight:bold;
                    cursor:pointer;
                    font-size:16px;
                }

                button:hover{
                    opacity:0.9;
                }
            </style>
        </head>

        <body>
            <div class="box">
                <h1>Edit Product</h1>

                <form action="/update-product/${product._id}" method="POST" enctype="multipart/form-data">
                    <input 
                        name="name" 
                        value="${product.name}"
                        placeholder="Product Name"
                    >

                    <input 
                        name="price"
                        value="${product.price}"
                        placeholder="Price"
                    >

                    <input 
                        name="description"
                        value="${product.description}"
                        placeholder="Description"
                    >

                    <input type="file" name="image">

                    <button>Update Product</button>
                </form>
            </div>
        </body>
        </html>
    `);
});

app.post(
    "/update-product/:id",
    isAdmin,
    upload.single("image"),
    async (req, res) => {
        const { name, price, description, category } = req.body;

        const updatedData = {
            name,
            price: Number(price),
            description,
            category
    
        };

        if (req.file) {
            updatedData.image = "uploads/" + req.file.filename;
        }

        await Product.findByIdAndUpdate(
            req.params.id,
            updatedData
        );

        res.redirect("/admin");
    }
);


// DELETE PRODUCT
app.get("/delete-product/:id", isAdmin, async (req, res) => {
    await Product.findByIdAndDelete(req.params.id);

    res.redirect("/admin");
});

app.get("/add-to-cart/:id", isAuth, async (req, res) => {
    await Cart.create({
        userId: req.session.user,
        productId: req.params.id,
        quantity: 1
    });

    res.redirect("/cart");
});

app.get("/cart", isAuth, async (req, res) => {
    const cartItems = await Cart.find({
        userId: req.session.user
    });

    let cartHtml = "";
    let total = 0;

    for (let item of cartItems) {
        const product = await Product.findById(item.productId);

        if (product) {
            total += product.price * item.quantity;

            cartHtml += `
                <div class="card">
                    <img src="${product.image}" alt="${product.name}">
                    <h2>${product.name}</h2>
                    <p>${product.description}</p>
                    <div class="price">$${product.price}</div>
                    <div class="quantity">
    <a href="/decrease-cart/${item._id}">➖</a>
    ${item.quantity}
    <a href="/increase-cart/${item._id}">➕</a>
</div>

                    <a href="/remove-from-cart/${item._id}" 
                    class="remove-btn">
                        Remove
                    </a>
                </div>
            `;
        }
    }

    let html = fs.readFileSync(
        path.join(__dirname, "cart.html"),
        "utf8"
    );

    html = html.replace("{{CART_PRODUCTS}}", cartHtml);
    html = html.replace("{{TOTAL}}", total);

    res.send(html);
});

app.get("/remove-from-cart/:id", isAuth, async (req, res) => {
    await Cart.findByIdAndDelete(req.params.id);

    res.redirect("/cart");
});

app.get("/increase-cart/:id", isAuth, async (req, res) => {
    const item = await Cart.findById(req.params.id);

    item.quantity += 1;

    await item.save();

    res.redirect("/cart");
});

app.get("/decrease-cart/:id", isAuth, async (req, res) => {
    const item = await Cart.findById(req.params.id);

    if (item.quantity > 1) {
        item.quantity -= 1;
        await item.save();
    }

    res.redirect("/cart");
});

app.get("/checkout", isAuth, async (req, res) => {
    const cartItems = await Cart.find({
        userId: req.session.user
    });

    let products = [];
    let total = 0;

    for (let item of cartItems) {
        const product = await Product.findById(item.productId);

        if (product) {
            products.push({
                name: product.name,
                price: product.price,
                quantity: item.quantity
            });

            total += product.price * item.quantity;
        }
    }

    await Order.create({
        userId: req.session.user,
        products,
        total
    });

    await Cart.deleteMany({
        userId: req.session.user
    });

   res.send(`
    <html>
    <head>
        <title>Order Success</title>
        <style>
            *{
                margin:0;
                padding:0;
                box-sizing:border-box;
                font-family:Arial,sans-serif;
            }

            body{
                background:#0b0b0b;
                color:white;
                display:flex;
                justify-content:center;
                align-items:center;
                min-height:100vh;
            }

            .success-box{
                width:500px;
                text-align:center;
                background:rgba(255,255,255,.05);
                padding:40px;
                border-radius:20px;
                backdrop-filter:blur(15px);
                box-shadow:0 0 25px rgba(0,255,255,.15);
            }

            h1{
                color:#00ffff;
                margin-bottom:20px;
                text-shadow:0 0 15px #00ffff;
            }

            p{
                font-size:18px;
                margin-bottom:25px;
            }

            a{
                display:inline-block;
                padding:14px 25px;
                background:#00ffff;
                color:black;
                text-decoration:none;
                border-radius:12px;
                font-weight:bold;
            }
        </style>
    </head>

    <body>
        <div class="success-box">
            <h1>Order Completed</h1>
            <p>Your order has been placed successfully</p>

            <a href="/products">
                Back to Store
            </a>
        </div>
    </body>
    </html>
`);
});

app.get("/orders", isAdmin, async (req, res) => {
    const orders = await Order.find();

    let ordersHtml = "";

    orders.forEach(order => {
        let productsHtml = "";

        order.products.forEach(product => {
            productsHtml += `
                <p>
                    ${product.name} 
                    | Quantity: ${product.quantity} 
                    | Price: $${product.price}
                </p>
            `;
        });

        ordersHtml += `
            <div class="order-card">
                <h2>Order</h2>
                ${productsHtml}
                <h3>Total: $${order.total}</h3>
<h3>Status: ${order.status}</h3>

<a href="/change-status/${order._id}">
    Change Status
</a>
                <hr>
            </div>
        `;
    });

    res.send(`
        <html>
        <head>
            <title>Orders</title>
            <style>
                body{
                    background:#0b0b0b;
                    color:white;
                    font-family:Arial;
                    padding:30px;
                }

                h1{
                    text-align:center;
                    color:#00ffff;
                    margin-bottom:30px;
                }

                .order-card{
                    background:rgba(255,255,255,.05);
                    padding:20px;
                    margin-bottom:20px;
                    border-radius:15px;
                }

                h2,h3{
                    color:#00ffff;
                }
            </style>
        </head>

        <body>
            <h1>Orders Panel</h1>
            ${ordersHtml}
        </body>
        </html>
    `);
});

app.get("/change-status/:id", isAdmin, async (req, res) => {
    const order = await Order.findById(req.params.id);

    if (order.status === "Pending") {
        order.status = "Processing";
    } 
    else if (order.status === "Processing") {
        order.status = "Shipped";
    } 
    else if (order.status === "Shipped") {
        order.status = "Delivered";
    }

    await order.save();

    res.redirect("/orders");
});

app.get("/my-orders", isAuth, async (req, res) => {
    const orders = await Order.find({
        userId: req.session.user
    });

    let ordersHtml = "";

    orders.forEach(order => {
        let productsHtml = "";

        order.products.forEach(product => {
            productsHtml += `
                <p>
                    ${product.name}
                    | Quantity: ${product.quantity}
                    | Price: $${product.price}
                </p>
            `;
        });

        ordersHtml += `
            <div class="order-card">
                <h2>Order</h2>
                ${productsHtml}
                <div class="total">$${order.total}</div>
                <div class="status">${order.status}</div>
            </div>
        `;
    });

    let html = fs.readFileSync(
        path.join(__dirname, "my-orders.html"),
        "utf8"
    );

    html = html.replace("{{ORDERS}}", ordersHtml);

    res.send(html);
});

app.post("/add-review/:id", isAuth, async (req, res) => {
    const { rating, comment } = req.body;

    const user = await User.findById(req.session.user);

    const product = await Product.findById(req.params.id);

    product.reviews.push({
        user: user.email,
        rating: Number(rating),
        comment
    });

    await product.save();

    res.redirect("/products");
});

app.get("/add-wishlist/:id", isAuth, async (req, res) => {
    const exists = await Wishlist.findOne({
        userId: req.session.user,
        productId: req.params.id
    });

    if (!exists) {
        await Wishlist.create({
            userId: req.session.user,
            productId: req.params.id
        });
    }

    res.redirect("/products");
});

app.get("/wishlist", isAuth, async (req, res) => {
    const wishlistItems = await Wishlist.find({
        userId: req.session.user
    });

    let productsHtml = "";

    for (let item of wishlistItems) {
        const product = await Product.findById(item.productId);

        if (product) {
            productsHtml += `
                <div class="card">
                    <img src="${product.image}" alt="${product.name}">
                    <h2>${product.name}</h2>
                    <p>${product.description}</p>
                    <div class="price">$${product.price}</div>
                </div>
            `;
        }
    }

    let html = fs.readFileSync(
        path.join(__dirname, "wishlist.html"),
        "utf8"
    );

    html = html.replace(
        "{{WISHLIST_PRODUCTS}}",
        productsHtml
    );

    res.send(html);
});


const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log("SERVER STARTED");
});