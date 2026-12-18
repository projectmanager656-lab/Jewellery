import { assertRuntimeConfig } from "../config.js";
import { connectDatabase } from "../db.js";
import { Category } from "../models/Category.js";

const names = [
  "Gold Necklaces", "Diamond Necklaces", "Gold Earrings", "Diamond Earrings",
  "Gold Rings", "Diamond Rings", "Wedding Rings", "Bridal Jewellery", "Mangalsutra", "Bangles",
  "Bracelets", "Pendants", "Men's Jewellery", "Silver Jewellery", "Traditional Jewellery",
];
let connected = false;
try {
  assertRuntimeConfig();
  await connectDatabase(); connected = true;
  let inserted = 0;
  for (const [sortOrder, name] of names.entries()) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const result = await Category.updateOne({ slug }, { $setOnInsert: { slug, name, sortOrder } }, { upsert: true });
    if (result.upsertedCount) inserted += 1;
  }
  console.log(JSON.stringify({ categoryCountRequested: names.length, categoriesInserted: inserted, existingPreserved: names.length - inserted }));
} catch (error) {
  console.error(JSON.stringify({ seedFailed: true, errorName: error?.name ?? "Error", errorCode: error?.code ?? null }));
  process.exitCode = 1;
} finally {
  if (connected) { const mongoose = await import("mongoose"); await mongoose.default.disconnect(); }
}
