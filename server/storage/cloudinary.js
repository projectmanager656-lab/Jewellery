import { Readable } from "node:stream";
import { v2 as cloudinary } from "cloudinary";
import { config } from "../config.js";

if (config.cloudinaryConfigured) {
  cloudinary.config({
    cloud_name: config.CLOUDINARY_CLOUD_NAME,
    api_key: config.CLOUDINARY_API_KEY,
    api_secret: config.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

function uploadBuffer(buffer, options) {
  return new Promise((resolve, reject) => {
    const upload = cloudinary.uploader.upload_stream(options, (error, result) => {
      if (error) reject(error);
      else resolve(result);
    });
    Readable.from([buffer]).pipe(upload);
  });
}

export function optimizedDeliveryUrl(publicId, cloudName = config.CLOUDINARY_CLOUD_NAME) {
  if (!cloudName) throw new Error("Cloudinary image storage is not configured.");
  return cloudinary.url(publicId, { cloud_name: cloudName, secure: true, fetch_format: "auto", quality: "auto" });
}

export const cloudinaryStorage = {
  configured: config.cloudinaryConfigured,
  async upload(file, productId) {
    if (!config.cloudinaryConfigured) throw new Error("Cloudinary image storage is not configured.");
    let result;
    try {
      result = await uploadBuffer(file.buffer, {
        folder: productId === "gallery" ? "wattamwar-jewellers/gallery" : `wattamwar-jewellers/products/${productId}`,
        resource_type: "image",
        overwrite: false,
        unique_filename: true,
      });
    } catch {
      throw new Error("Cloudinary image upload failed. Check the server configuration and try again.");
    }
    if (!result?.public_id || !result?.secure_url) throw new Error("Cloudinary returned incomplete image metadata.");
    return {
      publicId: result.public_id,
      secureUrl: result.secure_url,
      url: optimizedDeliveryUrl(result.public_id),
      storageKey: result.public_id,
    };
  },
  async remove(storageKey) {
    if (!config.cloudinaryConfigured) throw new Error("Cloudinary image storage is not configured.");
    let result;
    try {
      result = await cloudinary.uploader.destroy(storageKey, { resource_type: "image", type: "upload", invalidate: true });
    } catch {
      throw new Error("Cloudinary could not remove the image. Check the server configuration and try again.");
    }
    if (result.result !== "ok" && result.result !== "not found") {
      throw new Error("Cloudinary could not remove the image.");
    }
  },
};
