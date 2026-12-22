import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
export const notFound = (what = "Resource") => new HttpError(404, `${what} not found`);

/** Express 5 forwards async errors here automatically. */
export function errorHandler(err, _req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(422).json({ error: "Validation failed", details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })) });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, details: err.details });
  if (err?.name === "CastError") return res.status(400).json({ error: "Invalid id" });
  if (err?.code === 11000) return res.status(409).json({ error: "Duplicate value", details: err.keyValue });
  if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON" });
  console.error("[api] unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
}
