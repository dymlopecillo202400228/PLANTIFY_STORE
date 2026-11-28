import express from "express";
import { handleMayaWebhook } from "../controllers/webhookController.js";

const router = express.Router();

router.get("/maya", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Maya webhook endpoint is active."
  });
});

router.post(
  "/maya",
  (req, res, next) => {
    console.log("MAYA WEBHOOK RECEIVED:", {
      timestamp: new Date().toISOString(),
      hasSignature: Boolean(
        req.headers["x-maya-webhook-signature"]
      ),
      hasTimestamp: Boolean(
        req.headers["x-maya-webhook-timestamp"]
      )
    });

    next();
  },
  handleMayaWebhook
);

export default router;