import { reconcilePendingOrder } from "../services/paymentReconciliation.js";
import { supabase } from "../config/Supabase.js";

const orderSelection = `
  *,
  order_items (
    *,
    products (
      id,
      name,
      image_url
    )
  )
`;

export const getMyOrders = async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Please log in."
      });
    }

    let { data, error } = await supabase
      .from("orders")
      .select(orderSelection)
      .eq("user_id", userId)
      .order("created_at", {
        ascending: false
      });

    if (error) throw error;

    const pending = (data || []).filter(order => order.status === "pending_payment").slice(0, 5);
    if (pending.length) {
      await Promise.all(pending.map(reconcilePendingOrder));
      const refreshed = await supabase.from("orders").select(orderSelection).eq("user_id", userId).order("created_at", { ascending: false });
      if (refreshed.error) throw refreshed.error;
      data = refreshed.data;
    }
    res.set("Cache-Control", "private, no-store");
    return res.status(200).json({
      success: true,
      orders: data || []
    });

  } catch (error) {
    console.error("GET ORDERS ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to load your orders."
    });
  }
};

export const getOrderById = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { id } = req.params;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Please log in."
      });
    }

    let { data, error } = await supabase
      .from("orders")
      .select(orderSelection)
      .eq("id", id)
      .eq("user_id", userId)
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return res.status(404).json({
        success: false,
        message: "Order not found."
      });
    }

    await reconcilePendingOrder(data);
    const refreshed = await supabase.from("orders").select(orderSelection).eq("id", id).eq("user_id", userId).single();
    if (refreshed.error) throw refreshed.error;
    res.set("Cache-Control", "private, no-store");
    return res.status(200).json({
      success: true,
      order: refreshed.data
    });

  } catch (error) {
    console.error("GET ORDER ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve order."
    });
  }
};

export const cancelOrder = async (req, res) => {
  try {
    const userId = req.user?.id;
    const { id } = req.params;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Please log in."
      });
    }

    const { data: order, error } = await supabase
      .from("orders")
      .select("*")
      .eq("id", id)
      .eq("user_id", userId)
      .maybeSingle();

    if (error) throw error;

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found."
      });
    }

    if (
      order.status !== "pending_payment" ||
      order.payment_status !== "pending"
    ) {
      return res.status(409).json({
        success: false,
        message: "Only unpaid orders can be cancelled."
      });
    }

    return res.status(409).json({
      success: false,
      message: "Payment cancellation requires Maya verification."
    });

  } catch (error) {
    console.error("CANCEL ORDER ERROR:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to cancel order."
    });
  }
};