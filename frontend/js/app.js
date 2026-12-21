import { renderNavbar } from "./components/navbar.js";
import { initializeTheme } from "./utils/theme.js";
import {
  getCurrentUser,
  getAccessToken
} from "./auth/token-store.js";

function initializeApp() {
  initializeTheme();

  // Restore the existing session for navbar display.
  const user = getAccessToken() ? getCurrentUser() : null;

  renderNavbar({ user });

  // Update footer copyright year.
  const yearElement = document.getElementById("current-year");

  if (yearElement) {
    yearElement.textContent = String(new Date().getFullYear());
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initializeApp, {
    once: true
  });
} else {
  initializeApp();
}