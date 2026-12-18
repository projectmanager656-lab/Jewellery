function redact(message) {
  return String(message)
    .replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, "mongodb://[redacted]")
    .replace(/\b(?:MONGODB_URI|JWT_SECRET|CLOUDINARY_[A-Z_]+)\b(\s*[:=]\s*)[^\s,;]+/gi, "$1[redacted]")
    .replace(/\b(password|passwd|pwd|secret|token|api[_-]?key)\b(\s*[:=]\s*)[^\s,;]+/gi, "$1$2[redacted]")
    .slice(0, 1600);
}

export function safeErrorDetails(error) {
  return {
    name: typeof error?.name === "string" ? error.name : "Error",
    ...(typeof error?.code === "string" || typeof error?.code === "number" ? { code: error.code } : {}),
    message: redact(error?.message ?? error),
  };
}
