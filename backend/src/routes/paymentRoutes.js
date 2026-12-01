
import express from "express";
import { authenticateUser } from "../middleware/authMiddleware.js";
import { checkoutIdempotency } from "../middleware/checkoutIdempotency.js";

import {
  createCheckout,
  getCheckoutAttempt,
  cancelCheckout
} from "../controllers/paymentController.js";

import { handleMayaWebhook } from "../controllers/webhookController.js";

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
  "/cancel",
  authenticateUser,
  cancelCheckout
);

router.post(
  "/webhook",
  handleMayaWebhook
);

export default router;
