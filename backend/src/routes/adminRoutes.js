
import express from "express";
import { supabase } from "../config/Supabase.js";
import {
  authenticateUser,
  authorizeAdmin
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(authenticateUser);
router.use(authorizeAdmin);

const handleError = (res, error, message) => {
  console.error(message, error);

  return res.status(500).json({
    success: false,
    message,
    ...(process.env.NODE_ENV !== "production"
      ? { details: error.message }
      : {})
  });
};

router.get("/dashboard", async (req, res) => {
  try {
    const [
      productsResult,
      ordersResult,
      customersResult,
      paidOrdersResult
    ] = await Promise.all([
      supabase
        .from("products")
        .select("id", { count: "exact", head: true }),

      supabase
        .from("orders")
        .select("id", { count: "exact", head: true }),

      supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "customer"),

      supabase
        .from("orders")
        .select("total_amount")
        .eq("payment_status", "paid")
    ]);

    const errors = [
      productsResult.error,
      ordersResult.error,
      customersResult.error,
      paidOrdersResult.error
    ].filter(Boolean);

    if (errors.length) {
      throw errors[0];
    }

    const totalRevenue =
      paidOrdersResult.data?.reduce(
        (total, order) =>
          total + Number(order.total_amount || 0),
        0
      ) || 0;

    return res.status(200).json({
      success: true,
      stats: {
        totalProducts: productsResult.count || 0,
        totalOrders: ordersResult.count || 0,
        totalCustomers: customersResult.count || 0,
        totalRevenue
      }
    });
  } catch (error) {
    return handleError(
      res,
      error,
      "Unable to load dashboard statistics."
    );
  }
});

router.get("/users", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, email, phone, role, created_at")
      .order("created_at", { ascending: false });

    if (error) throw error;

    return res.status(200).json({
      success: true,
      users: data || []
    });
  } catch (error) {
    return handleError(res, error, "Unable to load users.");
  }
});

router.get("/customers", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, email, phone, role, created_at")
      .eq("role", "customer")
      .order("created_at", { ascending: false });

    if (error) throw error;

    return res.status(200).json({
      success: true,
      customers: data || []
    });
  } catch (error) {
    return handleError(res, error, "Unable to load customers.");
  }
});

router.get("/orders", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    return res.status(200).json({
      success: true,
      orders: data || []
    });
  } catch (error) {
    return handleError(res, error, "Unable to load orders.");
  }
});

router.patch("/orders/:id/status", async (req, res) => {
  const orderId = req.params.id;

  const paymentStatus = String(
    req.body?.payment_status || ""
  ).toLowerCase();

  const allowedStatuses = [
    "pending",
    "paid",
    "cancelled"
  ];

  if (!allowedStatuses.includes(paymentStatus)) {
    return res.status(422).json({
      success: false,
      message:
        "Payment status must be pending, paid, or cancelled."
    });
  }

  try {
    const { data: order, error: orderError } =
      await supabase
        .from("orders")
        .select("id, status, payment_status")
        .eq("id", orderId)
        .maybeSingle();

    if (orderError) throw orderError;

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found."
      });
    }

    const orderStatus =
      paymentStatus === "paid"
        ? "confirmed"
        : paymentStatus === "cancelled"
          ? "cancelled"
          : "pending_payment";

    const { data: updatedOrder, error: updateError } =
      await supabase
        .from("orders")
        .update({
          status: orderStatus,
          payment_status: paymentStatus
        })
        .eq("id", orderId)
        .select("*")
        .single();

    if (updateError) throw updateError;

    return res.status(200).json({
      success: true,
      message: "Order payment status updated successfully.",
      order: updatedOrder
    });
  } catch (error) {
    return handleError(
      res,
      error,
      "Unable to update order payment status."
    );
  }
});

export default router;
