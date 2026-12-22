import nodemailer from "nodemailer";

import config from "../config/env.js";
import logger from "../config/logger.js";

/* =====================================================
   SMTP Transporter
===================================================== */

const transporter = nodemailer.createTransport({
  host: config.smtpHost,
  port: config.smtpPort,

  secure: config.smtpPort === 465,

  requireTLS: config.smtpPort !== 465,

  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 20000,

  auth: {
    user: config.smtpUser,
    pass: config.smtpPass,
  },
});

/* =====================================================
   Verify SMTP Connection
===================================================== */

export const verifyEmailConnection = async () => {
  try {
    await transporter.verify();

    logger.info(
      "Email service connected successfully to SMTP server."
    );

    return true;
  } catch (error) {
    logger.error("Email service SMTP connection failed.", {
      code: error.code,
      command: error.command,
    });

    throw new Error(
      "Unable to connect to the email server."
    );
  }
};

/* =====================================================
   Send Email
===================================================== */

export const sendEmail = async ({
  to,
  subject,
  text,
  html,
}) => {
  try {
    if (!to || !subject || (!text && !html)) {
      throw new Error(
        "Recipient, subject and email content are required."
      );
    }

    const info = await transporter.sendMail({
      from: config.emailFrom,
      to,
      subject,
      text,
      html,
    });

    if (!info.accepted?.length) {
      throw new Error(
        "SMTP server rejected the recipient."
      );
    }

    logger.info("Email accepted by SMTP server.", {
      messageId: info.messageId,
    });

    return {
      messageId: info.messageId,
      accepted: info.accepted,
    };
  } catch (error) {
    logger.error("Email delivery failed.", {
      code: error.code,
      command: error.command,
    });

    throw error;
  }
};

const emailService = {
  verifyEmailConnection,
  sendEmail,
};

export default emailService;