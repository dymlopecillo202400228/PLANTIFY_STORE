
import { supabase } from "../config/Supabase.js";

export async function calculateCouponDiscount(code, subtotal) {
  const subtotalAmount = Number(subtotal);

  if (
    !Number.isFinite(subtotalAmount) ||
    subtotalAmount < 0
  ) {
    throw new Error("Invalid subtotal.");
  }

  if (!code || typeof code !== "string" || !code.trim()) {
    throw new Error("Please enter a coupon code.");
  }

  const normalizedCode = code.trim().toUpperCase();

  const {
    data: coupon,
    error
  } = await supabase
    .from("coupons")
    .select("*")
    .eq("code", normalizedCode)
    .maybeSingle();

  if (error) {
    console.error("Coupon lookup error:", error.message);
    throw new Error("Unable to validate coupon.");
  }

  if (!coupon) {
    throw new Error("Invalid coupon code.");
  }

  if (!coupon.is_active) {
    throw new Error("This coupon is inactive.");
  }

  const now = new Date();

  if (
    coupon.starts_at &&
    new Date(coupon.starts_at) > now
  ) {
    throw new Error("This coupon is not available yet.");
  }

  if (
    coupon.expires_at &&
    new Date(coupon.expires_at) <= now
  ) {
    throw new Error("This coupon has expired.");
  }

  if (
    coupon.usage_limit !== null &&
    Number(coupon.usage_count) >= Number(coupon.usage_limit)
  ) {
    throw new Error(
      "This coupon has reached its usage limit."
    );
  }

  const minimumOrder = Number(
    coupon.minimum_order_amount || 0
  );

  if (subtotalAmount < minimumOrder) {
    throw new Error(
      `Your order must be at least ₱${minimumOrder.toFixed(2)} to use this coupon.`
    );
  }

  const subtotalCents = Math.round(
    subtotalAmount * 100
  );

  let discountCents = 0;

  if (coupon.discount_type === "percentage") {
    const percentage = Number(coupon.discount_value);

    if (
      !Number.isFinite(percentage) ||
      percentage <= 0 ||
      percentage > 100
    ) {
      throw new Error("Invalid coupon percentage.");
    }

    discountCents = Math.round(
      subtotalCents * percentage / 100
    );
  } else if (coupon.discount_type === "fixed") {
    const fixedAmount = Number(
      coupon.discount_value
    );

    if (
      !Number.isFinite(fixedAmount) ||
      fixedAmount <= 0
    ) {
      throw new Error("Invalid coupon discount.");
    }

    discountCents = Math.round(
      fixedAmount * 100
    );
  } else {
    throw new Error(
      "Invalid coupon discount type."
    );
  }

  if (coupon.maximum_discount !== null) {
    const maximumDiscountCents = Math.round(
      Number(coupon.maximum_discount) * 100
    );

    if (
      !Number.isSafeInteger(maximumDiscountCents) ||
      maximumDiscountCents <= 0
    ) {
      throw new Error(
        "Invalid maximum coupon discount."
      );
    }

    discountCents = Math.min(
      discountCents,
      maximumDiscountCents
    );
  }

  // Discount cannot exceed the order subtotal.
  discountCents = Math.min(
    discountCents,
    subtotalCents
  );

  const discount = discountCents / 100;

  const total =
    (subtotalCents - discountCents) / 100;

  return {
    coupon,
    subtotal: subtotalCents / 100,
    discount,
    total
  };
}
