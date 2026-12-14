
import dotenv from "dotenv";
import connectDB from "./config/database.js";
import Product from "./models/products.js";
import Category from "./models/category.js";

dotenv.config();

const seedProducts = async () => {
  try {
   
    await connectDB();

    console.log("Fetching products from DummyJSON...");

  
    const response = await fetch(
      "https://dummyjson.com/products?limit=30&skip=0"
    );

    if (!response.ok) {
      throw new Error("Failed to fetch products from DummyJSON");
    }

    const data = await response.json();

    console.log("Products received:", data.products.length);

    let insertedCount = 0;


    for (const item of data.products) {
  
      const categoryName = item.category
        .split("-")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");

      
      let category = await Category.findOne({
        categoryName: categoryName,
      });

      if (!category) {
        category = await Category.create({
          categoryName: categoryName,
          image: "",
          isActive: true,
        });
      }

     
      let discountPrice = null;

      if (item.discountPercentage > 0) {
        discountPrice = Number(
          (
            item.price *
            (1 - item.discountPercentage / 100)
          ).toFixed(2)
        );
      }

      
      const reviews = (item.reviews || []).map((review) => ({
        name: review.reviewerName,
        email: review.reviewerEmail,
        rating: review.rating,
        comment: review.comment,
        date: new Date(review.date),
      }));

      
      const productData = {
        title: item.title,
        description: item.description,
        category: category._id,
        brand: item.brand || "",
        sku: item.sku,
        warranty: item.warrantyInformation || "",
        price: item.price,
        discountPrice: discountPrice,
        stock: item.stock,
        status: "active",
        images: item.images || [],
        reviews: reviews,
        rating: item.rating || 0,
        numReviews: reviews.length,
      };

      await Product.findOneAndUpdate(
        { sku: item.sku },
        { $set: productData },
        {
          upsert: true,
          new: true,
          runValidators: true,
          setDefaultsOnInsert: true,
        }
      );

      insertedCount++;

      console.log("Processed:", item.title);
    }

  

    console.log("Categories and products saved successfully.");
  } catch (error) {
    console.log("Import failed:", error.message);
  } finally {

    const mongoose = await import("mongoose");
    await mongoose.default.disconnect();
    console.log("Database connection closed.");
  }
};

seedProducts();
