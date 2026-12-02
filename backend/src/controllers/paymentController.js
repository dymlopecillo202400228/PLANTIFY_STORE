
import { randomUUID } from "node:crypto";
import { supabase } from "../config/Supabase.js";
import { requestMayaCheckout } from "../services/mayaService.js";
import { reconcilePendingOrder } from "../services/paymentReconciliation.js";
import {
  calculateCouponDiscount
} from "../services/couponService.js";

export const createCheckout = async (req, res) => {
  let orderId = null;
  let paymentId = null;
  let checkoutId = null;
  let checkoutUrl = null;
  let idempotencyKey = null;

  try {
    const userId = req.user?.id;
    idempotencyKey = req.get("Idempotency-Key");

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Please log in before checkout."
      });
    }

    if (!idempotencyKey) {
      return res.status(422).json({
        success: false,
        message: "Idempotency-Key is required."
      });
    }

    const customer =
      req.body.customer ||
      req.body.shipping ||
      req.body;

    const requiredFields = [
      "fullName",
      "email",
      "phone",
      "address",
      "city",
      "province",
      "postalCode"
    ];

    for (const field of requiredFields) {
      if (
        typeof customer?.[field] !== "string" ||
        !customer[field].trim()
      ) {
        return res.status(422).json({
          success: false,
          message: `${field} is required.`
        });
      }
    }

    const deliveryAddress = [
      customer.address,
      customer.city,
      customer.province,
      customer.postalCode
    ]
      .map(value => value.trim())
      .filter(Boolean)
      .join(", ");

    const {
      data: cartItems,
      error: cartError
    } = await supabase
      .from("cart_items")
      .select("product_id, quantity")
      .eq("user_id", userId);

    if (cartError) throw cartError;

    if (!cartItems?.length) {
      return res.status(422).json({
        success: false,
        message: "Your shopping cart is empty."
      });
    }

    const quantities = new Map();

    for (const item of cartItems) {
      const quantity = Number(item.quantity);

      if (
        !Number.isSafeInteger(quantity) ||
        quantity < 1
      ) {
        return res.status(422).json({
          success: false,
          message: "Invalid cart quantity."
        });
      }

      const productId = String(item.product_id);

      quantities.set(
        productId,
        (quantities.get(productId) || 0) + quantity
      );
    }

    const {
      data: products,
      error: productError
    } = await supabase
      .from("products")
      .select("id, name, price, stock")
      .in("id", [...quantities.keys()]);

    if (productError) throw productError;

    if (
      !products ||
      products.length !== quantities.size
    ) {
      return res.status(404).json({
        success: false,
        message: "One or more products were not found."
      });
    }

    const checkoutItems = [];
    let subtotalCents = 0;

    for (const product of products) {
      const quantity = quantities.get(
        String(product.id)
      );

      if (Number(product.stock) < quantity) {
        return res.status(409).json({
          success: false,
          message: `Insufficient stock for ${product.name}.`
        });
      }

      const priceCents = Math.round(
        Number(product.price) * 100
      );

      if (
        !Number.isSafeInteger(priceCents) ||
        priceCents <= 0
      ) {
        throw new Error(
          `Invalid price for ${product.name}.`
        );
      }

      const itemSubtotalCents =
        priceCents * quantity;

      if (!Number.isSafeInteger(itemSubtotalCents)) {
        throw new Error("Invalid product subtotal.");
      }

      subtotalCents += itemSubtotalCents;

      checkoutItems.push({
        product_id: product.id,
        name: product.name,
        price: priceCents / 100,
        quantity,
        subtotal: itemSubtotalCents / 100
      });
    }

    if (
      !Number.isSafeInteger(subtotalCents) ||
      subtotalCents <= 0
    ) {
      return res.status(422).json({
        success: false,
        message: "Invalid checkout amount."
      });
    }

    // Original total calculated from Supabase products.
    const subtotalAmount = subtotalCents / 100;

    // Coupon is optional.
    const couponCode =
      typeof req.body.couponCode === "string"
        ? req.body.couponCode.trim()
        : "";

    let discountAmount = 0;
    let finalTotal = subtotalAmount;
    let appliedCoupon = null;

    // Validate the coupon again during checkout.
    if (couponCode) {
      const couponResult =
        await calculateCouponDiscount(
          couponCode,
          subtotalAmount
        );

      appliedCoupon = couponResult.coupon;
      discountAmount = couponResult.discount;
      finalTotal = couponResult.total;
    }

    const finalTotalCents = Math.round(
      finalTotal * 100
    );

    if (
      !Number.isSafeInteger(finalTotalCents) ||
      finalTotalCents < 0
    ) {
      return res.status(422).json({
        success: false,
        message: "Invalid discounted checkout amount."
      });
    }

    orderId = randomUUID();
    paymentId = randomUUID();

    // Create the order with the discounted total.
    const {
      data: savedOrder,
      error: orderError
    } = await supabase
      .from("orders")
      .insert({
        id: orderId,
        user_id: userId,

        customer_name: customer.fullName.trim(),
        customer_email: customer.email.trim(),
        customer_phone: customer.phone.trim(),

        delivery_address: deliveryAddress,
        shipping_address: customer.address.trim(),
        city: customer.city.trim(),
        province: customer.province.trim(),
        postal_code: customer.postalCode.trim(),

        subtotal_amount: subtotalAmount,
        discount_amount: discountAmount,
        coupon_code: appliedCoupon?.code || null,
        coupon_id: appliedCoupon?.id || null,

        total_amount: finalTotal,

        status: "pending_payment",
        payment_status: "pending",

        shipping_details: customer
      })
      .select()
      .single();

    if (orderError) throw orderError;

    // Save the original product prices in order_items.
    const orderItems = checkoutItems.map(item => ({
      order_id: orderId,
      product_id: item.product_id,
      product_name: item.name,
      quantity: item.quantity,
      unit_price: item.price,
      subtotal: item.subtotal
    }));

    const {
      error: itemsError
    } = await supabase
      .from("order_items")
      .insert(orderItems);

    if (itemsError) throw itemsError;

    // Payment amount must equal the discounted order total.
    const {
      error: paymentInsertError
    } = await supabase
      .from("payments")
      .insert({
        id: paymentId,
        order_id: orderId,
        provider: "maya",
        amount: finalTotal,
        currency: "PHP",
        status: "pending"
      });

    if (paymentInsertError) {
      throw paymentInsertError;
    }

    // Send the discounted total to Maya.
    const result = await requestMayaCheckout(
      finalTotal,
      orderId,
      customer,
      checkoutItems
    );

    checkoutId = result?.checkoutId;
    checkoutUrl = result?.checkoutUrl;

    if (
      !checkoutId ||
      typeof checkoutUrl !== "string" ||
      !checkoutUrl.startsWith("https://")
    ) {
      throw new Error(
        "Maya did not return a valid checkout session."
      );
    }

    const {
      error: paymentUpdateError
    } = await supabase
      .from("payments")
      .update({
        provider_checkout_id: checkoutId
      })
      .eq("id", paymentId)
      .eq("order_id", orderId)
      .eq("status", "pending");

    if (paymentUpdateError) {
      throw paymentUpdateError;
    }

    const successResponse = {
      success: true,
      message:
        "Checkout created. Payment is pending verification.",

      cart_cleared: false,

      order_id: orderId,
      payment_id: paymentId,
      checkout_id: checkoutId,

      checkoutUrl,
      checkout_url: checkoutUrl,

      payment_status: "pending",

      subtotal: subtotalAmount,
      discount: discountAmount,
      coupon_code: appliedCoupon?.code || null,
      total: finalTotal,

      items: checkoutItems,

      order: {
        id: savedOrder.id,
        status: "pending_payment",
        payment_status: "pending",

        subtotal_amount: subtotalAmount,
        discount_amount: discountAmount,
        coupon_code: appliedCoupon?.code || null,

        total_amount: finalTotal
      }
    };

    const {
      error: attemptUpdateError
    } = await supabase
      .from("checkout_attempts")
      .update({
        status: "pending",
        response: successResponse,
        status_code: 200
      })
      .eq("user_id", userId)
      .eq("key", idempotencyKey);

    if (attemptUpdateError) {
      throw attemptUpdateError;
    }

    return res.status(200).json(successResponse);
  } catch (error) {
    console.error("CHECKOUT ERROR:", {
      message: error.message,
      code: error.code,
      details: error.details,
      orderId,
      paymentId,
      checkoutId
    });

    const errorResponse = {
      success: false,
      code: "CHECKOUT_REQUIRES_RECONCILIATION",
      message:
        "Checkout could not be completed. Please verify the previous payment before retrying.",
      order_id: orderId,
      payment_id: paymentId,
      checkout_id: checkoutId,
      checkout_url: checkoutUrl,
      payment_status: "pending"
    };

    if (req.user?.id && idempotencyKey) {
      try {
        const {
          error: attemptError
        } = await supabase
          .from("checkout_attempts")
          .update({
            status: "pending",
            response: errorResponse,
            status_code: 503
          })
          .eq("user_id", req.user.id)
          .eq("key", idempotencyKey);

        if (attemptError) {
          console.error(
            "CHECKOUT ATTEMPT UPDATE ERROR:",
            attemptError.message
          );
        }
      } catch (attemptUpdateError) {
        console.error(
          "CHECKOUT ATTEMPT UPDATE ERROR:",
          attemptUpdateError.message
        );
      }
    }

    return res.status(503).json(errorResponse);
  }
};

export async function getCheckoutAttempt(req, res) {
  try {
    const userId = req.user?.id;
    const key = req.params.key;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Please log in."
      });
    }

    const {
      data,
      error
    } = await supabase
      .from("checkout_attempts")
      .select("status, response, status_code")
      .eq("user_id", userId)
      .eq("key", key)
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return res.status(404).json({
        success: false,
        message: "Checkout attempt not found."
      });
    }

    const orderId =
      data.response?.order_id ||
      data.response?.order?.id;

    if (!orderId) {
      return res.status(200).json({
        success: true,
        data: {
          ...data,
          status: data.status || "pending"
        }
      });
    }

    let {
      data: order,
      error: orderError
    } = await supabase
      .from("orders")
      .select(
        "id, user_id, total_amount, status, payment_status"
      )
      .eq("id", orderId)
      .eq("user_id", userId)
      .maybeSingle();

    if (orderError) throw orderError;

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Checkout order was not found."
      });
    }

    await reconcilePendingOrder(order);

    const refreshed = await supabase
      .from("orders")
      .select("id, status, payment_status")
      .eq("id", orderId)
      .eq("user_id", userId)
      .maybeSingle();

    if (refreshed.error) {
      throw refreshed.error;
    }

    order = refreshed.data;

    const {
      data: payment,
      error: paymentError
    } = await supabase
      .from("payments")
      .select("status, provider_checkout_id")
      .eq("order_id", orderId)
      .eq("provider", "maya")
      .maybeSingle();

    if (paymentError) throw paymentError;

    let verifiedStatus = "pending";

    if (
      order &&
      payment &&
      order.payment_status === payment.status
    ) {
      if (order.payment_status === "paid") {
        verifiedStatus = "completed";
      } else if (
        ["failed", "cancelled", "expired"].includes(
          order.payment_status
        )
      ) {
        verifiedStatus = order.payment_status;
      }
    }

    res.set("Cache-Control", "private, no-store");

    if (
      [
        "completed",
        "failed",
        "cancelled",
        "expired"
      ].includes(verifiedStatus)
    ) {
      await supabase
        .from("checkout_attempts")
        .update({
          status: verifiedStatus
        })
        .eq("user_id", userId)
        .eq("key", key);
    }

    return res.status(200).json({
      success: true,
      data: {
        ...data,
        status: verifiedStatus,
        order
      }
    });
  } catch (error) {
    console.error(
      "CHECKOUT STATUS ERROR:",
      error.message
    );

    return res.status(503).json({
      success: false,
      message: "Unable to verify checkout attempt."
    });
  }
}

export const cancelCheckout = async (req, res) => {
  try {
    const userId = req.user?.id;

    const orderId =
      req.body?.orderId ||
      req.body?.order_id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message:
          "Please log in before cancelling checkout."
      });
    }

    if (!orderId) {
      return res.status(422).json({
        success: false,
        message: "Order ID is required."
      });
    }

    const {
      data: order,
      error: orderError
    } = await supabase
      .from("orders")
      .select(
        "id,user_id,status,payment_status,total_amount"
      )
      .eq("id", orderId)
      .eq("user_id", userId)
      .maybeSingle();

    if (orderError) throw orderError;

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found."
      });
    }

    if (
      ["paid", "completed"].includes(
        String(order.payment_status).toLowerCase()
      ) ||
      String(order.status).toLowerCase() === "paid"
    ) {
      return res.status(409).json({
        success: false,
        status: "paid",
        message:
          "This order has already been paid. Please check My Orders."
      });
    }

    if (
      ["cancelled", "canceled"].includes(
        String(order.payment_status).toLowerCase()
      ) ||
      String(order.status).toLowerCase() === "cancelled"
    ) {
      return res.status(200).json({
        success: true,
        status: "cancelled",
        order_id: orderId,
        message: "This checkout is already cancelled."
      });
    }

    const {
      data: payment,
      error: paymentFetchError
    } = await supabase
      .from("payments")
      .select("id,status")
      .eq("order_id", orderId)
      .eq("provider", "maya")
      .maybeSingle();

    if (paymentFetchError) {
      throw paymentFetchError;
    }

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Payment record not found."
      });
    }

    const paymentStatus = String(
      payment.status || ""
    ).toLowerCase();

    if (
      ["paid", "completed"].includes(paymentStatus)
    ) {
      return res.status(409).json({
        success: false,
        status: "paid",
        message:
          "This payment has already been confirmed. Please check My Orders."
      });
    }

    if (
      ["cancelled", "canceled", "failed", "expired"].includes(
        paymentStatus
      )
    ) {
      return res.status(200).json({
        success: true,
        status: paymentStatus,
        order_id: orderId,
        message: "This payment is already closed."
      });
    }

    await reconcilePendingOrder(order);

    const {
      data: verifiedOrder,
      error: verifiedOrderError
    } = await supabase
      .from("orders")
      .select("id,status,payment_status")
      .eq("id", orderId)
      .eq("user_id", userId)
      .maybeSingle();

    if (verifiedOrderError) {
      throw verifiedOrderError;
    }

    if (
      ["paid", "completed"].includes(
        String(verifiedOrder?.payment_status).toLowerCase()
      ) ||
      String(verifiedOrder?.status).toLowerCase() === "paid"
    ) {
      return res.status(409).json({
        success: false,
        status: "paid",
        message:
          "Maya confirmed this payment. Please check My Orders."
      });
    }

    if (
      ["cancelled", "canceled", "failed", "expired"].includes(
        String(verifiedOrder?.payment_status).toLowerCase()
      )
    ) {
      return res.status(200).json({
        success: true,
        status: verifiedOrder.payment_status,
        order_id: orderId,
        message: "This checkout is already closed."
      });
    }

    const {
      error: paymentUpdateError
    } = await supabase
      .from("payments")
      .update({
        status: "cancelled"
      })
      .eq("id", payment.id)
      .eq("status", "pending");

    if (paymentUpdateError) {
      throw paymentUpdateError;
    }

    const {
      data: updatedOrder,
      error: updateOrderError
    } = await supabase
      .from("orders")
      .update({
        status: "cancelled",
        payment_status: "cancelled"
      })
      .eq("id", orderId)
      .eq("user_id", userId)
      .eq("payment_status", "pending")
      .select("id,status,payment_status")
      .maybeSingle();

    if (updateOrderError) {
      throw updateOrderError;
    }

    if (!updatedOrder) {
      return res.status(409).json({
        success: false,
        message:
          "The order status changed. Please verify the payment before cancelling."
      });
    }

    const {
      data: attempts,
      error: attemptsError
    } = await supabase
      .from("checkout_attempts")
      .select("key,response")
      .eq("user_id", userId);

    if (attemptsError) {
      throw attemptsError;
    }

    const matchingAttempt = attempts?.find(attempt => {
      const attemptOrderId =
        attempt.response?.order_id ||
        attempt.response?.orderId ||
        attempt.response?.order?.id;

      return String(attemptOrderId) === String(orderId);
    });

    if (matchingAttempt) {
      const {
        error: attemptUpdateError
      } = await supabase
        .from("checkout_attempts")
        .update({
          status: "cancelled",
          response: {
            ...matchingAttempt.response,
            status: "cancelled",
            payment_status: "cancelled",
            order_id: orderId
          },
          status_code: 200
        })
        .eq("user_id", userId)
        .eq("key", matchingAttempt.key);

      if (attemptUpdateError) {
        throw attemptUpdateError;
      }
    }

    return res.status(200).json({
      success: true,
      status: "cancelled",
      payment_status: "cancelled",
      order_id: orderId,
      message: "Checkout cancelled successfully."
    });
  } catch (error) {
    console.error(
      "CANCEL CHECKOUT ERROR:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Unable to cancel checkout."
    });
  }
};
