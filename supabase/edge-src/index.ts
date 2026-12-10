// Evenly API as a Supabase Edge Function.
// The database URL comes from Supabase itself (SUPABASE_DB_URL), so no password is ever configured by hand.
import express from "express";
import { setEnv } from "./src/config.js";

async function sha256Hex(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// JWT signing key: an explicit JWT_SECRET if one is set, otherwise derived from the
// project's service-role key, which only exists inside Supabase.
const jwtSecret = Deno.env.get("JWT_SECRET") ||
  await sha256Hex("evenly-jwt:" + (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_DB_URL") ?? ""));

setEnv({
  DATABASE_URL: Deno.env.get("SUPABASE_DB_URL"),
  JWT_SECRET: jwtSecret,
  CORS_ORIGIN: Deno.env.get("CORS_ORIGIN") ?? "https://evenly-splitter.vercel.app,http://localhost:5173",
  CORS_ORIGIN_REGEX: Deno.env.get("CORS_ORIGIN_REGEX") ?? "^https://evenly-splitter[a-z0-9-]*\\.vercel\\.app$",
});

const { createApp } = await import("./src/app.js");
const { cleanupDemoData } = await import("./src/services/demo.js");
cleanupDemoData().catch((e: Error) => console.error("demo cleanup failed", e.message));

// Supabase routes requests as /<function-name>/...; local tests call without the prefix.
const app = createApp();
const root = express();
root.use("/evenly-api", app);
root.use(app);
root.listen(Number(Deno.env.get("PORT") ?? 8000));
