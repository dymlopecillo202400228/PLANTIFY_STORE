import { randomUUID } from "node:crypto";
import { supabase } from "../config/Supabase.js";
import { getMayaPaymentsByReference } from "./mayaService.js";

const running = new Map();
const checked = new Map();
const states = {
  PAYMENT_SUCCESS: ["paid", "confirmed", "completed"],
  PAYMENT_FAILED: ["failed", "cancelled", "failed"],
  PAYMENT_CANCELLED: ["cancelled", "cancelled", "cancelled"],
  PAYMENT_EXPIRED: ["expired", "cancelled", "expired"]
};

async function reconcile(order) {
  const { data: payment, error } = await supabase.from("payments").select("*").eq("order_id", order.id).eq("provider", "maya").maybeSingle();
  if (error) throw error;
  const transactions = await getMayaPaymentsByReference(order.id);
  if (transactions.length !== 1) return;
  const verified = transactions[0];
  const id = verified.id;
  const amount = Number(verified.amount?.value ?? verified.totalAmount?.value ?? verified.amount);
  const currency = verified.currency || verified.amount?.currency || verified.totalAmount?.currency;
  const next = states[String(verified.paymentStatus || verified.status || "").toUpperCase()];
  if (!next) return;
  if (!id || verified.requestReferenceNumber !== order.id || currency !== "PHP" || !Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) !== Math.round(Number(order.total_amount) * 100)) throw new Error("Maya reference or amount mismatch.");
  if (payment && (payment.provider_checkout_id !== id || Math.round(Number(payment.amount) * 100) !== Math.round(amount * 100))) throw new Error("Stored payment mismatch.");
  if (!["pending", next[0]].includes(order.payment_status) || (payment && !["pending", next[0]].includes(payment.status))) throw new Error("Conflicting payment status; manual review required.");
  if (!payment) {
    const { error: insertError } = await supabase.from("payments").insert({ id: randomUUID(), order_id: order.id, provider: "maya", provider_checkout_id: id, amount, currency: "PHP", status: next[0] });
    if (insertError) throw insertError;
  } else {
    const { error: updateError } = await supabase.from("payments").update({ status: next[0] }).eq("id", payment.id).in("status", ["pending", next[0]]);
    if (updateError) throw updateError;
  }
  const { data: current, error: readError } = await supabase.from("payments").select("status").eq("order_id", order.id).eq("provider", "maya").single();
  if (readError || current?.status !== next[0]) throw readError || new Error("Payment update conflict.");
  const { error: orderError } = await supabase.from("orders").update({ status: next[1], payment_status: next[0] }).eq("id", order.id).eq("user_id", order.user_id).eq("status", "pending_payment").in("payment_status", ["pending", next[0]]);
  if (orderError) throw orderError;
  const { data: updated, error: verifyError } = await supabase.from("orders").select("payment_status").eq("id", order.id).single();
  if (verifyError || updated?.payment_status !== next[0]) throw verifyError || new Error("Order update conflict.");
  const { error: attemptError } = await supabase.from("checkout_attempts").update({ status: next[2] }).eq("user_id", order.user_id).eq("response->>order_id", order.id);
  if (attemptError) throw attemptError;
}

export async function reconcilePendingOrder(order) {
  if (!order || order.status !== "pending_payment") return;
  if (running.has(order.id)) return running.get(order.id);
  if (Date.now() - (checked.get(order.id) || 0) < 15000) return;
  if (checked.size > 1000) checked.clear();
  checked.set(order.id, Date.now());
  const task = reconcile(order).catch(error => {
    console.error("PAYMENT RECONCILIATION:", order.id, error.message);
  }).finally(() => running.delete(order.id));
  running.set(order.id, task);
  return task;
}
