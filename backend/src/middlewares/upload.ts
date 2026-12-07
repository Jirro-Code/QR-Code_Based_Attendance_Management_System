import multer from "multer";
import type { NextFunction, Request, Response } from "express";

export const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024, // 5MB limit
    },
});

export const applicationImageUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, callback) => {
        const supportedTypes = ["image/jpeg", "image/png", "image/webp"];
        if (!supportedTypes.includes(file.mimetype)) {
            callback(new Error("Registration images must be JPEG, PNG, or WebP files."));
            return;
        }
        callback(null, true);
    },
});

export const handleApplicationImageUploadError = (error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ message: "Each registration image must be 5 MB or smaller." });
    }
    if (error instanceof Error) {
        return res.status(400).json({ message: error.message });
    }
    next(error);
};