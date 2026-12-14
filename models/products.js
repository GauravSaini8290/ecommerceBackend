
import mongoose from "mongoose";
import Category from "./category.js";

const productSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      lowercase: true
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: Category.modelName,
      required: true,
    },

    brand: {
      type: String,
      trim: true,
      default: "",
    },

    sku: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },

    warranty: {
      type: String,
      default: "",
    },

    price: {
      type: Number,
      required: true,
      min: 0,
    },

    discountPrice: {
      type: Number,
      min: 0,
      default: null,
    },

    stock: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    status: {
      type: String,
      enum: ["active", "inactive", "draft"],
      default: "active",
    },

    images: {
      type: [String],
      default: [],
    },

    reviews: [
      {
        type: mongoose.Schema.Types.ObjectId
      },
    ],

    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },

    numReviews: {
      type: Number,
      default: 0,
      min: 0,
    },

    isDeleted: {
      type: Boolean,
      default: false,
    },

    whisList: {
      type: Boolean,
      default: false,
    }

  },
  {
    timestamps: true,
  }
);


productSchema.virtual("isAvailable").get(function () {
  return this.stock > 0;
});

const Product = mongoose.model("Product", productSchema);

export default Product;
