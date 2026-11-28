import axios from "axios";

const getMayaBaseUrl = () =>
  (
    process.env.MAYA_BASE_URL ||
    "https://pg-sandbox.paymaya.com"
  ).replace(/\/+$/, "");

const getFrontendUrl = () =>
  (
    process.env.FRONTEND_URL ||
    "http://localhost:5173"
  ).replace(/\/+$/, "");

function getAuthorization(key) {
  if (!key || !key.trim()) {
    throw new Error("Missing Maya API key.");
  }

  return (
    "Basic " +
    Buffer.from(`${key.trim()}:`).toString("base64")
  );
}

function handleMayaError(error) {
  const status = error.response?.status;
  const details = error.response?.data;

  console.error("MAYA API ERROR:", {
    status,
    code: error.code,
    message: error.message
  });

  if (status === 401 || status === 403) {
    throw new Error(
      "Maya rejected your API credentials."
    );
  }

  if (status === 400 || status === 422) {
    throw new Error(
      details?.message ||
      "Maya rejected the payment information."
    );
  }

  if ([502, 503, 504].includes(status)) {
    throw new Error(
      "Maya payment service is temporarily unavailable."
    );
  }

  if (status === 429) {
    throw new Error(
      "Too many requests to Maya."
    );
  }

  if (error.code === "ECONNABORTED") {
    throw new Error(
      "Maya request timed out. Payment verification is required."
    );
  }

  if (error.code === "ENOTFOUND") {
    throw new Error(
      "Cannot connect to Maya API."
    );
  }

  throw new Error(
    details?.message ||
    error.message ||
    "Unable to connect to Maya."
  );
}

export async function createMayaCheckout(payload) {
  const publicKey =
    process.env.MAYA_PUBLIC_KEY?.trim();

  if (!publicKey) {
    throw new Error(
      "MAYA_PUBLIC_KEY is missing."
    );
  }

  const endpoint =
    `${getMayaBaseUrl()}/checkout/v1/checkouts`;

  try {
    const response = await axios.post(
      endpoint,
      payload,
      {
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: getAuthorization(publicKey)
        },
        timeout: 30000
      }
    );

    return response.data;

  } catch (error) {
    handleMayaError(error);
  }
}

export async function requestMayaCheckout(
  total,
  orderId,
  customer,
  items
) {
  if (
    !customer ||
    !orderId ||
    !Array.isArray(items) ||
    items.length === 0
  ) {
    throw new Error(
      "Invalid checkout information."
    );
  }

  const amount = Number(total);

  if (
    !Number.isFinite(amount) ||
    amount <= 0
  ) {
    throw new Error(
      "Invalid checkout amount."
    );
  }

  const fullName = String(
    customer.fullName || ""
  ).trim();

  if (!fullName) {
    throw new Error(
      "Customer full name is required."
    );
  }

  const nameParts = fullName.split(/\s+/);

  const firstName = nameParts[0];

  const lastName =
    nameParts.slice(1).join(" ") ||
    firstName;

  const address = {
    line1: String(
      customer.address || ""
    ).trim(),

    city: String(
      customer.city || ""
    ).trim(),

    state: String(
      customer.province || ""
    ).trim(),

    zipCode: String(
      customer.postalCode || ""
    ).trim(),

    countryCode: "PH"
  };

  const checkoutItems = items.map(item => {
    const price = Number(item.price);
    const quantity = Number(item.quantity);

    if (
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isSafeInteger(quantity) ||
      quantity <= 0
    ) {
      throw new Error(
        `Invalid price or quantity for ${item.name}.`
      );
    }

    const priceCents = Math.round(price * 100);
    const subtotalCents = priceCents * quantity;

    if (
      !Number.isSafeInteger(priceCents) ||
      !Number.isSafeInteger(subtotalCents)
    ) {
      throw new Error("Invalid item amount.");
    }

    return {
      name: String(item.name),

      code: String(item.product_id),

      quantity,

      amount: {
        value: priceCents / 100
      },

      totalAmount: {
        value: subtotalCents / 100
      }
    };
  });

  const itemTotalCents = checkoutItems.reduce(
    (sum, item) =>
      sum +
      Math.round(
        item.totalAmount.value * 100
      ),
    0
  );

  if (
    itemTotalCents !==
    Math.round(amount * 100)
  ) {
    throw new Error(
      "Checkout total does not match product totals."
    );
  }

  const frontendUrl = getFrontendUrl();
  const reference = encodeURIComponent(orderId);

  const payload = {
    totalAmount: {
      value: Number(amount.toFixed(2)),
      currency: "PHP"
    },

    buyer: {
      firstName,
      lastName,

      contact: {
        phone: String(
          customer.phone || ""
        ).trim(),

        email: String(
          customer.email || ""
        ).trim()
      },

      shippingAddress: {
        ...address
      },

      billingAddress: {
        ...address
      }
    },

    items: checkoutItems,

    redirectUrl: {
      success:
        `${frontendUrl}/payment/success?order_id=${reference}`,

      failure:
        `${frontendUrl}/payment-failed?order_id=${reference}`,

      cancel:
        `${frontendUrl}/payment-cancelled?order_id=${reference}`
    },

    requestReferenceNumber: String(orderId)
  };

  console.log("CREATING MAYA CHECKOUT:", {
    orderId,
    total: amount,
    itemCount: checkoutItems.length
  });

  const result = await createMayaCheckout(
    payload
  );

  const checkoutId =
    result.checkoutId || result.id;

  const checkoutUrl =
    result.redirectUrl || result.checkoutUrl;

  if (
    typeof checkoutId !== "string" ||
    !checkoutId ||
    typeof checkoutUrl !== "string" ||
    !checkoutUrl.startsWith("https://")
  ) {
    throw new Error(
      "Maya did not return a valid checkout session."
    );
  }

  console.log("MAYA CHECKOUT CREATED:", {
    orderId,
    checkoutId
  });

  return {
    checkoutId,
    checkoutUrl
  };
}

export async function getMayaPayment(paymentId) {
  const secretKey =
    process.env.MAYA_SECRET_KEY?.trim();

  if (!secretKey) {
    throw new Error(
      "MAYA_SECRET_KEY is missing."
    );
  }

  if (!paymentId) {
    throw new Error(
      "Payment ID is required."
    );
  }

  const endpoint =
    `${getMayaBaseUrl()}/payments/v1/payments/` +
    encodeURIComponent(paymentId);

  try {
    const response = await axios.get(
      endpoint,
      {
        headers: {
          Accept: "application/json",

          Authorization:
            getAuthorization(secretKey)
        },

        timeout: 30000
      }
    );

    return response.data;

  } catch (error) {
    handleMayaError(error);
  }
}
export async function getMayaPaymentsByReference(orderId) {
  const response = await axios.get(
    `${getMayaBaseUrl()}/payments/v1/payment-rrns/${encodeURIComponent(orderId)}`,
    { headers: { Accept: "application/json", Authorization: getAuthorization(process.env.MAYA_SECRET_KEY) }, timeout: 8000 }
  );
  if (!Array.isArray(response.data)) throw new Error("Unexpected Maya reference response.");
  return response.data;
}
