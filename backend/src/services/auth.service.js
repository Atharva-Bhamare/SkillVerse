import crypto from "crypto";

import User from "../models/user.model.js";
import RegistrationOtp from "../models/registrationOtp.model.js";

import AppError from "../utils/AppError.js";
import config from "../config/env.js";

import { sendEmail } from "./email.service.js";
import { reserveOtpAttempt } from "./otpBudget.service.js";

import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from "../utils/jwt.js";

/* =====================================================
   Configuration
===================================================== */

const PASSWORD_RESET_EXPIRY_MINUTES = 30;

const REGISTRATION_OTP_EXPIRY_MINUTES = 10;

const REGISTRATION_TOKEN_EXPIRY_MINUTES = 10;

const REGISTRATION_OTP_RESEND_COOLDOWN_SECONDS = 60;

const REGISTRATION_OTP_MAX_ATTEMPTS = 5;

const REGISTRATION_OTP_CHARACTERS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/* =====================================================
   Security Helpers
===================================================== */

const hashSecret = (value) => {
  return crypto
    .createHash("sha256")
    .update(value)
    .digest("hex");
};

const hashRefreshToken = hashSecret;

const hashRegistrationSecret = hashSecret;

const hashPasswordResetToken = hashSecret;

const generateRegistrationOtp = () => {
  return Array.from(
    { length: 6 },
    () =>
      REGISTRATION_OTP_CHARACTERS[
        crypto.randomInt(
          0,
          REGISTRATION_OTP_CHARACTERS.length
        )
      ]
  ).join("");
};

const generateRegistrationToken = () => {
  return crypto.randomBytes(32).toString("hex");
};

const generatePasswordResetToken = () => {
  return crypto.randomBytes(32).toString("hex");
};

const safeHashCompare = (storedHash, incomingHash) => {
  if (!storedHash || !incomingHash) {
    return false;
  }

  const stored = Buffer.from(storedHash, "hex");
  const incoming = Buffer.from(incomingHash, "hex");

  return (
    stored.length === incoming.length &&
    crypto.timingSafeEqual(stored, incoming)
  );
};

const compareRefreshTokens = (
  storedHash,
  incomingToken
) => {
  if (!storedHash || !incomingToken) {
    return false;
  }

  return safeHashCompare(
    storedHash,
    hashRefreshToken(incomingToken)
  );
};

const escapeHtml = (value = "") => {
  return String(value).replace(
    /[&<>"']/g,
    (character) => {
      const entities = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      };

      return entities[character];
    }
  );
};

/* =====================================================
   User Helpers
===================================================== */

const findUserByEmail = async (
  email,
  includePassword = false
) => {
  const query = User.findOne({ email });

  if (includePassword) {
    query.select("+password +refreshToken");
  }

  return query;
};

const createSession = async (user) => {
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);

  user.refreshToken = hashRefreshToken(refreshToken);

  await user.save();

  return {
    user,
    accessToken,
    refreshToken,
  };
};

/* =====================================================
   Register Student
===================================================== */

const register = async (userData) => {
  const {
    fullName,
    email,
    password,
    registrationToken,
  } = userData;

  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await findUserByEmail(
    normalizedEmail
  );

  if (existingUser) {
    throw new AppError(
      "Email is already registered.",
      409
    );
  }

  if (
    !registrationToken ||
    !/^[a-f0-9]{64}$/i.test(registrationToken)
  ) {
    throw new AppError(
      "Please verify your email before registering.",
      403
    );
  }

  const registrationTokenHash =
    hashRegistrationSecret(registrationToken);

  // Consume the registration token exactly once.
  const verifiedRecord =
    await RegistrationOtp.findOneAndDelete({
      email: normalizedEmail,
      registrationTokenHash,
      verifiedAt: { $ne: null },
      expiresAt: { $gt: new Date() },
    });

  if (!verifiedRecord) {
    throw new AppError(
      "Email verification is invalid or expired. Please verify your email again.",
      403
    );
  }

  let user;

  try {
    user = await User.create({
      fullName,
      email: normalizedEmail,
      password,
      role: "student",
      emailVerified: true,
      emailVerifiedAt: verifiedRecord.verifiedAt,
    });
  } catch (error) {
    if (error.code === 11000) {
      throw new AppError(
        "Email is already registered.",
        409
      );
    }

    throw error;
  }

  return createSession(user);
};

/* =====================================================
   Login
===================================================== */

const login = async ({ email, password }) => {
  const user = await findUserByEmail(email, true);

  if (!user) {
    throw new AppError(
      "Invalid email or password.",
      401
    );
  }

  if (user.isActive === false) {
    throw new AppError(
      "Your account has been deactivated.",
      403
    );
  }

  const isPasswordValid =
    await user.comparePassword(password);

  if (!isPasswordValid) {
    throw new AppError(
      "Invalid email or password.",
      401
    );
  }

  user.lastLogin = new Date();

  return createSession(user);
};

/* =====================================================
   Refresh Token
===================================================== */

const refresh = async (refreshToken) => {
  if (!refreshToken) {
    throw new AppError(
      "Refresh token is required.",
      401
    );
  }

  let decoded;

  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch {
    throw new AppError(
      "Invalid or expired refresh token.",
      401
    );
  }

  const user = await User.findById(decoded.id)
    .select("+refreshToken");

  if (!user) {
    throw new AppError("User not found.", 404);
  }

  if (user.isActive === false) {
    throw new AppError(
      "Your account has been deactivated.",
      403
    );
  }

  if (!user.refreshToken) {
    throw new AppError("Please login again.", 401);
  }

  const isValid = compareRefreshTokens(
    user.refreshToken,
    refreshToken
  );

  if (!isValid) {
    throw new AppError(
      "Invalid refresh token.",
      401
    );
  }

  return createSession(user);
};

/* =====================================================
   Logout
===================================================== */

const logout = async (userId) => {
  const user = await User.findById(userId)
    .select("+refreshToken");

  if (!user) {
    throw new AppError("User not found.", 404);
  }

  user.refreshToken = null;

  await user.save();

  return true;
};

/* =====================================================
   Change Password
===================================================== */

const changePassword = async (
  userId,
  { currentPassword, newPassword }
) => {
  const user = await User.findById(userId)
    .select("+password +refreshToken");

  if (!user) {
    throw new AppError("User not found.", 404);
  }

  const isPasswordValid =
    await user.comparePassword(currentPassword);

  if (!isPasswordValid) {
    throw new AppError(
      "Current password is incorrect.",
      401
    );
  }

  if (currentPassword === newPassword) {
    throw new AppError(
      "New password must be different from current password.",
      400
    );
  }

  user.password = newPassword;
  user.refreshToken = null;

  await user.save();

  return true;
};

/* =====================================================
   Password Reset Email
===================================================== */

const createPasswordResetUrl = (token) => {
  const path =
    config.nodeEnv === "production"
      ? "/reset-password.html"
      : "/frontend/reset-password.html";

  const url = new URL(path, config.clientUrl);

  url.searchParams.set("token", token);

  return url.toString();
};

const sendPasswordResetEmail = async (
  user,
  token
) => {
  const resetUrl = createPasswordResetUrl(token);

  const safeName = escapeHtml(user.fullName);

  await sendEmail({
    to: user.email,

    subject: "Reset your SkillVerse password",

    text: `
Hello ${user.fullName},

We received a request to reset your SkillVerse password.

Use the link below to reset your password:

${resetUrl}

This link expires in 30 minutes and can only be used once.

If you did not request this, please ignore this email.

Regards,
SkillVerse Team
    `.trim(),

    html: `
      <div style="font-family:Arial,sans-serif;
                  max-width:600px;
                  margin:auto;
                  line-height:1.6;
                  color:#1f2937;">

        <h2 style="color:#4f46e5;">
          Password Reset Request
        </h2>

        <p>Hello ${safeName},</p>

        <p>
          We received a request to reset your
          SkillVerse account password.
        </p>

        <p>
          Click the button below to reset your password.
        </p>

        <p style="margin:28px 0;">
          <a
            href="${escapeHtml(resetUrl)}"
            style="background:#4f46e5;
                   color:white;
                   padding:12px 22px;
                   text-decoration:none;
                   border-radius:6px;
                   display:inline-block;"
          >
            Reset Password
          </a>
        </p>

        <p>
          This link expires in
          <strong>30 minutes</strong>
          and can only be used once.
        </p>

        <p>
          If you did not request this,
          please ignore this email.
        </p>

        <p>
          Regards,<br>
          <strong>SkillVerse Team</strong>
        </p>
      </div>
    `,
  });
};

/* =====================================================
   Forgot Password
===================================================== */

const forgotPassword = async (email) => {
  const normalizedEmail = email.trim().toLowerCase();

  const genericResponse = {
    message:
      "If an eligible account exists, password reset instructions will be sent to its email address.",
  };

  const user = await User.findOne({
    email: normalizedEmail,
    isActive: true,
    emailVerified: true,
  });

  if (!user) {
    return genericResponse;
  }

  const resetToken = generatePasswordResetToken();

  const tokenHash = hashPasswordResetToken(resetToken);

  user.passwordResetTokenHash = tokenHash;

  user.passwordResetExpiresAt = new Date(
    Date.now() +
      PASSWORD_RESET_EXPIRY_MINUTES * 60 * 1000
  );

  await user.save();

  try {
    await sendPasswordResetEmail(user, resetToken);
  } catch {
    await User.updateOne(
      {
        _id: user._id,
        passwordResetTokenHash: tokenHash,
      },
      {
        $set: {
          passwordResetTokenHash: null,
          passwordResetExpiresAt: null,
        },
      }
    );
  }

  return genericResponse;
};

/* =====================================================
   Reset Password
===================================================== */

const resetPassword = async ({
  token,
  newPassword,
}) => {
  if (
    !token ||
    !/^[a-f0-9]{64}$/i.test(token)
  ) {
    throw new AppError(
      "Invalid or expired password reset link.",
      400
    );
  }

  const tokenHash = hashPasswordResetToken(token);

  const user = await User.findOneAndUpdate(
    {
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: {
        $gt: new Date(),
      },
      isActive: true,
      emailVerified: true,
    },
    {
      $set: {
        passwordResetTokenHash: null,
        passwordResetExpiresAt: null,
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    }
  ).select("+refreshToken");

  if (!user) {
    throw new AppError(
      "Invalid or expired password reset link.",
      400
    );
  }

  user.password = newPassword;
  user.refreshToken = null;

  await user.save();

  return true;
};

/* =====================================================
   Registration OTP Email
===================================================== */

const sendRegistrationOtpEmail = async (
  email,
  otp
) => {
  return sendEmail({
    to: email,

    subject: "Verify your SkillVerse email address",

    text: `
Hello,

Thank you for registering with SkillVerse.

Your email verification code is:

${otp}

This code expires in 10 minutes and can only be used once.

Please do not share this code with anyone.

If you did not initiate this request, ignore this email.

Regards,
SkillVerse Team
    `.trim(),

    html: `
      <div style="font-family:Arial,sans-serif;
                  max-width:600px;
                  margin:auto;
                  color:#1f2937;
                  line-height:1.6;">

        <h2 style="color:#4f46e5;">
          Verify your email address
        </h2>

        <p>Hello,</p>

        <p>
          Thank you for registering with SkillVerse.
        </p>

        <p>Your verification code is:</p>

        <div style="margin:25px 0;
                    padding:18px;
                    background:#f3f4f6;
                    border-radius:10px;
                    text-align:center;">

          <strong style="font-size:30px;
                         letter-spacing:8px;
                         color:#4f46e5;">
            ${otp}
          </strong>

        </div>

        <p>
          This code expires in
          <strong>10 minutes</strong>
          and can only be used once.
        </p>

        <p>
          Please do not share this code with anyone.
        </p>

        <p>
          If you did not initiate this request,
          please ignore this email.
        </p>

        <p>
          Regards,<br>
          <strong>SkillVerse Team</strong>
        </p>
      </div>
    `,
  });
};

/* =====================================================
   Send or Reuse Registration OTP
===================================================== */

const sendRegistrationOtp = async (
  email,
  isResend = false
) => {
  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await User.exists({
    email: normalizedEmail,
  });

  if (existingUser) {
    throw new AppError(
      "This email is already registered. Please login instead.",
      409
    );
  }

  const current = await RegistrationOtp.findOne({
    email: normalizedEmail,
  }).select("+otpHash");

  const now = Date.now();

  const cooldown =
    REGISTRATION_OTP_RESEND_COOLDOWN_SECONDS;

  const remaining = current
    ? Math.max(
        0,
        Math.ceil(
          (
            current.lastSentAt.getTime() +
            cooldown * 1000 -
            now
          ) / 1000
        )
      )
    : 0;

  const activeOtp = Boolean(
    current?.otpHash &&
    !current.verifiedAt &&
    current.expiresAt.getTime() > now
  );

  /* -----------------------------------------------
     Existing OTP on the same or another device
  ----------------------------------------------- */

  if (activeOtp && (!isResend || remaining > 0)) {
    const exhausted =
      current.attempts >= REGISTRATION_OTP_MAX_ATTEMPTS;

    return {
      message: exhausted
        ? "Verification attempt limit reached. Please request a new code when available."
        : "A verification code has already been sent to your email. Enter the code below or request a new one.",

      reused: true,

      resendAfter: remaining,
    };
  }

  /* -----------------------------------------------
     Protect already verified registration
  ----------------------------------------------- */

  if (
    current?.verifiedAt &&
    current.expiresAt.getTime() > now
  ) {
    throw new AppError(
      "Your email has already been verified. Complete registration in the original tab or wait for the verification to expire.",
      400
    );
  }

  /* -----------------------------------------------
     Resend cooldown
  ----------------------------------------------- */

  if (remaining > 0) {
    throw new AppError(
      `Please wait ${remaining} seconds before requesting another code.`,
      429
    );
  }

  /* -----------------------------------------------
     Email-based rate limiting
  ----------------------------------------------- */

  await reserveOtpAttempt(
    normalizedEmail,
    "send",
    5
  );

  /* -----------------------------------------------
     Check for concurrent changes
  ----------------------------------------------- */

  const snapshot = current
    ? {
        _id: current._id,
        otpHash: current.otpHash,
        updatedAt: current.updatedAt,
      }
    : null;

  const changedBeforeSend = snapshot
    ? !(await RegistrationOtp.exists(snapshot))
    : Boolean(
        await RegistrationOtp.exists({
          email: normalizedEmail,
        })
      );

  if (changedBeforeSend) {
    throw new AppError(
      "Verification status changed. Please try again.",
      429
    );
  }

  /* -----------------------------------------------
     Generate a different OTP
  ----------------------------------------------- */

  let otp;

  do {
    otp = generateRegistrationOtp();
  } while (
    current?.otpHash === hashRegistrationSecret(otp)
  );

  /* -----------------------------------------------
     Send the new OTP through Brevo
  ----------------------------------------------- */

  try {
    const info = await sendRegistrationOtpEmail(
      normalizedEmail,
      otp
    );

    if (!info?.accepted?.length) {
      throw new Error("Recipient rejected.");
    }
  } catch {
    throw new AppError(
      "Unable to confirm email delivery. Please try again in a minute. Any previous valid code can still be used.",
      503
    );
  }

  /* -----------------------------------------------
     Save the successfully issued OTP
  ----------------------------------------------- */

  const sentAt = new Date();

  const newRecord = {
    email: normalizedEmail,

    otpHash: hashRegistrationSecret(otp),

    attempts: 0,

    lastSentAt: sentAt,

    verifiedAt: null,

    registrationTokenHash: null,

    expiresAt: new Date(
      sentAt.getTime() +
        REGISTRATION_OTP_EXPIRY_MINUTES * 60 * 1000
    ),
  };

  const changedError = new AppError(
    "Verification changed during email delivery. Please restart verification.",
    400
  );

  if (current) {
    // Replace the previous OTP only if it has
    // not been consumed or replaced concurrently.
    const saved = await RegistrationOtp.findOneAndUpdate(
      {
        _id: current._id,
        otpHash: current.otpHash,
        verifiedAt: current.verifiedAt,
        lastSentAt: current.lastSentAt,
      },
      {
        $set: newRecord,
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    if (!saved) {
      throw changedError;
    }
  } else {
    try {
      await RegistrationOtp.create(newRecord);
    } catch (error) {
      if (error.code === 11000) {
        throw changedError;
      }

      throw error;
    }
  }

  return {
    message: isResend
      ? "A new verification code has been sent. Your previous code is no longer valid."
      : "A verification code has been sent to your email. Please check your inbox and spam folder.",

    reused: false,

    resendAfter: cooldown,
  };
};

/* =====================================================
   Verify Registration OTP
===================================================== */

const verifyRegistrationOtp = async ({
  email,
  otp,
}) => {
  const normalizedEmail = email.trim().toLowerCase();

  const normalizedOtp = otp.trim().toUpperCase();

  const existingUser = await User.exists({
    email: normalizedEmail,
  });

  if (existingUser) {
    throw new AppError(
      "This email is already registered. Please login instead.",
      409
    );
  }

  // Limit verification attempts across multiple devices.
  await reserveOtpAttempt(
    normalizedEmail,
    "verify",
    10
  );

  const now = new Date();

  // Atomically count each verification attempt.
  const otpRecord = await RegistrationOtp.findOneAndUpdate(
    {
      email: normalizedEmail,

      otpHash: { $ne: null },

      expiresAt: { $gt: now },

      verifiedAt: null,

      attempts: {
        $lt: REGISTRATION_OTP_MAX_ATTEMPTS,
      },
    },
    {
      $inc: {
        attempts: 1,
      },
    },
    {
      returnDocument: "after",
    }
  ).select("+otpHash");

  if (!otpRecord || !otpRecord.otpHash) {
    throw new AppError(
      "Your verification code is invalid, expired or has reached its attempt limit. Please request a new code.",
      400
    );
  }

  const incomingHash =
    hashRegistrationSecret(normalizedOtp);

  if (
    !safeHashCompare(
      otpRecord.otpHash,
      incomingHash
    )
  ) {
    const remainingAttempts =
      REGISTRATION_OTP_MAX_ATTEMPTS -
      otpRecord.attempts;

    if (remainingAttempts <= 0) {
      throw new AppError(
        "Maximum verification attempts reached. Please request a new code.",
        400
      );
    }

    throw new AppError(
      `Incorrect verification code. ${remainingAttempts} attempt(s) remaining.`,
      400
    );
  }

  const registrationToken =
    generateRegistrationToken();

  const registrationTokenHash =
    hashRegistrationSecret(registrationToken);

  const registrationExpiresAt = new Date(
    Date.now() +
      REGISTRATION_TOKEN_EXPIRY_MINUTES * 60 * 1000
  );

  // Prevent an old OTP from verifying a newer OTP record.
  const verifiedRecord =
    await RegistrationOtp.findOneAndUpdate(
      {
        _id: otpRecord._id,

        otpHash: incomingHash,

        verifiedAt: null,

        expiresAt: {
          $gt: new Date(),
        },
      },
      {
        $set: {
          otpHash: null,

          verifiedAt: new Date(),

          registrationTokenHash,

          expiresAt: registrationExpiresAt,
        },
      },
      {
        returnDocument: "after",
      }
    );

  if (!verifiedRecord) {
    throw new AppError(
      "This verification code has already been used or replaced. Please use the latest code.",
      400
    );
  }

  return {
    message: "Email verified successfully.",

    registrationToken,
  };
};

/* =====================================================
   Exports
===================================================== */

export default {
  register,
  sendRegistrationOtp,
  verifyRegistrationOtp,
  login,
  refresh,
  logout,
  changePassword,
  forgotPassword,
  resetPassword,
};