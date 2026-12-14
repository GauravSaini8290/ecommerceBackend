import express from "express"
import Product from "../models/products.js"
import upload from "../middleware/multer.js"
import Category from "../models/category.js"
import getAuth from "../middleware/getAuth.js"
import Order from "../models/orderModel.js"
import mongoose from "mongoose";

const productRouter = express.Router()

productRouter.get("/getAllProducts", async (req, res, next) => {
  try {
    const products = await Product.find({ isDeleted: { $ne: true }, })
      .populate("category", "categoryName isActive")


    return res.status(200).json({
      success: true,
      message: "All products fetched successfully",
      totalProducts: products.length,
      products,
    });

  } catch (error) {
    next(error)
  }
});

productRouter.get("/search", async (req, res, next) => {
  try {
    const { title } = req.query;

    if (!title?.trim()) {
      return res.status(200).json({
        message: "Please enter product title",
        products: [],
      });
    }

    const products = await Product.find({
      isDeleted: { $ne: true },
      title: {
        $regex: title.trim(),
        $options: "i",
      },
    });

    res.status(200).json({
      message: "Search products",
      products,
    });

  } catch (error) {
    next(error)
  }
});

productRouter.get("/productDetail/:id", async (req, res, next) => {
  try {
    const id = req.params.id

    const product = await Product.findOne({ _id: id, isDeleted: { $ne: true } }).populate("category", "categoryName")
    if (!product) {
      return res.status(404).json({
        message: "Product not found"
      });
    }
    res.status(200).json({
      message: "product found",
      product
    })
  } catch (error) {
    next(error)
  }


})

productRouter.post("/addProduct", getAuth, async (req, res, next) => {
  try {
    // Admin check
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Access denied. Admin only."
      });
    }

    // Admin hai, ab files upload karo
    await new Promise((resolve, reject) => {
      upload.fields([
        { name: "image", maxCount: 1 },
        { name: "images", maxCount: 5 }
      ])(req, res, (err) => (err ? reject(err) : resolve()));
    });

    const {
      title,
      description,
      category,
      brand,
      sku,
      warranty,
      price,
      discountPrice,
      stock,
      status
    } = req.body;

    // Check required fields
    if (!title || !description || !category || !sku || !price || stock === undefined) {
      return res.status(400).json({
        message: "Please provide all required fields"
      });
    }

    // Check category
    const categoryExists = await Category.findById(category);
    if (!categoryExists) {
      return res.status(404).json({
        message: "Category not found"
      });
    }

    // Check duplicate SKU
    const skuExists = await Product.findOne({ sku });
    if (skuExists) {
      return res.status(409).json({
        message: "Product with this SKU already exists"
      });
    }

    // Get image URLs from Cloudinary
    const images = [
      ...(req.files?.image || []),
      ...(req.files?.images || [])
    ].map((file) => file.path);

    // Create product
    const product = await Product.create({
      title,
      description,
      category,
      brand,
      sku,
      warranty,
      price,
      discountPrice: discountPrice || null,
      stock,
      status,
      images
    });

    res.status(201).json({
      message: "Product added successfully",
      product
    });

  } catch (error) {
    next(error);
  }
});

productRouter.get("/category", getAuth, async (req, res, next) => {
  try {
    // Admin check
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Access denied. Admin only."
      });
    }
    const categories = await Category.find().sort({
      createdAt: -1,
    });

    return res.status(200).json({
      success: true,
      categories,
    });

  } catch (error) {
    next(error)
  }
})

productRouter.post("/createCategory", getAuth, async (req, res, next) => {
  try {
    // Admin check
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Access denied. Admin only."
      });
    }
    const { categoryName } = req.body
    if (!categoryName) {
      return res.status(404).json({
        message: "category not found"
      })
    }
    const duplicateCategory = await Category.findOne({
      categoryName: {
        $regex: `^${categoryName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        $options: "i",
      },
    });
    if (duplicateCategory) {
      return res.status(409).json({
        message: "category already exists"
      })
    }
    await Category.create({
      categoryName: categoryName
    })
    res.status(201).json({
      message: "category created"
    })
  } catch (error) {
    next(error)
  }


})

productRouter.delete("/deleteCategory/:id", getAuth, async (req, res, next) => {
  try {
    // Admin check
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Access denied. Admin only."
      });
    }
    const { id } = req.params;

    const category = await Category.findByIdAndDelete(id);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Category deleted successfully",
      data: category,
    });

  } catch (error) {
    next(error);
  }
});

//admin product Router( pagination ) 

productRouter.get("/getAllAdminProducts", getAuth, async (req, res, next) => {
  try {
    // Admin check
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Access denied. Admin only."
      });
    }
    // Get page and limit from query parameters
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(
      100,
      Math.max(1, parseInt(req.query.limit) || 10)
    );

    // Calculate skip
    const skip = (page - 1) * limit;

    // Get total products count
    const totalProducts = await Product.countDocuments();
    console.log(totalProducts)
    // Fetch paginated products
    const products = await Product.find({ isDeleted: { $ne: true } })
      .populate("category", "categoryName isActive")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    // Calculate total pages
    const totalPages = Math.ceil(totalProducts / limit);

    return res.status(200).json({
      success: true,
      message: "All products fetched successfully",

      pagination: {
        totalProducts,
        totalPages,
        currentPage: page,
        limit,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },

      products,
    });

  } catch (error) {
    next(error);
  }
});

productRouter.get("/my-orders", getAuth, async (req, res, next) => {
  try {

    const orders = await Order.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .populate("products.product", "images");

    return res.status(200).json({
      success: true,
      count: orders.length,
      orders,
    });
  } catch (error) {
    next(error);
  }
});

productRouter.post("/createOrder", getAuth, async (req, res, next) => {
  try {
    const { products } = req.body;

    if (!products || !Array.isArray(products) || products.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Products are required",
      });
    }

    let orderProducts = [];
    let totalAmount = 0;

    for (const item of products) {
      const { product, quantity } = item;

      if (!mongoose.Types.ObjectId.isValid(product)) {
        return res.status(400).json({
          success: false,
          message: "Invalid product ID",
        });
      }

      if (!Number.isInteger(quantity) || quantity < 1) {
        return res.status(400).json({
          success: false,
          message: "Invalid product quantity",
        });
      }

      const productData = await Product.findOne({
        _id: product,
        isDeleted: { $ne: true },
      });

      if (!productData || productData.status !== "active") {
        return res.status(404).json({
          success: false,
          message: "Product not found or unavailable",
        });
      }

      if (productData.stock < quantity) {
        return res.status(400).json({
          success: false,
          message: `${productData.title} is out of stock`,
        });
      }

      const price = productData.discountPrice ?? productData.price;
      const total = price * quantity;

      totalAmount += total;

      orderProducts.push({
        product: productData._id,
        title: productData.title,
        quantity,
        price,
        total,
      });
    }

    const order = await Order.create({
      user: req.user._id,
      products: orderProducts,
      totalAmount,
    });

    return res.status(201).json({
      success: true,
      message: "Order created successfully",
      order,
    });

  } catch (error) {
    next(error);
  }
});

productRouter.delete("/deleteProduct/:id", getAuth, async (req, res, next) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Access denied. Admin only."
      });
    }
    const { id } = req.params;

    // 1. Validate Product ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    // 2. Find and Soft Delete Product
    const product = await Product.findOneAndUpdate(
      {
        _id: id,
        isDeleted: { $ne: true },
      },
      {
        $set: { isDeleted: true },
      },
      { returnDocument: "after" }
    );

    // 3. Check Product Exists
    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found or already deleted",
      });
    }

    // 4. Success Response
    return res.status(200).json({
      success: true,
      message: "Product deleted successfully",
    });

  } catch (error) {
    next(error);
  }
});

// Wishlist true karne ke liye API (using params for product id)
productRouter.patch("/addToWishlist/:id", async (req, res, next) => {
  try {
    const { id } = req.params;

    // 1. Validate Product ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    // 2. Find and update product whisList to true
    const product = await Product.findOneAndUpdate(
      {
        _id: id,
        isDeleted: { $ne: true },
      },
      {
        $set: { whisList: true },
      },
      { returnDocument: "after" }
    );

    // 3. Check if product exists
    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    // 4. Success Response
    return res.status(200).json({
      success: true,
      message: "Product added to wishlist successfully",
      product,
    });
  } catch (error) {
    next(error);
  }
});

// Remove from Wishlist API (Set whisList to false)
productRouter.patch("/removeFromWishlist/:id", async (req, res, next) => {
  try {
    const { id } = req.params;

    // 1. Validate Product ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    // 2. Find and update product whisList to false
    const product = await Product.findOneAndUpdate(
      {
        _id: id,
        isDeleted: { $ne: true },
      },
      {
        $set: { whisList: false },
      },
      { returnDocument: "after" }
    );

    // 3. Check if product exists
    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    // 4. Success Response
    return res.status(200).json({
      success: true,
      message: "Product removed from wishlist successfully",
      product,
    });
  } catch (error) {
    next(error);
  }
});
// Get total count and documents where whisList is true
productRouter.get("/getWishlistProducts", async (req, res, next) => {
  try {
    const products = await Product.find({
      whisList: true,
      isDeleted: { $ne: true },
    }).populate("category", "categoryName isActive");
    return res.status(200).json({
      success: true,
      message: "Wishlist products fetched successfully",
      totalWishlist: products.length,
      products,
    });
  } catch (error) {
    next(error);
  }
});

// productRouter.get("/sortProduct", async (req, res, next) => {
//   try {
//     const { category, sortCategory } = req.query;
//     const selectedCategory = category || sortCategory;

//     // Filter for active products
//     const filter = { isDeleted: { $ne: true } };

//     // Agar frontend se koi category select hui hai
//     if (selectedCategory && selectedCategory.trim() !== "" && selectedCategory !== "select Category") {
//       // Check karo categoryName se ya ObjectId se Category exist karti hai
//       let categoryDoc = null;

//       if (mongoose.Types.ObjectId.isValid(selectedCategory)) {
//         categoryDoc = await Category.findById(selectedCategory);
//       } else {
//         categoryDoc = await Category.findOne({
//           categoryName: selectedCategory
//         });
//       }

//       // Agar category database me mili
//       if (categoryDoc) {
//         filter.category = categoryDoc._id;
//       } else {
//         // Agar aisi category exist nahi karti
//         return res.status(200).json({
//           success: true,
//           totalProducts: 0,
//           products: [],
//           message: "No products found for this category",
//         });
//       }
//     }

//     // Products fetch karo
//     const products = await Product.find(filter)
//       .populate("category", "categoryName")
//       .sort({ createdAt: -1 });
//     // console.log(products)
//     return res.status(200).json({
//       success: true,
//       message: "Products fetched successfully",
//       totalProducts: products.length,
//       products,
//     });
//   } catch (error) {
//     next(error);
//   }
// });

productRouter.get("/deletedProducts", getAuth, async (req, res, next) => {
  try {
    if (!req.user || req.user.role !== "admin") {
      return res.status(403).json({
        message: "Access denied. Admin only."
      });
    }
    const deletedProduct = await Product.find({ isDeleted: true })

    return res.status(200).json({
      success: true,
      message: "Deleted products fetched successfully",
      totalDeletedProducts: deletedProduct.length,
      deletedProduct,
    });

  } catch (error) {
    next(error)
  }
})

productRouter.patch("/restoreProducts/:id", getAuth, async (req, res, next) => {
  try {
    // Admin check
    if (!req.user || req.user.role !== "admin") {
      return res.status(403).json({
        message: "Access denied. Admin only."
      });
    }

    const { id } = req.params;

    // Restore product
    const product = await Product.findByIdAndUpdate(
      id,
      { isDeleted: false },
      { new: true }
    );

    // Check product exists
    if (!product) {
      return res.status(404).json({
        message: "Product not found"
      });
    }

    res.status(200).json({
      success: true,
      message: "Product restored successfully",
      product
    });

  } catch (error) {
    next(error);
  }
});
export default productRouter;





