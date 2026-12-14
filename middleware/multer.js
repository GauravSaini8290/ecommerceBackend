
import multer from "multer";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import cloudinary from "../config/cloudinary.js";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_FORMATS = [
    "jpg",
    "jpeg",
    "png",
    "webp",
    "gif"
];

const ALLOWED_MIME_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/jpg",
    "image/gif"
];

const storage = new CloudinaryStorage({
    cloudinary,
    params: {
        folder: "products",
        allowed_formats: ALLOWED_FORMATS,
        resource_type: "image"
    }
});

const fileFilter = (req, file, cb) => {
    const extension = file.originalname
        .split(".")
        .pop()
        .toLowerCase();

    if (
        !ALLOWED_FORMATS.includes(extension) ||
        !ALLOWED_MIME_TYPES.includes(file.mimetype)
    ) {
        return cb(
            new Error(
                "Only JPG, JPEG, PNG, WEBP, and GIF images are allowed."
            )
        );
    }

    cb(null, true);
};

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: MAX_FILE_SIZE,
        files: 5
    }
});

export default upload;
