
import {
  calculateCouponDiscount
} from "../services/couponService.js";

export const validateCoupon = async (req, res) => {
  try {
    const { code, subtotal } = req.body;

    if (!code) {
      return res.status(400).json({
        success: false,
        message: "Please enter a coupon code."
      });
    }

    if (subtotal === undefined || subtotal === null) {
      return res.status(400).json({
        success: false,
        message: "Subtotal is required."
      });
    }

    const result = await calculateCouponDiscount(
      code,
      Number(subtotal)
    );

    return res.status(200).json({
      success: true,
      message: "Coupon applied successfully.",
      coupon: {
        id: result.coupon.id,
        code: result.coupon.code,
        discount_type: result.coupon.discount_type,
        discount_value: result.coupon.discount_value
      },
      subtotal: result.subtotal,
      discount: result.discount,
      total: result.total
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message || "Coupon validation failed."
    });
  }
};
