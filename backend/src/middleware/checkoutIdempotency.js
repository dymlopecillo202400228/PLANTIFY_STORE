
import { createHash } from "node:crypto";
import { supabase } from "../config/Supabase.js";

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

  const userId = req.user.id;

  const fingerprint = createHash("sha256")
    .update(JSON.stringify(req.body || {}))
    .digest("hex");

  const table = () =>
    supabase.from("checkout_attempts");

  try {
    const { error } = await table().insert({
      user_id: userId,
      key,
      fingerprint,
      status: "pending"
    });

    if (error) {
      if (error.code !== "23505") {
        throw error;
      }

      const { data, error: readError } =
        await table()
          .select(
            "fingerprint, response, status_code, status"
          )
          .eq("user_id", userId)
          .eq("key", key)
          .single();

      if (readError) throw readError;

      if (data.fingerprint !== fingerprint) {
        return res.status(409).json({
          success: false,
          code: "IDEMPOTENCY_KEY_REUSED",
          message:
            "This checkout key was already used with different checkout details."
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
          message:
            "This checkout attempt is already closed. Please create a new checkout attempt."
        });
      }

      if (
        data.response &&
        data.status_code &&
        data.status_code < 500
      ) {
        return res
          .status(data.status_code)
          .json(data.response);
      }

      return res.status(409).json({
        success: false,
        code: "CHECKOUT_REQUIRES_RECONCILIATION",
        message:
          "Your previous checkout is still unresolved. Please verify or cancel the previous payment before starting another checkout.",
        order_id: data.response?.order_id || null,
        payment_id: data.response?.payment_id || null,
        checkout_id: data.response?.checkout_id || null,
        payment_status: "pending"
      });
    }

    const originalJson = res.json.bind(res);

    res.json = body => {
      const statusCode = res.statusCode;

      (async () => {
        try {
          if (statusCode < 500) {
            const { error: saveError } =
              await table()
                .update({
                  response: body,
                  status_code: statusCode
                })
                .eq("user_id", userId)
                .eq("key", key);

            if (saveError) {
              throw saveError;
            }
          }

          originalJson(body);
        } catch (saveError) {
          console.error(
            "CHECKOUT SAVE ERROR:",
            saveError.message
          );

          res.status(503);

          originalJson({
            success: false,
            code: "CHECKOUT_REQUIRES_RECONCILIATION",
            message:
              "Checkout requires reconciliation. Please verify the payment status before retrying."
          });
        }
      })();

      return res;
    };

    return next();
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
