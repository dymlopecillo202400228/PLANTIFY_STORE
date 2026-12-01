
import { supabase } from "../config/Supabase.js";
import { getMayaPaymentsByReference } from "./mayaService.js";

const running = new Map();
const checked = new Map();

const statusMap = {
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

async function reconcile(order) {
  if (
    !order?.id ||
    order.status !== "pending_payment" ||
    order.payment_status !== "pending"
  ) {
    return;
  }

  const { data: payment, error: paymentError } =
    await supabase
      .from("payments")
      .select("*")
      .eq("order_id", order.id)
      .eq("provider", "maya")
      .maybeSingle();

  if (paymentError) throw paymentError;

  if (!payment || payment.status !== "pending") {
    return;
  }

  const transactions =
    await getMayaPaymentsByReference(order.id);

  if (!Array.isArray(transactions) || !transactions.length) {
    return;
  }

  const matchingTransactions = transactions.filter(
    transaction =>
      String(transaction.requestReferenceNumber || "") ===
      String(order.id)
  );

  if (!matchingTransactions.length) {
    console.warn("MAYA RECONCILIATION: No matching reference", {
      orderId: order.id
    });
    return;
  }

  const validTransactions = matchingTransactions.filter(
    transaction => {
      const amount = Number(
        transaction.amount?.value ??
        transaction.totalAmount?.value ??
        transaction.amount
      );

      const currency =
        transaction.currency ||
        transaction.amount?.currency ||
        transaction.totalAmount?.currency;

      return (
        currency === "PHP" &&
        Number.isFinite(amount) &&
        Math.round(amount * 100) ===
          Math.round(Number(order.total_amount) * 100) &&
        Math.round(amount * 100) ===
          Math.round(Number(payment.amount) * 100)
      );
    }
  );

  if (!validTransactions.length) {
    throw new Error(
      "Maya transaction amount or currency mismatch."
    );
  }

  let verified = null;

  const storedCheckoutId =
    String(payment.provider_checkout_id || "");

  if (storedCheckoutId) {
    verified = validTransactions.find(transaction => {
      const transactionIds = [
        transaction.id,
        transaction.paymentId,
        transaction.checkoutId
      ]
        .filter(Boolean)
        .map(String);

      return transactionIds.includes(storedCheckoutId);
    });
  }

  if (!verified) {
    if (validTransactions.length === 1) {
      verified = validTransactions[0];
    } else {
      const successfulTransactions =
        validTransactions.filter(transaction =>
          String(
            transaction.paymentStatus ||
            transaction.status ||
            ""
          ).toUpperCase() === "PAYMENT_SUCCESS"
        );

      if (successfulTransactions.length === 1) {
        verified = successfulTransactions[0];
      } else {
        console.warn(
          "MAYA RECONCILIATION: Multiple matching transactions",
          {
            orderId: order.id,
            count: validTransactions.length
          }
        );

        return;
      }
    }
  }

  const mayaStatus = String(
    verified.paymentStatus ||
    verified.status ||
    ""
  ).toUpperCase();

  const next = statusMap[mayaStatus];

  if (!next) {
    console.log("MAYA PAYMENT NOT FINAL:", {
      orderId: order.id,
      mayaStatus
    });

    return;
  }

  const transactionId =
    verified.id ||
    verified.paymentId ||
    verified.checkoutId;

  if (!transactionId) {
    throw new Error(
      "Maya transaction has no payment identifier."
    );
  }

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
    verified.requestReferenceNumber !== order.id ||
    currency !== "PHP" ||
    !Number.isFinite(amount) ||
    Math.round(amount * 100) !==
      Math.round(Number(order.total_amount) * 100) ||
    Math.round(amount * 100) !==
      Math.round(Number(payment.amount) * 100)
  ) {
    throw new Error(
      "Maya reference, amount, or currency mismatch."
    );
  }

  if (
    !["pending", next.payment].includes(payment.status)
  ) {
    throw new Error(
      "Conflicting payment status; manual review required."
    );
  }

  const { error: paymentUpdateError } =
    await supabase
      .from("payments")
      .update({
        status: next.payment
      })
      .eq("id", payment.id)
      .eq("status", "pending");

  if (paymentUpdateError) {
    throw paymentUpdateError;
  }

  const { data: currentPayment, error: paymentReadError } =
    await supabase
      .from("payments")
      .select("status")
      .eq("id", payment.id)
      .single();

  if (paymentReadError) throw paymentReadError;

  if (currentPayment.status !== next.payment) {
    throw new Error(
      "Payment update could not be verified."
    );
  }

  const { error: orderUpdateError } =
    await supabase
      .from("orders")
      .update({
        status: next.order,
        payment_status: next.payment
      })
      .eq("id", order.id)
      .eq("user_id", order.user_id)
      .eq("status", "pending_payment")
      .eq("payment_status", "pending");

  if (orderUpdateError) {
    throw orderUpdateError;
  }

  const { data: updatedOrder, error: orderReadError } =
    await supabase
      .from("orders")
      .select("status,payment_status")
      .eq("id", order.id)
      .single();

  if (orderReadError) throw orderReadError;

  if (updatedOrder.payment_status !== next.payment) {
    throw new Error(
      "Order update could not be verified."
    );
  }

  const { data: attempts, error: attemptsError } =
    await supabase
      .from("checkout_attempts")
      .select("key,response")
      .eq("user_id", order.user_id);

  if (attemptsError) throw attemptsError;

  const matchingAttempt = attempts?.find(attempt =>
    attempt.response?.order_id === order.id ||
    attempt.response?.order?.id === order.id
  );

  if (matchingAttempt) {
    const { error: attemptUpdateError } =
      await supabase
        .from("checkout_attempts")
        .update({
          status: next.checkout
        })
        .eq("user_id", order.user_id)
        .eq("key", matchingAttempt.key);

    if (attemptUpdateError) {
      throw attemptUpdateError;
    }
  }

  console.log("MAYA PAYMENT RECONCILED:", {
    orderId: order.id,
    paymentStatus: next.payment,
    mayaStatus
  });
}

export async function reconcilePendingOrder(order) {
  if (
    !order ||
    order.status !== "pending_payment" ||
    order.payment_status !== "pending"
  ) {
    return;
  }

  if (running.has(order.id)) {
    return running.get(order.id);
  }

  const lastChecked = checked.get(order.id);

  if (
    lastChecked &&
    Date.now() - lastChecked < 15000
  ) {
    return;
  }

  if (checked.size > 1000) {
    checked.clear();
  }

  const task = reconcile(order)
    .then(() => {
      checked.set(order.id, Date.now());
    })
    .catch(error => {
      checked.delete(order.id);

      console.error("PAYMENT RECONCILIATION ERROR:", {
        orderId: order.id,
        message: error.message,
        status: error.response?.status
      });
    })
    .finally(() => {
      running.delete(order.id);
    });

  running.set(order.id, task);

  return task;
}
