import { reconcilePendingOrder } from "../services/paymentReconciliation.js";
import { createHash } from "node:crypto";
import { supabase } from "../config/Supabase.js";

export async function getCheckoutAttempt(req, res) {
  try {
    const userId = req.user.id;
    const key = req.params.key;

    const { data, error } = await supabase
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

    if (orderId) {
      let { data: order, error: orderError } =
        await supabase
          .from("orders")
          .select("id, user_id, total_amount, status, payment_status")
          .eq("id", orderId)
          .eq("user_id", userId)
          .maybeSingle();

      if (orderError) throw orderError;

      await reconcilePendingOrder(order);
      const refreshed = await supabase.from("orders").select("id, status, payment_status").eq("id", orderId).eq("user_id", userId).maybeSingle();
      if (refreshed.error) throw refreshed.error;
      order = refreshed.data;
      const { data: payment, error: paymentError } =
        await supabase
          .from("payments")
          .select("status, provider_checkout_id")
          .eq("order_id", orderId)
          .eq("provider", "maya")
          .maybeSingle();

      if (paymentError) throw paymentError;

      let verifiedStatus = "pending";
      res.set("Cache-Control", "private, no-store");

      if (
        order &&
        payment?.provider_checkout_id &&
        order.payment_status === payment.status
      ) {
        if (
          order.payment_status === "paid"
        ) {
          verifiedStatus = "completed";
        }

        if (
          ["failed", "cancelled", "expired"].includes(
            order.payment_status
          )
        ) {
          verifiedStatus = order.payment_status;
        }
      }

      return res.status(200).json({
        success: true,
        data: {
          ...data,
          status: verifiedStatus,
          order
        }
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        ...data,
        status: "pending"
      }
    });

  } catch (error) {
    console.error("CHECKOUT STATUS ERROR:", error.message);

    return res.status(503).json({
      success: false,
      message: "Unable to verify checkout attempt."
    });
  }
}

export async function checkoutIdempotency(req, res, next) {
  const key = req.get("Idempotency-Key");

  if (!req.user?.id) {
    return res.status(401).json({
      success: false,
      message: "Please log in."
    });
  }

  if (!key || !/^[a-zA-Z0-9_-]{16,128}$/.test(key)) {
    return res.status(422).json({
      success: false,
      message: "A valid Idempotency-Key is required."
    });
  }

  const user_id = req.user.id;

  const fingerprint = createHash("sha256")
    .update(JSON.stringify(req.body))
    .digest("hex");

  const table = () => supabase.from("checkout_attempts");

  try {
    const { error } = await table().insert({
      user_id,
      key,
      fingerprint,
      status: "pending"
    });

    if (error) {
      if (error.code !== "23505") throw error;

      const { data, error: readError } = await table()
        .select("fingerprint, response, status_code, status")
        .eq("user_id", user_id)
        .eq("key", key)
        .single();

      if (readError) throw readError;

      if (data.fingerprint !== fingerprint) {
        return res.status(409).json({
          success: false,
          message: "Checkout key was used for different details."
        });
      }

      if (
        [
          "paid",
          "completed",
          "cancelled",
          "expired",
          "failed"
        ].includes(data.status)
      ) {
        return res.status(409).json({
          success: false,
          code: "CHECKOUT_CLOSED",
          message: "This checkout attempt is closed."
        });
      }

      if (data.response && data.status_code) {
        return res
          .status(data.status_code)
          .json(data.response);
      }

      return res.status(409).json({
        success: false,
        message: "Checkout is pending verification."
      });
    }

    const send = res.json.bind(res);

    res.json = body => {
      const statusCode = res.statusCode;

      (async () => {
        try {
          if (statusCode < 500) {
            const { error: saveError } = await table()
              .update({
                response: body,
                status_code: statusCode
              })
              .eq("user_id", user_id)
              .eq("key", key);

            if (saveError) throw saveError;
          }

          send(body);

        } catch (error) {
          console.error(
            "CHECKOUT SAVE ERROR:",
            error.message
          );

          res.status(503);

          send({
            success: false,
            message: "Checkout requires reconciliation."
          });
        }
      })();

      return res;
    };

    next();

  } catch (error) {
    console.error(
      "CHECKOUT IDEMPOTENCY ERROR:",
      error.message
    );

    return res.status(503).json({
      success: false,
      message: "Checkout protection unavailable."
    });
  }
}