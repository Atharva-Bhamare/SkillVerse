import { body } from "express-validator";

import { stringRequired } from "./common.validator.js";

/* =====================================================
   Reusable Validators
===================================================== */

const emailValidator = () =>
  stringRequired("email", "Email")
    .isEmail()
    .withMessage("Please provide a valid email.")
    .normalizeEmail();

const passwordValidator = (field, label) =>
  stringRequired(field, label)
    .isLength({ min: 8 })
    .withMessage(
      `${label} must be at least 8 characters long.`
    );

const confirmPasswordValidator = (field) =>
  body("confirmPassword")
    .notEmpty()
    .withMessage("Confirm password is required.")
    .bail()
    .custom((value, { req }) => {
      if (value !== req.body[field]) {
        throw new Error("Passwords do not match.");
      }

      return true;
    });

/* =====================================================
   Registration Validator
===================================================== */

export const registerValidator = [
  stringRequired("fullName", "Full name"),

  emailValidator(),

  passwordValidator("password", "Password"),

  confirmPasswordValidator("password"),

  body("registrationToken")
    .notEmpty()
    .withMessage("Email verification is required.")
    .bail()
    .matches(/^[a-f0-9]{64}$/i)
    .withMessage(
      "Invalid registration verification token."
    ),
];

/* =====================================================
   Login Validator
===================================================== */

export const loginValidator = [
  emailValidator(),

  stringRequired("password", "Password"),
];

/* =====================================================
   Forgot Password Validator
===================================================== */

export const forgotPasswordValidator = [
  emailValidator(),
];

/* =====================================================
   Change Password Validator
===================================================== */

export const changePasswordValidator = [
  stringRequired(
    "currentPassword",
    "Current password"
  ),

  passwordValidator(
    "newPassword",
    "New password"
  ),

  confirmPasswordValidator("newPassword"),
];

/* =====================================================
   Reset Password Validator
===================================================== */

export const resetPasswordValidator = [
  body("token")
    .notEmpty()
    .withMessage(
      "Password reset token is required."
    )
    .bail()
    .matches(/^[a-f0-9]{64}$/i)
    .withMessage(
      "Invalid password reset token."
    ),

  passwordValidator(
    "newPassword",
    "New password"
  ),

  confirmPasswordValidator("newPassword"),
];

/* =====================================================
   Send Registration OTP Validator
===================================================== */

export const sendRegistrationOtpValidator = [
  emailValidator(),

  body("isResend")
    .optional()
    .custom((value) => typeof value === "boolean")
    .withMessage("Invalid resend option."),
];

/* =====================================================
   Verify Registration OTP Validator
===================================================== */

export const verifyRegistrationOtpValidator = [
  emailValidator(),

  body("otp")
    .isString()
    .withMessage("Verification code is required.")
    .bail()
    .trim()
    .notEmpty()
    .withMessage("Verification code is required.")
    .bail()
    .matches(/^[A-Za-z0-9]{6}$/)
    .withMessage(
      "Verification code must contain exactly 6 alphanumeric characters."
    ),
];