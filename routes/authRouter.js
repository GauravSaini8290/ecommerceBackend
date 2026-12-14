import express from "express"
import mongoose from "mongoose"
import User from "../models/users.js"
import bcrypt from "bcrypt"
import jwt from "jsonwebtoken"
import getAuth from "../middleware/getAuth.js"
import loginLimiter from "../middleware/rateLimiter.js"
import Product from "../models/products.js"
import AdminOtp from "../models/adminOtp.js"
import { sendOtpEmail } from "../config/mail.js"
import crypto from "crypto"

export const authRouter = express.Router()


const isProductAvailable = (product) =>
  !!product &&
  product.isDeleted !== true &&
  (!product.status || String(product.status).toLowerCase() === "active")

const sendError = (res, status, message) =>
  res.status(status).json({ success: false, message })

// Cross-site requests (e.g., Netlify -> Render) require SameSite=None + Secure over HTTPS
const isHttpsRequest = (req) =>
  Boolean(req?.secure) ||
  req?.headers?.["x-forwarded-proto"] === "https" ||
  process.env.NODE_ENV === "production" ||
  process.env.RENDER === "true"

const getCookieOptions = (req, overrides = {}) => {
  const isHttps = isHttpsRequest(req)
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? "none" : "lax",
    ...overrides,
  }
}

authRouter.post("/signUp", async (req, res, next) => {
  try {
    const { fullName, email, password } = req.body
    if (!fullName || !email || !password) {
      return res.status(400).json({ message: "all feilds are required" })
    }

    const findUser = await User.findOne({ email: email })
    if (findUser) {
      return res.status(400).json({ message: "user already present" })
    }

    const passwordHash = await bcrypt.hash(password, 10)
    const user = await User.create({
      fullName: fullName,
      email: email,
      password: passwordHash,
      role: "user",
    })

    res.status(201).json({
      message: "user created....",
      data: {
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      },
    })
  } catch (error) {
    next(error)
  }
})

authRouter.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body

    if (!email || !password) {
      return res.status(404).json({ message: "all feilds are required" })
    }

    const user = await User.findOne({ email: email })
    if (!user) {
      return res.status(404).json({ message: "invalid creadentials" })
    }

    const passwordMatch = await bcrypt.compare(password, user.password)
    if (!passwordMatch) {
      return res.status(404).json({ message: "invalid creadentials" })
    }

    if (user.role === "admin") {
      return res.status(403).json({
        success: false,
        message: "Admin accounts must log in via Admin Login with OTP verification (/auth/admin/login)",
      })
    }

    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    )

    res.cookie("token", token, getCookieOptions(req, {
      maxAge: 7 * 24 * 60 * 60 * 1000,
    }, {
      httpOnly: true,
      secure: true,
      sameSite: "none"
    }))

    res.status(200).json({
      message: "Login.....",
      token,
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      },
    })
  } catch (error) {
    next(error)
  }
})

// ==================== ADMIN AUTHENTICATION WITH OTP ====================

// 1. Admin Login - Step 1: Validate credentials and send OTP

const handleAdminLogin = async (req, res, next) => {
  try {
    const { email, password } = req.body

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      })
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() })
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid credentials",
      })
    }

    if (user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Access denied. Only admins can log in through this portal.",
      })
    }

    const isPasswordValid = await bcrypt.compare(password, user.password)
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid credentials",
      })
    }

    // Generate cryptographically secure 6-digit OTP
    const otp = crypto.randomInt(100000, 1000000).toString()
    const hashedOtp = await bcrypt.hash(otp, 10)
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000) // 5 minutes validity

    // Upsert OTP record for this admin
    await AdminOtp.findOneAndUpdate(
      { userId: user._id },
      {
        otp: hashedOtp,
        expiresAt,
        attempts: 0,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    )

    // Send OTP via Email
    try {
      await sendOtpEmail(user.email, otp)
    } catch (emailError) {
      console.error("Failed to send admin OTP email:", emailError)
      return res.status(500).json({
        success: false,
        message: "Failed to send OTP email. Please verify mail configuration.",
      })
    }

    return res.status(200).json({
      success: true,
      message: "OTP sent successfully to your registered email address.",
      userId: user._id,
      email: user.email,
    })
  } catch (error) {
    next(error)
  }
}

authRouter.post("/admin/login", loginLimiter, handleAdminLogin)
authRouter.post("/admin-login", loginLimiter, handleAdminLogin)

// 2. Admin Verify OTP - Step 2: Validate OTP and issue authentication cookie & token
const handleAdminVerifyOtp = async (req, res, next) => {
  try {
    const { email, userId, otp } = req.body

    if ((!email && !userId) || !otp) {
      return res.status(400).json({
        success: false,
        message: "Email or userId, and OTP are required",
      })
    }

    const cleanOtp = String(otp).trim()
    if (cleanOtp.length !== 6) {
      return res.status(400).json({
        success: false,
        message: "OTP must be a 6-digit code",
      })
    }

    let user
    if (userId) {
      if (!mongoose.isValidObjectId(userId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid user ID format",
        })
      }
      user = await User.findById(userId)
    } else {
      user = await User.findOne({ email: email.toLowerCase().trim() })
    }

    if (!user || user.role !== "admin") {
      return res.status(404).json({
        success: false,
        message: "Admin account not found",
      })
    }

    const otpRecord = await AdminOtp.findOne({ userId: user._id })
    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        message: "No active OTP request found or OTP expired. Please request a new OTP.",
      })
    }

    // Check expiration
    if (new Date() > otpRecord.expiresAt) {
      await AdminOtp.deleteOne({ _id: otpRecord._id })
      return res.status(400).json({
        success: false,
        message: "OTP has expired. Please request a new OTP.",
      })
    }

    // Check maximum attempts limit (max 5)
    if (otpRecord.attempts >= 5) {
      await AdminOtp.deleteOne({ _id: otpRecord._id })
      return res.status(400).json({
        success: false,
        message: "Maximum OTP attempts exceeded. Please request a new OTP.",
      })
    }

    const isMatch = await bcrypt.compare(cleanOtp, otpRecord.otp)
    if (!isMatch) {
      await AdminOtp.updateOne(
        { _id: otpRecord._id },
        { $inc: { attempts: 1 } }
      )
      const remainingAttempts = 4 - otpRecord.attempts
      return res.status(400).json({
        success: false,
        message:
          remainingAttempts > 0
            ? `Invalid OTP. You have ${remainingAttempts} attempt(s) remaining.`
            : "Invalid OTP. Maximum attempts reached. Please request a new OTP.",
      })
    }

    // OTP is valid - remove used OTP record
    await AdminOtp.deleteOne({ _id: otpRecord._id })

    // Generate JWT token
    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    )

    res.cookie("token", token, getCookieOptions(req, {
      maxAge: 7 * 24 * 60 * 60 * 1000,
    }))

    return res.status(200).json({
      success: true,
      message: "Admin login successful",
      token,
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      },
    })
  } catch (error) {
    next(error)
  }
}

authRouter.post("/admin/verify-otp", loginLimiter, handleAdminVerifyOtp)
authRouter.post("/admin-verify-otp", loginLimiter, handleAdminVerifyOtp)

// 3. Admin Resend OTP
const handleAdminResendOtp = async (req, res, next) => {
  try {
    const { email, userId } = req.body

    if (!email && !userId) {
      return res.status(400).json({
        success: false,
        message: "Email or userId is required to resend OTP",
      })
    }

    let user
    if (userId) {
      if (!mongoose.isValidObjectId(userId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid user ID format",
        })
      }
      user = await User.findById(userId)
    } else {
      user = await User.findOne({ email: email.toLowerCase().trim() })
    }

    if (!user || user.role !== "admin") {
      return res.status(404).json({
        success: false,
        message: "Admin account not found",
      })
    }

    // Generate new OTP
    const otp = crypto.randomInt(100000, 1000000).toString()
    const hashedOtp = await bcrypt.hash(otp, 10)
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000)

    await AdminOtp.findOneAndUpdate(
      { userId: user._id },
      {
        otp: hashedOtp,
        expiresAt,
        attempts: 0,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    )

    try {
      await sendOtpEmail(user.email, otp)
    } catch (emailError) {
      console.error("Failed to resend admin OTP email:", emailError)
      return res.status(500).json({
        success: false,
        message: "Failed to send OTP email. Please verify mail configuration.",
      })
    }

    return res.status(200).json({
      success: true,
      message: "A new OTP has been sent to your registered email address.",
      userId: user._id,
      email: user.email,
    })
  } catch (error) {
    next(error)
  }
}

authRouter.post("/admin/resend-otp", loginLimiter, handleAdminResendOtp)
authRouter.post("/admin-resend-otp", loginLimiter, handleAdminResendOtp)


authRouter.get("/allUsers", getAuth, async (req, res, next) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Access denied. Admin only."
      });
    }
    const Users = await User.find().select("-password -__v")
    res.status(200).json({ message: "success", Users })
  } catch (error) {
    next(error)
  }
})

authRouter.delete("/userDelete/:id", getAuth, async (req, res, next) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({
        message: "Access denied. Admin only."
      });
    }
    const { id } = req.params
    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({ message: "user not found" })
    }
    await User.findByIdAndDelete(id)
    res.status(200).json({ message: "user deleted" })
  } catch (error) {
    next(error)
  }
})

authRouter.get("/me", getAuth, async (req, res) => {
  try {
    return res.status(200).json({
      success: true,
      message: "User authenticated successfully",
      user: req.user,
    })
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    })
  }
})

authRouter.post("/add-to-cart", getAuth, async (req, res) => {
  try {
    const { productId, quantity = 1 } = req.body
    const qty = Number(quantity)

    if (
      !productId ||
      !mongoose.isValidObjectId(productId) ||
      !Number.isInteger(qty) ||
      qty < 1
    ) {
      return sendError(res, 400, "Valid product and quantity are required")
    }

    // FIX: pehle sirf ID se dhundho, phir availability alag check karo
    const product = await Product.findById(productId)

    if (!product) {
      return sendError(res, 404, "Product not found")
    }

    if (!isProductAvailable(product)) {
      return sendError(res, 400, "Product is not available right now")
    }

    const user = await User.findById(req.user._id)
    if (!user) {
      return sendError(res, 404, "User not found")
    }

    const existingProduct = user.cart.find(
      (item) => item.productId.toString() === String(productId)
    )

    if (existingProduct) {
      if (existingProduct.quantity + qty > product.stock) {
        return sendError(res, 400, "Not enough stock available")
      }
      existingProduct.quantity += qty
    } else {
      if (qty > product.stock) {
        return sendError(res, 400, "Not enough stock available")
      }
      user.cart.push({
        productId: product._id,
        productName: product.title,
        quantity: qty,
      })
    }

    await user.save()

    return res.status(200).json({
      success: true,
      message: "Product added to cart successfully",
      cart: user.cart,
    })
  } catch (error) {
    return sendError(res, 500, error.message)
  }
})

authRouter.get("/cart", getAuth, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate({
      path: "cart.productId",
      select:
        "title description price discountPrice images stock rating category isDeleted",
      populate: {
        path: "category",
        select: "categoryName",
      },
    })

    if (!user) {
      return sendError(res, 404, "User not found")
    }

    const cart = user.cart
      .filter((item) => item.productId && item.productId.isDeleted !== true)
      .map((item) => ({
        _id: item.productId._id,
        title: item.productId.title,
        description: item.productId.description,
        price: item.productId.price,
        discountPrice: item.productId.discountPrice,
        images: item.productId.images,
        stock: item.productId.stock,
        rating: item.productId.rating,
        category: item.productId.category,
        quantity: item.quantity,
      }))

    return res.status(200).json({
      success: true,
      message: "Cart fetched successfully",
      cart,
    })
  } catch (error) {
    return sendError(res, 500, error.message)
  }
})

authRouter.patch("/cart/increase/:productId", getAuth, async (req, res) => {
  try {
    const { productId } = req.params

    if (!mongoose.isValidObjectId(productId)) {
      return sendError(res, 400, "Invalid product id")
    }

    const user = await User.findById(req.user._id)
    if (!user) {
      return sendError(res, 404, "User not found")
    }

    const cartItem = user.cart.find(
      (item) => item.productId.toString() === productId
    )
    if (!cartItem) {
      return sendError(res, 404, "Product not found in cart")
    }

    const product = await Product.findById(productId)
    if (!isProductAvailable(product)) {
      return sendError(res, 404, "Product not available")
    }

    if (cartItem.quantity >= product.stock) {
      return sendError(res, 400, "Maximum available stock reached")
    }

    cartItem.quantity += 1
    await user.save()

    return res.status(200).json({
      success: true,
      message: "Quantity increased successfully",
      cart: user.cart,
    })
  } catch (error) {
    return sendError(res, 500, error.message)
  }
})

authRouter.patch("/cart/decrease/:productId", getAuth, async (req, res) => {
  try {
    const { productId } = req.params

    if (!mongoose.isValidObjectId(productId)) {
      return sendError(res, 400, "Invalid product id")
    }

    const user = await User.findById(req.user._id)
    if (!user) {
      return sendError(res, 404, "User not found")
    }

    const cartItem = user.cart.find(
      (item) => item.productId.toString() === productId
    )
    if (!cartItem) {
      return sendError(res, 404, "Product not found in cart")
    }

    if (cartItem.quantity <= 1) {
      return sendError(res, 400, "Minimum quantity is 1")
    }

    cartItem.quantity -= 1
    await user.save()

    return res.status(200).json({
      success: true,
      message: "Quantity decreased successfully",
      cart: user.cart,
    })
  } catch (error) {
    return sendError(res, 500, error.message)
  }
})

authRouter.delete("/cart/remove/:productId", getAuth, async (req, res) => {
  try {
    const { productId } = req.params

    if (!mongoose.isValidObjectId(productId)) {
      return sendError(res, 400, "Invalid product id")
    }

    const user = await User.findById(req.user._id)
    if (!user) {
      return sendError(res, 404, "User not found")
    }

    const existingProduct = user.cart.find(
      (item) => item.productId.toString() === productId
    )
    if (!existingProduct) {
      return sendError(res, 404, "Product not found in cart")
    }

    user.cart = user.cart.filter(
      (item) => item.productId.toString() !== productId
    )
    await user.save()

    return res.status(200).json({
      success: true,
      message: "Product removed from cart successfully",
      cart: user.cart,
    })
  } catch (error) {
    return sendError(res, 500, error.message)
  }
})

authRouter.get("/admin-check", getAuth, async (req, res) => {

  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Access denied. Admin only.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Admin verified",
      user: req.user,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
});

// Logout API - clear token cookie
authRouter.post("/logout", (req, res) => {
  try {
    res.cookie("token", "", getCookieOptions(req, {
      expires: new Date(0),
    }));

    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
});

// Normal Admin Login API (Email + Password without OTP)
const handleAdminNormalLogin = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid credentials",
      });
    }

    if (user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Access denied. Only admins can log in through this portal.",
      });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid credentials",
      });
    }

    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.cookie("token", token, getCookieOptions(req, {
      maxAge: 7 * 24 * 60 * 60 * 1000,
    }));

    return res.status(200).json({
      success: true,
      message: "Admin login successful",
      token,
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    next(error);
  }
};

authRouter.post("/admin/normal-login", loginLimiter, handleAdminNormalLogin);
authRouter.post("/admin/direct-login", loginLimiter, handleAdminNormalLogin);




