  import { createHash } from "node:crypto";
  import { supabase } from "../config/Supabase.js";
  import { verifyMayaWebhook } from "../services/mayaWebhookService.js";
  import { getMayaPayment } from "../services/mayaService.js";

  export const handleMayaWebhook = async (req, res) => {
    try {
      if (!verifyMayaWebhook(req)) {
        return res.status(401).json({
          success: false,
          message: "Invalid Maya webhook signature."
        });
      }

      const payload = req.body;
      const paymentId = payload.id || payload.paymentId;

      if (!paymentId || typeof paymentId !== "string") {
        return res.status(422).json({
          success: false,
          message: "Missing Maya payment ID."
        });
      }

      const eventType = String(
        payload.paymentStatus ||
        payload.status ||
        "UNKNOWN"
      ).toUpperCase();

      const eventId = createHash("sha256")
        .update(`${paymentId}:${eventType}`)
        .digest("hex");

      const { error: eventError } = await supabase
        .from("webhook_events")
        .insert({
          provider: "maya",
          event_id: eventId,
          event_type: eventType,
          processed: false
        });

      if (eventError && eventError.code !== "23505") {
        throw eventError;
      }

      if (eventError?.code === "23505") {
        const { data, error } = await supabase
          .from("webhook_events")
          .select("processed")
          .eq("provider", "maya")
          .eq("event_id", eventId)
          .single();

        if (error) throw error;

        if (data.processed) {
          return res.status(200).json({
            success: true,
            message: "Event already processed."
          });
        }
      }

      const verified = await getMayaPayment(paymentId);

      const orderId = verified.requestReferenceNumber;

      if (!orderId) {
        throw new Error("Missing verified order reference.");
      }

      const { data: payment, error: paymentError } =
        await supabase
          .from("payments")
          .select("*")
          .eq("order_id", orderId)
          .eq("provider", "maya")
          .single();

      if (paymentError) throw paymentError;

      if (
        payment.provider_checkout_id !== paymentId ||
        verified.id !== paymentId
      ) {
        throw new Error("Payment identifier mismatch.");
      }

      const { data: order, error: orderReadError } =
        await supabase
          .from("orders")
          .select("id, user_id, total_amount, status, payment_status")
          .eq("id", orderId)
          .single();

      if (orderReadError) throw orderReadError;

      const amount = Number(
        verified.amount?.value ??
        verified.totalAmount?.value ??
        verified.amount
      );

      const currency =
        verified.currency ||
        verified.amount?.currency ||
        verified.totalAmount?.currency;

      if (
        !Number.isFinite(amount) ||
        amount <= 0 ||
        Math.round(amount * 100) !==
          Math.round(Number(payment.amount) * 100) ||
        Math.round(amount * 100) !==
          Math.round(Number(order.total_amount) * 100) ||
        currency !== "PHP"
      ) {
        throw new Error("Payment amount or currency mismatch.");
      }

      const mayaStatus = String(
        verified.paymentStatus ||
        verified.status ||
        ""
      ).toUpperCase();

      const statuses = {
        PAYMENT_SUCCESS: {
          payment: "paid",
          order: "confirmed",
          checkout: "completed"
        },
        PAYMENT_FAILED: {
          payment: "failed",
          order: "cancelled",
          checkout: "failed"
        },
        PAYMENT_CANCELLED: {
          payment: "cancelled",
          order: "cancelled",
          checkout: "cancelled"
        },
        PAYMENT_EXPIRED: {
          payment: "expired",
          order: "cancelled",
          checkout: "expired"
        }
      };

      const nextStatus = statuses[mayaStatus];

      if (!nextStatus) {
        return res.status(503).json({
          success: false,
          message: "Payment requires reconciliation."
        });
      }

      if (
        payment.status !== "pending" &&
        payment.status !== nextStatus.payment
      ) {
        throw new Error("Conflicting payment status.");
      }

      if (
        order.payment_status !== "pending" &&
        order.payment_status !== nextStatus.payment
      ) {
        throw new Error("Conflicting order payment status.");
      }

      const { error: updateError } = await supabase
        .from("payments")
        .update({
          status: nextStatus.payment
        })
        .eq("id", payment.id)
        .in("status", [
          "pending",
          nextStatus.payment
        ]);

      if (updateError) throw updateError;

      const { data: currentPayment, error: readError } =
        await supabase
          .from("payments")
          .select("status")
          .eq("id", payment.id)
          .single();

      if (readError) throw readError;

      if (currentPayment.status !== nextStatus.payment) {
        throw new Error("Payment requires reconciliation.");
      }

      const { error: orderError } = await supabase
        .from("orders")
        .update({
          payment_status: nextStatus.payment,
          status: nextStatus.order
        })
        .eq("id", orderId)
        .eq("status", "pending_payment")
        .eq("payment_status", "pending");

      if (orderError) throw orderError;

      const { data: currentOrder, error: currentOrderError } =
        await supabase
          .from("orders")
          .select("payment_status")
          .eq("id", orderId)
          .single();

      if (currentOrderError) throw currentOrderError;

      if (currentOrder.payment_status !== nextStatus.payment) {
        throw new Error("Order requires reconciliation.");
      }

      const { error: checkoutError } = await supabase
        .from("checkout_attempts")
        .update({
          status: nextStatus.checkout
        })
        .eq("user_id", order.user_id)
        .eq("response->>order_id", orderId);

      if (checkoutError) throw checkoutError;

      const { error: processedError } = await supabase
        .from("webhook_events")
        .update({
          processed: true
        })
        .eq("provider", "maya")
        .eq("event_id", eventId);

      if (processedError) throw processedError;

      console.log("MAYA WEBHOOK PROCESSED:", {
        orderId,
        paymentStatus: nextStatus.payment,
        checkoutStatus: nextStatus.checkout
      });

      return res.status(200).json({
        success: true,
        message: "Webhook processed successfully."
      });

    } catch (error) {
      console.error("MAYA WEBHOOK ERROR:", {
        code: error.code,
        message: error.message,
        details: error.details
      });

      return res.status(503).json({
        success: false,
        message: "Unable to process Maya webhook."
      });
    }
  };