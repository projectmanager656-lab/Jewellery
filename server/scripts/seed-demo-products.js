import { access } from "node:fs/promises";
import { assertRuntimeConfig } from "../config.js";
import { connectDatabase } from "../db.js";
import { Category } from "../models/Category.js";
import { Product } from "../models/Product.js";
import { GalleryItem } from "../models/GalleryItem.js";

const categorySetup = [
  ["gold-necklaces", "Gold Necklaces", 38000, ["wattamwar-pearl-ruby-necklace-set.jpg", "wattamwar-gold-floral-pendant-set.jpg"]],
  ["diamond-necklaces", "Diamond Necklaces", 62000, ["wattamwar-diamond-accent-pendant-set.jpg", "wattamwar-geometric-pendant-set.jpg"]],
  ["gold-earrings", "Gold Earrings", 18000, ["wattamwar-openwork-pendant-set.jpg", "wattamwar-filigree-pendant-set.jpg"]],
  ["diamond-earrings", "Diamond Earrings", 32000, ["wattamwar-diamond-accent-pendant-set.jpg", "wattamwar-ruby-pendant-set.jpg"]],
  ["gold-rings", "Gold Rings", 14500, ["wattamwar-diamond-set-gold-band.jpg", "wattamwar-twin-diamond-band.jpg"]],
  ["diamond-rings", "Diamond Rings", 36000, ["wattamwar-diamond-cluster-ring.jpg", "wattamwar-statement-diamond-ring.jpg"]],
  ["wedding-rings", "Wedding Rings", 42000, ["wattamwar-diamond-set-gold-band.jpg", "wattamwar-diamond-cluster-ring.jpg", "wattamwar-twin-diamond-band.jpg"]],
  ["bridal-jewellery", "Bridal Jewellery", 125000, ["wattamwar-pearl-ruby-necklace-set.jpg", "wattamwar-gold-floral-pendant-set.jpg"]],
  ["mangalsutra", "Mangalsutra", 28000, []],
  ["bangles", "Bangles", 48000, ["wattamwar-diamond-bangle-01.jpg", "wattamwar-diamond-bangle-02.jpg", "wattamwar-diamond-bangle-03.jpg", "wattamwar-diamond-bangle-04.jpg", "wattamwar-diamond-bangle-05.jpg"]],
  ["bracelets", "Bracelets", 22000, []],
  ["pendants", "Pendants", 14500, ["wattamwar-gold-name-pendant.jpg", "wattamwar-enamel-name-pendant.jpg", "wattamwar-openwork-oval-pendant-set.jpg", "wattamwar-ganesh-pendant.jpg"]],
  ["men-s-jewellery", "Men's Jewellery", 26000, ["wattamwar-gold-name-pendant.jpg"]],
  ["silver-jewellery", "Silver Jewellery", 5500, []],
  ["traditional-jewellery", "Traditional Jewellery", 58000, ["wattamwar-filigree-pendant-set.jpg", "wattamwar-openwork-pendant-set.jpg", "wattamwar-ruby-pendant-set.jpg"]],
];

if (!process.argv.includes("--apply")) {
  console.log(JSON.stringify({ dryRun: true, categories: 15, demoProducts: 75, message: "No database connection or writes performed. Add --apply to upsert the demo inventory." }));
  process.exit(0);
}

let connected = false;
try {
  assertRuntimeConfig();
  await connectDatabase(); connected = true;
  let categoriesCreated = 0;
  let productsCreated = 0;
  let galleryItemsCreated = 0;
  let productsWithoutImages = 0;
  const legacyMensCategory = await Category.findOne({ slug: "mens-jewellery" });
  const canonicalMensCategory = await Category.findOne({ slug: "men-s-jewellery" });
  if (legacyMensCategory && canonicalMensCategory) {
    await Product.updateMany({ categoryId: legacyMensCategory._id, isSample: true, productCode: /^WJ-DEMO-MENS-JEWELLERY-/ }, { $set: { categoryId: canonicalMensCategory._id } });
    if (!(await Product.exists({ categoryId: legacyMensCategory._id }))) await legacyMensCategory.deleteOne();
  }
  const legacyMensSamples = await Product.find({ productCode: /^WJ-DEMO-MENS-JEWELLERY-/, isSample: true });
  for (const legacy of legacyMensSamples) {
    const canonicalCode = legacy.productCode.replace("WJ-DEMO-MENS-JEWELLERY-", "WJ-DEMO-MEN-S-JEWELLERY-");
    const canonical = await Product.exists({ productCode: canonicalCode, isSample: true });
    if (canonical) await legacy.deleteOne();
    else { legacy.productCode = canonicalCode; await legacy.save(); }
  }
  let missingLocalImageFiles = 0;
  for (const [categoryIndex, [slug, name, basePrice, photos]] of categorySetup.entries()) {
    const existed = await Category.exists({ slug });
    const category = await Category.findOneAndUpdate({ slug }, { $setOnInsert: { slug, name, sortOrder: categoryIndex } }, { upsert: true, returnDocument: "after", setDefaultsOnInsert: true });
    if (!existed) categoriesCreated += 1;
    for (let number = 1; number <= 5; number += 1) {
      const productCode = `WJ-DEMO-${slug.toUpperCase()}-${String(number).padStart(2, "0")}`;
      const photo = photos[(number - 1) % Math.max(photos.length, 1)];
      const images = [];
      if (photo) {
        const url = `/${photo}`;
        try {
          await access(new URL(`../../public/${photo}`, import.meta.url));
          images.push({ url, storageKey: `external:${url}`, altText: `Representative demo jewellery image for ${name}`, displayOrder: 0 });
        } catch { missingLocalImageFiles += 1; }
      }
      if (!images.length) productsWithoutImages += 1;
      const result = await Product.updateOne({ productCode }, { $setOnInsert: {
        categoryId: category._id,
        productCode,
        name: `Demo ${name} design ${String(number).padStart(2, "0")}`,
        description: "Illustrative demo inventory only; this is not a confirmed store item. Any image is representative. Materials, weight, final price, and availability must be confirmed with the showroom. No hallmark or certification is claimed.",
        price: basePrice + (number - 1) * Math.round(basePrice * 0.08),
        currency: "INR",
        material: "",
        purity: "",
        weight: "",
        gemstone: "",
        sizes: [],
        stockQuantity: 0,
        availability: false,
        isSample: true,
        isPublished: true,
        isFeatured: number === 1,
        isNewArrival: number === 2,
        isBestseller: false,
        images,
      } }, { upsert: true, setDefaultsOnInsert: true });
      if (result.upsertedCount) productsCreated += 1;
    }
  }
  const galleryPhotos = [...new Set(categorySetup.flatMap(([, , , photos]) => photos))];
  for (const photo of galleryPhotos) {
    const url = `/${photo}`;
    try { await access(new URL(`../../public/${photo}`, import.meta.url)); }
    catch { missingLocalImageFiles += 1; continue; }
    const result = await GalleryItem.updateOne({ storageKey: `external:${url}` }, { $setOnInsert: { url, storageKey: `external:${url}`, altText: photo.replace(/^wattamwar-/, "").replace(/\.jpg$/, "").replaceAll("-", " "), caption: "Wattamwar Jewellers collection image", displayOrder: galleryPhotos.indexOf(photo), isPublished: true } }, { upsert: true });
    if (result.upsertedCount) galleryItemsCreated += 1;
  }
  console.log(JSON.stringify({ categoriesRequested: 14, demoProductsRequested: 70, categoriesCreated, demoProductsCreated: productsCreated, existingProductsPreserved: 70 - productsCreated, galleryImagesRequested: galleryPhotos.length, galleryItemsCreated, demoProductsWithoutImages: productsWithoutImages, missingLocalImageFiles, demoProductsUnavailableForPurchase: true }));
} catch (error) {
  console.error(JSON.stringify({ seedFailed: true, errorName: error?.name ?? "Error", errorCode: error?.code ?? null }));
  process.exitCode = 1;
} finally {
  if (connected) { const mongoose = await import("mongoose"); await mongoose.default.disconnect(); }
}
