import authService from "../services/auth.service.js";

import {
  buildUserResponse,
} from "../transformers/auth.transformer.js";

import asyncHandler from "../utils/asyncHandler.js";

import {
  sendCreated,
  sendSuccess,
} from "../utils/apiResponse.js";

/* =====================================================
   Authentication Response
===================================================== */

function sessionData(result) {
  return {
    user: buildUserResponse(result.user),
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
  };
}

/* =====================================================
   Register
===================================================== */

export const register = asyncHandler(
  async (req, res) => {
    const result = await authService.register(req.body);

    return sendCreated(
      res,
      "User registered successfully.",
      sessionData(result)
    );
  }
);

/* =====================================================
   Login
===================================================== */

export const login = asyncHandler(
  async (req, res) => {
    const result = await authService.login(req.body);

    return sendSuccess(
      res,
      200,
      "Login successful.",
      sessionData(result)
    );
  }
);

/* =====================================================
   Refresh Token
===================================================== */

export const refresh = asyncHandler(
  async (req, res) => {
    const result = await authService.refresh(
      req.body.refreshToken
    );

    return sendSuccess(
      res,
      200,
      "Access token refreshed successfully.",
      sessionData(result)
    );
  }
);

/* =====================================================
   Logout
===================================================== */

export const logout = asyncHandler(
  async (req, res) => {
    await authService.logout(req.user._id);

    return sendSuccess(
      res,
      200,
      "Logout successful."
    );
  }
);

/* =====================================================
   Current User
===================================================== */

export const me = asyncHandler(
  async (req, res) => {
    return sendSuccess(
      res,
      200,
      "Current user retrieved successfully.",
      buildUserResponse(req.user)
    );
  }
);

/* =====================================================
   Change Password
===================================================== */

export const changePassword = asyncHandler(
  async (req, res) => {
    await authService.changePassword(
      req.user._id,
      req.body
    );

    return sendSuccess(
      res,
      200,
      "Password changed successfully. Please login again."
    );
  }
);

/* =====================================================
   Forgot Password
===================================================== */

export const forgotPassword = asyncHandler(
  async (req, res) => {
    const result = await authService.forgotPassword(
      req.body.email
    );

    return sendSuccess(
      res,
      200,
      result.message
    );
  }
);

/* =====================================================
   Reset Password
===================================================== */

export const resetPassword = asyncHandler(
  async (req, res) => {
    await authService.resetPassword(req.body);

    return sendSuccess(
      res,
      200,
      "Password reset successfully. Please login with your new password."
    );
  }
);

/* =====================================================
   Send Registration OTP
===================================================== */

export const sendRegistrationOtp = asyncHandler(
  async (req, res) => {
    const { email, isResend } = req.body;

    const result = await authService.sendRegistrationOtp(
      email,
      isResend === true
    );

    return sendSuccess(
      res,
      200,
      result.message,
      {
        reused: result.reused,
        resendAfter: result.resendAfter,
      }
    );
  }
);

/* =====================================================
   Verify Registration OTP
===================================================== */

export const verifyRegistrationOtp = asyncHandler(
  async (req, res) => {
    const result = await authService.verifyRegistrationOtp(
      req.body
    );

    return sendSuccess(
      res,
      200,
      result.message,
      {
        registrationToken: result.registrationToken,
      }
    );
  }
);