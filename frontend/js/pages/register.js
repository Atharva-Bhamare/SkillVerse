import { authService } from "../auth/auth.service.js";

import {
  showNotification,
} from "../utils/notification.js";

/* =====================================================
   DOM Elements
===================================================== */

const form = document.querySelector("#register-form");

const submitButton =
  document.querySelector("#register-submit");

const message =
  document.querySelector("#auth-message");

const sendOtpButton =
  document.querySelector("#send-registration-otp");

const verifyOtpButton =
  document.querySelector("#verify-registration-otp");

const resendOtpButton =
  document.querySelector("#resend-registration-otp");

const otpSection =
  document.querySelector("#registration-otp-section");

const otpInput =
  document.querySelector("#registration-otp");

const otpError =
  document.querySelector("#registration-otp-error");

const emailStatus =
  document.querySelector("#email-verification-status");

const resendStatus =
  document.querySelector("#registration-resend-status");

const emailRow =
  document.querySelector(".registration-email-row");

const fields = {
  fullName: document.querySelector("#fullName"),

  email: document.querySelector("#email"),

  password: document.querySelector("#password"),

  confirmPassword:
    document.querySelector("#confirmPassword"),
};

const errors = {
  fullName:
    document.querySelector("#fullName-error"),

  email:
    document.querySelector("#email-error"),

  password:
    document.querySelector("#password-error"),

  confirmPassword:
    document.querySelector("#confirmPassword-error"),
};

/* =====================================================
   Registration State
===================================================== */

let verifiedEmail = null;

let registrationToken = null;

let otpSentForEmail = null;

let resendTimer = null;

let isSendingOtp = false;

let isVerifyingOtp = false;

let isRegistering = false;

let registeredEmail = null;

/* =====================================================
   Message Helpers
===================================================== */

function showMessage(text, type = "error") {
  message.textContent = text;

  message.className =
    `auth-message auth-message--${type}`;

  message.hidden = false;
}

function clearMessage() {
  message.textContent = "";

  message.className = "auth-message";

  message.hidden = true;
}

function setFieldError(name, text) {
  fields[name].setAttribute(
    "aria-invalid",
    "true"
  );

  errors[name].textContent = text;
}

function clearFieldError(name) {
  fields[name].removeAttribute("aria-invalid");

  errors[name].textContent = "";
}

function setOtpError(text) {
  otpInput.setAttribute(
    "aria-invalid",
    "true"
  );

  otpError.textContent = text;
}

function clearOtpError() {
  otpInput.removeAttribute("aria-invalid");

  otpError.textContent = "";
}

function getNormalizedEmail() {
  return fields.email.value
    .trim()
    .toLowerCase();
}

function setEmailStatus(
  text,
  type = "success"
) {
  emailStatus.textContent = text;

  emailStatus.className =
    `registration-verification-status registration-verification-status--${type}`;

  emailStatus.hidden = !text;
}

/* =====================================================
   API Response Helpers
===================================================== */

function getResponseData(response) {
  return (
    response?.data?.data ??
    response?.data ??
    response?.result ??
    response
  );
}

function getErrorMessage(error, fallback) {
  const details = error?.details;

  if (
    details &&
    typeof details === "object"
  ) {
    const firstError = Object.values(details)
      .find((value) => typeof value === "string");

    if (firstError) {
      return firstError;
    }
  }

  return error?.message || fallback;
}

/* =====================================================
   Registration Button
===================================================== */

function updateRegistrationButton() {
  const isVerified = Boolean(
    registrationToken &&
    verifiedEmail === getNormalizedEmail()
  );

  submitButton.disabled =
    !isVerified || isRegistering;

  submitButton.textContent = isRegistering
    ? "Creating account..."
    : isVerified
      ? "Create student account"
      : "Verify your email first";

  return isVerified;
}

/* =====================================================
   Resend OTP Countdown
===================================================== */

function stopResendTimer() {
  if (resendTimer) {
    clearInterval(resendTimer);

    resendTimer = null;
  }

  resendOtpButton.disabled = true;

  resendStatus.textContent =
    "Didn't receive the code?";
}

function startResendTimer(seconds = 60) {
  stopResendTimer();

  const duration = Number.isFinite(Number(seconds))
    ? Math.max(0, Number(seconds))
    : 60;

  const endTime =
    Date.now() + duration * 1000;

  function updateTimer() {
    const remaining = Math.ceil(
      (endTime - Date.now()) / 1000
    );

    if (remaining <= 0) {
      stopResendTimer();

      resendOtpButton.disabled = false;

      resendStatus.textContent =
        "You can request another code now.";

      return;
    }

    resendOtpButton.disabled = true;

    resendStatus.textContent =
      `Resend available in ${remaining}s`;
  }

  resendTimer = setInterval(
    updateTimer,
    1000
  );

  updateTimer();
}

/* =====================================================
   Reset Email Verification
===================================================== */

function resetEmailVerification() {
  verifiedEmail = null;

  registrationToken = null;

  otpSentForEmail = null;

  registeredEmail = null;

  stopResendTimer();

  otpSection.hidden = true;

  otpInput.value = "";

  clearOtpError();

  setEmailStatus("");

  emailRow.classList.remove("is-verified");

  sendOtpButton.disabled = false;

  sendOtpButton.textContent = "Verify";

  verifyOtpButton.disabled = false;

  verifyOtpButton.textContent = "Verify Code";

  resendOtpButton.textContent = "Resend code";

  updateRegistrationButton();
}

/* =====================================================
   Field Validation
===================================================== */

function validateField(name) {
  const input = fields[name];

  const value = input.value;

  const trimmed = value.trim();

  clearFieldError(name);

  if (name === "fullName") {
    if (!trimmed) {
      setFieldError(
        name,
        "Please enter your full name."
      );

      return false;
    }

    if (
      trimmed.length < 3 ||
      trimmed.length > 100
    ) {
      setFieldError(
        name,
        "Your name must be between 3 and 100 characters."
      );

      return false;
    }
  }

  if (name === "email") {
    if (!trimmed) {
      setFieldError(
        name,
        "Please enter your email address."
      );

      return false;
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
    ) {
      setFieldError(
        name,
        "Please enter a valid email address."
      );

      return false;
    }
  }

  if (name === "password") {
    if (!value) {
      setFieldError(
        name,
        "Please create a password."
      );

      return false;
    }

    if (value.length < 8) {
      setFieldError(
        name,
        "Password must be at least 8 characters long."
      );

      return false;
    }
  }

  if (name === "confirmPassword") {
    if (!value) {
      setFieldError(
        name,
        "Please confirm your password."
      );

      return false;
    }

    if (value !== fields.password.value) {
      setFieldError(
        name,
        "Passwords do not match."
      );

      return false;
    }
  }

  if (
    name === "password" &&
    fields.confirmPassword.value
  ) {
    if (
      fields.confirmPassword.value !== value
    ) {
      setFieldError(
        "confirmPassword",
        "Passwords do not match."
      );
    } else {
      clearFieldError("confirmPassword");
    }
  }

  return true;
}

function validateForm() {
  const results =
    Object.keys(fields).map(validateField);

  const valid = results.every(Boolean);

  if (!valid) {
    form
      .querySelector('[aria-invalid="true"]')
      ?.focus();
  }

  return valid;
}

/* =====================================================
   Live Field Validation
===================================================== */

for (const [name, input] of Object.entries(fields)) {
  input.addEventListener("input", () => {
    clearMessage();

    validateField(name);

    if (name === "email") {
      const currentEmail =
        getNormalizedEmail();

      if (
        registeredEmail &&
        currentEmail !== registeredEmail
      ) {
        registeredEmail = null;

        sendOtpButton.disabled = false;

        sendOtpButton.textContent = "Verify";

        setEmailStatus("");
      }

      const emailHasChanged =
        (
          verifiedEmail &&
          currentEmail !== verifiedEmail
        ) ||
        (
          otpSentForEmail &&
          currentEmail !== otpSentForEmail
        );

      if (emailHasChanged) {
        resetEmailVerification();

        setEmailStatus(
          "Email address changed. Please verify this email address again.",
          "info"
        );
      }

      updateRegistrationButton();
    }
  });

  input.addEventListener("blur", () => {
    if (input.value.length > 0) {
      validateField(name);
    }
  });
}

/* =====================================================
   Password Visibility
===================================================== */

document
  .querySelectorAll("[data-password-toggle]")
  .forEach((button) => {
    button.addEventListener("click", () => {
      const input = document.getElementById(
        button.dataset.passwordToggle
      );

      if (!input) return;

      const showPassword =
        input.type === "password";

      input.type = showPassword
        ? "text"
        : "password";

      button.textContent = showPassword
        ? "Hide"
        : "Show";

      button.setAttribute(
        "aria-pressed",
        String(showPassword)
      );
    });
  });

/* =====================================================
   Send or Reuse Registration OTP
===================================================== */

async function sendRegistrationOtp(
  isResend = false
) {
  clearMessage();

  if (!validateField("email")) {
    fields.email.focus();

    return;
  }

  const email = getNormalizedEmail();

  if (registeredEmail === email) {
    return;
  }

  if (
    verifiedEmail === email &&
    registrationToken
  ) {
    return;
  }

  if (
    otpSentForEmail === email &&
    !isResend
  ) {
    return;
  }

  if (
    isSendingOtp ||
    isVerifyingOtp ||
    isRegistering
  ) {
    return;
  }

  isSendingOtp = true;

  sendOtpButton.disabled = true;

  resendOtpButton.disabled = true;

  verifyOtpButton.disabled = true;

  sendOtpButton.textContent = isResend
    ? "Sending..."
    : "Checking...";

  if (isResend) {
    resendOtpButton.textContent = "Sending...";
  }

  try {
    const response =
      await authService.sendRegistrationOtp(
        email,
        isResend
      );

    const data = getResponseData(response);

    // Ignore responses for an older email address.
    if (email !== getNormalizedEmail()) {
      return;
    }

    otpSentForEmail = email;

    otpSection.hidden = false;

    if (!data?.reused) {
      otpInput.value = "";
    }

    clearOtpError();

    startResendTimer(
      data?.resendAfter ?? 60
    );

    const statusMessage =
      response?.message ||
      (
        data?.reused
          ? "A verification code has already been sent. Enter it below or request a new code."
          : "A verification code has been sent to your email."
      );

    setEmailStatus(
      statusMessage,
      "info"
    );

    sendOtpButton.disabled = true;

    sendOtpButton.textContent = data?.reused
      ? "Enter code"
      : "Code sent";

    if (!data?.reused) {
      showNotification(
        isResend
          ? "New verification code sent!"
          : "Verification code sent!",
        "success"
      );
    }

    otpInput.focus();
  } catch (error) {
    if (email !== getNormalizedEmail()) {
      return;
    }

    if (error?.status === 409) {
      resetEmailVerification();

      registeredEmail = email;

      sendOtpButton.disabled = true;

      sendOtpButton.textContent =
        "Already registered";

      setEmailStatus(
        "This email is already registered. Please login instead.",
        "error"
      );

      return;
    }

    if (
      isResend &&
      otpSentForEmail === email
    ) {
      resendOtpButton.disabled = false;

      sendOtpButton.textContent = "Enter code";
    }

    const errorMessage = getErrorMessage(
      error,
      "Unable to send the verification code. Please try again."
    );

    showMessage(errorMessage);
  } finally {
    isSendingOtp = false;

    verifyOtpButton.disabled = false;

    resendOtpButton.textContent = "Resend code";

    if (
      registeredEmail === getNormalizedEmail()
    ) {
      sendOtpButton.disabled = true;

      sendOtpButton.textContent =
        "Already registered";
    } else if (
      otpSentForEmail !== getNormalizedEmail() &&
      verifiedEmail !== getNormalizedEmail()
    ) {
      sendOtpButton.disabled = false;

      sendOtpButton.textContent = "Verify";
    }
  }
}

/* =====================================================
   Verify Button
===================================================== */

sendOtpButton.addEventListener(
  "click",
  () => {
    sendRegistrationOtp(false);
  }
);

/* =====================================================
   Resend Button
===================================================== */

resendOtpButton.addEventListener(
  "click",
  async () => {
    if (
      resendOtpButton.disabled ||
      isSendingOtp ||
      isVerifyingOtp
    ) {
      return;
    }

    await sendRegistrationOtp(true);
  }
);

/* =====================================================
   OTP Input Formatting
===================================================== */

otpInput.addEventListener("input", () => {
  otpInput.value = otpInput.value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);

  clearOtpError();

  clearMessage();
});

/* =====================================================
   Verify Registration OTP
===================================================== */

verifyOtpButton.addEventListener(
  "click",
  async () => {
    clearMessage();

    clearOtpError();

    if (
      isVerifyingOtp ||
      isSendingOtp ||
      isRegistering
    ) {
      return;
    }

    const email = getNormalizedEmail();

    const otp = otpInput.value
      .trim()
      .toUpperCase();

    if (
      otpSection.hidden ||
      otpSentForEmail !== email
    ) {
      showMessage(
        "Please request a verification code first."
      );

      return;
    }

    if (!/^[A-Z0-9]{6}$/.test(otp)) {
      setOtpError(
        "Enter a valid six-character verification code."
      );

      otpInput.focus();

      return;
    }

    isVerifyingOtp = true;

    verifyOtpButton.disabled = true;

    verifyOtpButton.textContent =
      "Verifying...";

    try {
      const response =
        await authService.verifyRegistrationOtp({
          email,
          otp,
        });

      const data = getResponseData(response);

      const token = data?.registrationToken;

      if (
        !token ||
        typeof token !== "string" ||
        !/^[a-f0-9]{64}$/i.test(token)
      ) {
        throw new Error(
          "The server did not return a valid registration verification token."
        );
      }

      if (email !== getNormalizedEmail()) {
        return;
      }

      verifiedEmail = email;

      registrationToken = token;

      otpSection.hidden = true;

      otpInput.value = "";

      stopResendTimer();

      emailRow.classList.add("is-verified");

      sendOtpButton.disabled = true;

      sendOtpButton.textContent = "Verified";

      setEmailStatus(
        "Your email address has been verified successfully.",
        "success"
      );

      updateRegistrationButton();

      showNotification(
        "Email verified successfully!",
        "success"
      );

      fields.password.focus();
    } catch (error) {
      if (email !== getNormalizedEmail()) {
        return;
      }

      const errorMessage = getErrorMessage(
        error,
        "Unable to verify the code. Please try again."
      );

      setOtpError(errorMessage);

      otpInput.focus();
    } finally {
      isVerifyingOtp = false;

      verifyOtpButton.disabled = false;

      verifyOtpButton.textContent =
        "Verify Code";
    }
  }
);

/* =====================================================
   Submit Registration
===================================================== */

form.addEventListener(
  "submit",
  async (event) => {
    event.preventDefault();

    clearMessage();

    if (
      isRegistering ||
      isSendingOtp ||
      isVerifyingOtp
    ) {
      return;
    }

    if (!validateForm()) {
      return;
    }

    if (
      !registrationToken ||
      verifiedEmail !== getNormalizedEmail()
    ) {
      showMessage(
        "Please verify your email address before registering."
      );

      fields.email.focus();

      return;
    }

    isRegistering = true;

    updateRegistrationButton();

    try {
      await authService.register({
        fullName: fields.fullName.value.trim(),

        email: getNormalizedEmail(),

        password: fields.password.value,

        confirmPassword:
          fields.confirmPassword.value,

        registrationToken,
      });

      registrationToken = null;

      verifiedEmail = null;

      showNotification(
        "Account created successfully! Welcome to SkillVerse.",
        "success"
      );

      form.reset();

      resetEmailVerification();
    } catch (error) {
      if (error?.status === 403) {
        resetEmailVerification();
      }

      const errorMessage = getErrorMessage(
        error,
        "Unable to create your account. Please try again."
      );

      showMessage(errorMessage);
    } finally {
      isRegistering = false;

      updateRegistrationButton();
    }
  }
);

/* =====================================================
   Initialize Registration Page
===================================================== */

updateRegistrationButton();