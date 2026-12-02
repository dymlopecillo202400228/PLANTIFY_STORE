
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import authRoutes from "./src/routes/authRoutes.js";
import productRoutes from "./src/routes/productRoutes.js";
import categoryRoutes from "./src/routes/categoryRoutes.js";
import cartRoutes from "./src/routes/cartRoutes.js";
import orderRoutes from "./src/routes/orderRoutes.js";
import paymentRoutes from "./src/routes/paymentRoutes.js";
import webhookRoutes from "./src/routes/webhookRoutes.js";
import adminRoutes from "./src/routes/adminRoutes.js";
import aiRoutes from "./src/routes/aiRoutes.js";
import profileRoutes from "./src/routes/profileRoutes.js";
import couponRoutes from "./src/routes/couponRoutes.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

const normalizeOrigin = origin =>
  String(origin || "")
    .trim()
    .replace(/\/+$/, "")
    .toLowerCase();

const configuredOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:4173",
  ...(process.env.FRONTEND_URL || "")
    .split(",")
    .map(origin => origin.trim())
    .filter(Boolean)
].map(normalizeOrigin);

const allowedOrigins = [...new Set(configuredOrigins)];

const isAllowedVercelOrigin = origin => {
  try {
    const hostname = new URL(origin).hostname.toLowerCase();

    return (
      hostname === "plantify-store.vercel.app" ||
      (
        hostname.startsWith("plantify-store-") &&
        hostname.endsWith("-dym9.vercel.app")
      )
    );
  } catch {
    return false;
  }
};

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) {
      return callback(null, true);
    }

    const normalizedOrigin = normalizeOrigin(origin);

    if (
      allowedOrigins.includes(normalizedOrigin) ||
      isAllowedVercelOrigin(normalizedOrigin)
    ) {
      return callback(null, true);
    }

    console.error("CORS BLOCKED ORIGIN:", origin);
    console.error("ALLOWED FRONTEND ORIGINS:", allowedOrigins);

    return callback(new Error("Origin not allowed by CORS."));
  },

  methods: [
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS"
  ],

  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "Idempotency-Key",
    "Cache-Control",
    "Pragma",
    "Accept",
    "X-Requested-With"
  ],

  credentials: true,
  optionsSuccessStatus: 204
};

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));

app.use(
  express.json({
    limit: "1mb",
    verify: (req, res, buffer) => {
      req.rawBody = Buffer.from(buffer);
    }
  })
);

app.use(
  express.urlencoded({
    extended: true,
    limit: "1mb"
  })
);

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Plantify API is running"
  });
});

const apiRouter = express.Router();

apiRouter.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Plantify API is healthy",
    timestamp: new Date().toISOString()
  });
});

app.use("/api/v1/coupons", couponRoutes);
apiRouter.use("/auth", authRoutes);
apiRouter.use("/products", productRoutes);
apiRouter.use("/categories", categoryRoutes);
apiRouter.use("/cart", cartRoutes);
apiRouter.use("/orders", orderRoutes);
apiRouter.use("/payments", paymentRoutes);
apiRouter.use("/webhooks", webhookRoutes);
apiRouter.use("/admin", adminRoutes);
apiRouter.use("/ai", aiRoutes);
apiRouter.use("/profile", profileRoutes);

app.use("/api/v1", apiRouter);
app.use("/api", apiRouter);

app.use((req, res) => {
  return res.status(404).json({
    success: false,
    error: {
      code: "NOT_FOUND",
      message: "API route not found."
    }
  });
});

app.use((error, req, res, next) => {
  console.error("SERVER ERROR:", error.message);

  if (res.headersSent) {
    return next(error);
  }

  if (error.message === "Origin not allowed by CORS.") {
    return res.status(403).json({
      success: false,
      error: {
        code: "CORS_ERROR",
        message: error.message
      }
    });
  }

  return res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected server error occurred."
    }
  });
});

app.listen(PORT, () => {
  console.log("==================================");
  console.log("PLANTIFY BACKEND IS RUNNING");
  console.log(`PORT: ${PORT}`);
  console.log(`URL: http://localhost:${PORT}`);
  console.log(`API: http://localhost:${PORT}/api/v1`);
  console.log("ALLOWED ORIGINS:", allowedOrigins);
  console.log("==================================");
});
