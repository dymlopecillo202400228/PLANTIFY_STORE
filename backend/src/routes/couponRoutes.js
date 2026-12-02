
import express from "express";
import {
  validateCoupon
} from "../controllers/couponController.js";
import {
  authenticateUser
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.post(
  "/validate",
  authenticateUser,
  validateCoupon
);

export default router;
