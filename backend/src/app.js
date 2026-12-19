
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";

import config from "./config/env.js";

import studentRoutes from "./routes/student.routes.js";
import authRoutes from "./routes/auth.routes.js";
import companyRoutes from "./routes/company.routes.js";
import jobRoutes from "./routes/job.routes.js";
import applicationRoutes from "./routes/application.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import officerApplicationRoutes from "./routes/officerApplication.routes.js";

import notFound from "./middlewares/notFound.middleware.js";
import errorHandler from "./middlewares/error.middleware.js";

const app = express();

if (config.nodeEnv === "production") {
  app.set("trust proxy", 1);
}

/* =====================================================
   Security Middleware
===================================================== */

app.use(helmet());

/* =====================================================
   CORS
===================================================== */

app.use(
  cors({
    origin: config.clientUrl,
    credentials: true,
  })
);

/* =====================================================
   Logging
===================================================== */

if (config.nodeEnv !== "test") {
  app.use(morgan(config.nodeEnv === "production" ? "combined" : "dev"));
}

/* =====================================================
   Body Parsers
===================================================== */

app.use(
  express.json({
    limit: "1mb",
  })
);

app.use(
  express.urlencoded({
    extended: true,
    limit: "100kb",
  })
);

app.use(cookieParser());

/* =====================================================
   Health Check
===================================================== */

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "SkillVerse API is running.",
  });
});

/* =====================================================
   API Routes
===================================================== */

app.use("/api/auth", authRoutes);
app.use("/api/student", studentRoutes);
app.use("/api/companies", companyRoutes);
app.use("/api/jobs", jobRoutes);
app.use("/api/applications", applicationRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/officer-applications", officerApplicationRoutes);

/* =====================================================
   404 Handler
===================================================== */

app.use(notFound);

/* =====================================================
   Global Error Handler
===================================================== */

app.use(errorHandler);

export default app;
