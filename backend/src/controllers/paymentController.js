import { randomUUID } from "node:crypto";
import { supabase } from "../config/Supabase.js";
import { requestMayaCheckout } from "../services/mayaService.js";

export const createCheckout = async (req, res) => {
  let orderId = null;
  let checkoutId = null;

  try {
    const userId = req.user?.id;
    const idempotencyKey = req.get("Idempotency-Key");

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

    const { data: cartItems, error: cartError } =
      await supabase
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

    const { data: products, error: productError } =
      await supabase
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
    let totalCents = 0;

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
        priceCents < 0
      ) {
        throw new Error(
          `Invalid price for ${product.name}.`
        );
      }

      const subtotalCents = priceCents * quantity;

      if (!Number.isSafeInteger(subtotalCents)) {
        throw new Error("Invalid product subtotal.");
      }

      totalCents += subtotalCents;

      checkoutItems.push({
        product_id: product.id,
        name: product.name,
        price: priceCents / 100,
        quantity,
        subtotal: subtotalCents / 100
      });
    }

    if (
      !Number.isSafeInteger(totalCents) ||
      totalCents <= 0
    ) {
      return res.status(422).json({
        success: false,
        message: "Invalid checkout amount."
      });
    }

    const total = totalCents / 100;

    orderId = randomUUID();

    const { data: savedOrder, error: orderError } =
      await supabase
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
          total_amount: total,
          status: "pending_payment",
          payment_status: "pending",
          shipping_details: customer,
          created_at: new Date().toISOString()
        })
        .select()
        .single();

    if (orderError) {
      console.error("SAVE ORDER ERROR:", orderError);
      throw orderError;
    }

    console.log("ORDER SAVED:", orderId);
    console.log("TOTAL:", total);

    const orderItems = checkoutItems.map(item => ({
      order_id: orderId,
      product_id: item.product_id,
      product_name: item.name,
      quantity: item.quantity,
      unit_price: item.price,
      subtotal: item.subtotal
    }));

    const { error: itemsError } = await supabase
      .from("order_items")
      .insert(orderItems);

    if (itemsError) {
      console.error("SAVE ORDER ITEMS ERROR:", itemsError);

      const { error: cleanupError } = await supabase
        .from("orders")
        .delete()
        .eq("id", orderId)
        .eq("user_id", userId)
        .eq("status", "pending_payment");

      if (cleanupError) {
        console.error("ORDER CLEANUP ERROR:", cleanupError);
      }

      throw itemsError;
    }

    console.log("ORDER ITEMS SAVED:", orderItems.length);

    const { data: attempt, error: attemptError } =
      await supabase
        .from("checkout_attempts")
        .update({
          status: "pending",
          response: {
            order_id: orderId,
            total,
            payment_status: "pending"
          }
        })
        .eq("user_id", userId)
        .eq("key", idempotencyKey)
        .eq("status", "pending")
        .select("key")
        .single();

    if (attemptError || !attempt) {
      throw attemptError ||
        new Error("Checkout attempt not found.");
    }

    const result = await requestMayaCheckout(
      total,
      orderId,
      customer,
      checkoutItems
    );

    checkoutId = result?.checkoutId;

    if (
      !checkoutId ||
      typeof result?.checkoutUrl !== "string" ||
      !result.checkoutUrl.startsWith("https://")
    ) {
      throw new Error(
        "Maya did not return a valid checkout session."
      );
    }

    console.log("MAYA CHECKOUT CREATED");
    console.log("ORDER ID:", orderId);
    console.log("CHECKOUT ID:", checkoutId);

    const { error: referenceError } = await supabase
      .from("checkout_attempts")
      .update({
        response: {
          order_id: orderId,
          checkout_id: checkoutId,
          checkoutUrl: result.checkoutUrl,
          total,
          payment_status: "pending"
        }
      })
      .eq("user_id", userId)
      .eq("key", idempotencyKey);

    if (referenceError) {
      console.error(
        "CHECKOUT REFERENCE ERROR:",
        referenceError
      );

      throw referenceError;
    }

    const { data: savedPayment, error: paymentError } =
      await supabase
        .from("payments")
        .insert({
          id: randomUUID(),
          order_id: orderId,
          provider: "maya",
          provider_checkout_id: checkoutId,
          amount: total,
          currency: "PHP",
          status: "pending"
        })
        .select()
        .single();

    if (paymentError) {
      console.error("SAVE PAYMENT ERROR:", {
        code: paymentError.code,
        message: paymentError.message,
        details: paymentError.details,
        hint: paymentError.hint,
        orderId,
        checkoutId
      });

      throw paymentError;
    }

    if (!savedPayment?.id) {
      throw new Error("Payment record was not saved.");
    }

    console.log("PAYMENT RECORD SAVED");
    console.log("PAYMENT ID:", savedPayment.id);
    console.log("PAYMENT STATUS:", savedPayment.status);

    const responseData = {
      success: true,
      message: "Checkout created successfully.",
      cart_cleared: false,
      order_id: orderId,
      payment_id: savedPayment.id,
      checkout_id: checkoutId,
      checkoutUrl: result.checkoutUrl,
      checkout_url: result.checkoutUrl,
      payment_status: "pending",
      total,
      items: checkoutItems,
      order: {
        id: savedOrder.id,
        status: savedOrder.status,
        payment_status: savedOrder.payment_status,
        total_amount: savedOrder.total_amount
      }
    };

    return res.status(200).json(responseData);

  } catch (error) {
    console.error("==============================");

    console.error("CHECKOUT ERROR:", {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
      orderId,
      checkoutId
    });

    console.error("==============================");

    return res.status(503).json({
      success: false,
      message: "Checkout requires verification before retrying."
    });
  }
};