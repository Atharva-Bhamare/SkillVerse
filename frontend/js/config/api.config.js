/*
 * SkillVerse API configuration.
 * Supports local development and production.
 */

const isLocalDevelopment = [
  "localhost",
  "127.0.0.1",
  "[::1]",
].includes(window.location.hostname);

const LOCAL_API_URL = "http://localhost:5000/api";

const PRODUCTION_API_URL =
  "https://skillverse-7agc.onrender.com/api";

const configuredBaseUrl = isLocalDevelopment
  ? window.SKILLVERSE_API_BASE_URL || LOCAL_API_URL
  : PRODUCTION_API_URL;

function normalizeBaseUrl(value) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("The SkillVerse API base URL is missing.");
  }

  const url = new URL(value.trim(), window.location.origin);

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("The API URL must use HTTP or HTTPS.");
  }

  if (
    window.location.protocol === "https:" &&
    url.protocol !== "https:"
  ) {
    throw new Error(
      "An HTTPS frontend cannot use an HTTP API."
    );
  }

  if (
    !isLocalDevelopment &&
    url.origin !== new URL(PRODUCTION_API_URL).origin
  ) {
    throw new Error("Unauthorized production API origin.");
  }

  return url.href.replace(/\/+$/, "");
}

export const API_BASE_URL =
  normalizeBaseUrl(configuredBaseUrl);

export const API_TIMEOUT_MS = 60000;