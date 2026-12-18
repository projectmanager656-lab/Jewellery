import { createApp } from "./app.js";
import { assertRuntimeConfig, config } from "./config.js";
import { connectDatabase } from "./db.js";
import { safeErrorDetails } from "./safeLogging.js";

try {
  assertRuntimeConfig();
  await connectDatabase();
  const app = createApp();
  const server = app.listen(config.PORT, () => {
    console.log(`Wattamwar Jewellers API listening on port ${config.PORT}.`);
  });

  const shutdown = async () => {
    server.close();
    const mongoose = await import("mongoose");
    await mongoose.default.disconnect();
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
} catch (error) {
  console.error("API startup failed:", safeErrorDetails(error));
  process.exitCode = 1;
}
