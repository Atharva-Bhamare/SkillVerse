import mongoose from "mongoose";
import crypto from "node:crypto";
import AppError from "../utils/AppError.js";

const otpBudgetSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
    },

    times: {
      type: [Date],
      default: [],
    },

    expiresAt: {
      type: Date,
      required: true,
      expires: 0,
    },
  },
  {
    versionKey: false,
  }
);

const RegistrationOtpBudget = mongoose.model(
  "RegistrationOtpBudget",
  otpBudgetSchema
);

const WINDOW_MS = 15 * 60 * 1000;
const SEND_COOLDOWN_MS = 60 * 1000;

export async function reserveOtpAttempt(email, action, limit) {
  const id = crypto
    .createHash("sha256")
    .update(`${action}:${email}`)
    .digest("hex");

  for (let attempt = 0; attempt < 8; attempt++) {
    const record = await RegistrationOtpBudget
      .findById(id)
      .lean();

    const now = Date.now();

    const times = (record?.times || []).filter(
      (time) => time.getTime() > now - WINDOW_MS
    );

    const windowWait =
      times.length >= limit
        ? times[0].getTime() + WINDOW_MS - now
        : 0;

    const cooldownWait =
      action === "send" && times.length
        ? times[times.length - 1].getTime() +
          SEND_COOLDOWN_MS -
          now
        : 0;

    const wait = Math.max(0, windowWait, cooldownWait);

    if (wait > 0) {
      throw new AppError(
        `Please try again in ${Math.ceil(wait / 1000)} seconds.`,
        429
      );
    }

    const data = {
      times: [...times, new Date(now)],
      expiresAt: new Date(now + WINDOW_MS),
    };

    if (record) {
      const result = await RegistrationOtpBudget.updateOne(
        {
          _id: id,
          times: record.times,
        },
        {
          $set: data,
        }
      );

      if (result.matchedCount === 1) {
        return;
      }
    } else {
      try {
        await RegistrationOtpBudget.create({
          _id: id,
          ...data,
        });

        return;
      } catch (error) {
        if (error.code !== 11000) {
          throw error;
        }
      }
    }
  }

  throw new AppError(
    "Please wait a moment and try again.",
    429
  );
}