import { config } from "dotenv";

config();

function required(key: string): string {
  const value = process.env[key];
  if (!value || value.trim() === "") {
    throw new Error(`Missing required env var: ${key}`);
  }
  return value;
}

function optionalInt(key: string, fallback: number): number {
  const raw = process.env[key];
  if (!raw) return fallback;
  const n = parseInt(raw, 10);
  if (Number.isNaN(n)) throw new Error(`Env ${key} must be an integer, got: ${raw}`);
  return n;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  isProd: process.env.NODE_ENV === "production",

  port: optionalInt("PORT", 8000),

  db: {
    host: required("DB_HOST"),
    port: optionalInt("DB_PORT", 5432),
    user: required("DB_USER"),
    password: required("DB_PASSWORD"),
    name: required("DB_NAME"),
  },

  jsonBodyLimit: process.env.JSON_BODY_LIMIT || "100kb",
};
