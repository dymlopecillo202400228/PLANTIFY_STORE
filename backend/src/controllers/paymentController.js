
import { randomUUID } from "node:crypto";
import { supabase } from "../config/Supabase.js";
import { requestMayaCheckout } from "../services/mayaService.js";

export const createCheckout = async (req, res) => {
  let orderId = null;
  let paymentId = null;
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
        priceCents <= 0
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
    paymentId = randomUUID();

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
          shipping_details: customer
        })
        .select()
        .single();

    if (orderError) throw orderError;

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

    if (itemsError) throw itemsError;

    /*
      Save the payment before requesting Maya.
      This prevents a webhook from arriving before
      the payment record exists.
    */
    const { error: paymentInsertError } =
      await supabase
        .from("payments")
        .insert({
          id: paymentId,
          order_id: orderId,
          provider: "maya",
          amount: total,
          currency: "PHP",
          status: "pending"
        });

    if (paymentInsertError) {
      throw paymentInsertError;
    }

    const result = await requestMayaCheckout(
      total,
      orderId,
      customer,
      checkoutItems
    );

    const checkoutId = result?.checkoutId;
    const checkoutUrl = result?.checkoutUrl;

    if (
      !checkoutId ||
      typeof checkoutUrl !== "string" ||
      !checkoutUrl.startsWith("https://")
    ) {
      throw new Error(
        "Maya did not return a valid checkout session."
      );
    }

    /*
      Attach Maya's checkout reference to the
      existing payment record.
    */
    const { error: paymentUpdateError } =
      await supabase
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

    const { error: attemptUpdateError } =
      await supabase
        .from("checkout_attempts")
        .update({
          status: "pending",
          response: {
            order_id: orderId,
            payment_id: paymentId,
            checkout_id: checkoutId,
            checkoutUrl,
            total,
            payment_status: "pending"
          }
        })
        .eq("user_id", userId)
        .eq("key", idempotencyKey);

    if (attemptUpdateError) {
      throw attemptUpdateError;
    }

    return res.status(200).json({
      success: true,
      message: "Checkout created. Payment is pending verification.",
      cart_cleared: false,
      order_id: orderId,
      payment_id: paymentId,
      checkout_id: checkoutId,
      checkoutUrl,
      checkout_url: checkoutUrl,
      payment_status: "pending",
      total,
      items: checkoutItems,
      order: {
        id: savedOrder.id,
        status: "pending_payment",
        payment_status: "pending",
        total_amount: total
      }
    });
  } catch (error) {
    console.error("CHECKOUT ERROR:", {
      message: error.message,
      code: error.code,
      details: error.details,
      orderId,
      paymentId
    });

    return res.status(503).json({
      success: false,
      message:
        "Checkout could not be completed. Please check your payment status before retrying.",
      order_id: orderId,
      payment_id: paymentId,
      payment_status: "pending"
    });
  }
};
