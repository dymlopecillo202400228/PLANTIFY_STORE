
import express from "express";
import {
  createCheckout
} from "../controllers/paymentController.js";
import {
  handleMayaWebhook
} from "../controllers/webhookController.js";
import {
  authenticateUser
} from "../middleware/authMiddleware.js";
import {
  checkoutIdempotency,
  getCheckoutAttempt
} from "../middleware/checkoutIdempotency.js";

const router = express.Router();

router.get(
  "/attempts/:key",
  authenticateUser,
  getCheckoutAttempt
);

router.post(
  "/checkout",
  authenticateUser,
  checkoutIdempotency,
  createCheckout
);

router.post(
  "/webhook",
  handleMayaWebhook
);

export default router;
