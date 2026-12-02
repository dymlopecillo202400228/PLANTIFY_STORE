
import { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  MapPin,
  ShoppingBag,
  CreditCard,
  Package,
  ShieldCheck
} from "lucide-react";

import { useAuth } from "../Context/AuthContext";
import api from "../ApiClient/api";
import CouponInput from "../Components/CouponInput";
import "../Style/Checkout.css";

const initialForm = {
  fullName: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  province: "",
  postalCode: ""
};

const formatPrice = amount => {
  return "\u20B1" + Number(amount || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
};

async function createFingerprint(payload) {
  const encoded = new TextEncoder().encode(
    JSON.stringify(payload)
  );

  const hash = await crypto.subtle.digest(
    "SHA-256",
    encoded
  );

  return Array.from(new Uint8Array(hash))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

function extractCartItems(result) {
  if (Array.isArray(result?.items)) {
    return result.items;
  }

  if (Array.isArray(result?.data?.items)) {
    return result.data.items;
  }

  if (Array.isArray(result?.data)) {
    return result.data;
  }

  if (Array.isArray(result)) {
    return result;
  }

  return [];
}

function extractCheckoutUrl(result) {
  return (
    result?.checkout_url ||
    result?.checkoutUrl ||
    result?.data?.checkout_url ||
    result?.data?.checkoutUrl
  );
}

function extractOrderId(result) {
  return (
    result?.order_id ||
    result?.orderId ||
    result?.order?.id ||
    result?.data?.order_id ||
    result?.data?.orderId ||
    result?.data?.order?.id
  );
}

function isSecureUrl(value) {
  try {
    return (
      typeof value === "string" &&
      new URL(value).protocol === "https:"
    );
  } catch {
    return false;
  }
}

export default function Checkout() {
  const { user } = useAuth();

  const attempt = useRef(false);

  const [online, setOnline] = useState(navigator.onLine);
  const [form, setForm] = useState(initialForm);
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [cancellingCheckout, setCancellingCheckout] = useState(false);
  const [previousOrderId, setPreviousOrderId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Coupon state
  const [couponCode, setCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState(0);

  const storageKey = `plantify_checkout_attempt_${user?.id}`;

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!user) return;

    setForm(previous => ({
      ...previous,
      fullName: previous.fullName || user.full_name || user.name || "",
      email: previous.email || user.email || "",
      phone: previous.phone || user.phone || ""
    }));
  }, [user]);

  useEffect(() => {
    if (!user?.id) return;

    try {
      const savedAttempt = JSON.parse(
        localStorage.getItem(storageKey) || "{}"
      );

      if (savedAttempt.orderId) {
        setPreviousOrderId(String(savedAttempt.orderId));
      }
    } catch {
      setPreviousOrderId("");
    }
  }, [storageKey, user?.id]);

  useEffect(() => {
    const controller = new AbortController();

    const loadCart = async () => {
      if (!online) {
        setLoading(false);
        setError("Checkout requires an internet connection.");
        return;
      }

      if (!user?.id) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");

        const response = await api.get("/cart", {
          signal: controller.signal
        });

        const items = extractCartItems(response.data);

        if (!controller.signal.aborted) {
          setCartItems(items);
        }
      } catch (err) {
        if (controller.signal.aborted) return;

        setCartItems([]);

        console.error("CART ERROR:", err.message);

        setError(
          err.response?.data?.error?.message ||
          err.response?.data?.message ||
          "Unable to load your shopping cart."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadCart();

    return () => controller.abort();
  }, [online, user?.id]);

  const refreshCart = async () => {
    const response = await api.get("/cart");
    const items = extractCartItems(response.data);

    setCartItems(items);

    window.dispatchEvent(
      new Event("plantify:cart-updated")
    );

    return items;
  };

  const handleChange = event => {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value
    }));

    setError("");
    setNotice("");
  };

  // Coupon handlers
  const handleCouponApplied = coupon => {
    setCouponCode(coupon.code);
    setCouponDiscount(Number(coupon.discount || 0));

    setError("");
    setNotice("");
  };

  const handleCouponRemoved = () => {
    setCouponCode("");
    setCouponDiscount(0);

    setError("");
    setNotice("");
  };

  const getProduct = item => {
    return item.product || item.products || item;
  };

  const getPrice = item => {
    const product = getProduct(item);
    return Number(product?.price || 0);
  };

  const getQuantity = item => {
    return Number(item.quantity || 0);
  };

  const total = cartItems.reduce(
    (sum, item) => sum + getPrice(item) * getQuantity(item),
    0
  );

  const estimatedTotal = Math.max(
    0,
    total - couponDiscount
  );

  const clearCheckoutAttempt = () => {
    localStorage.removeItem(storageKey);

    sessionStorage.removeItem(
      "plantify_last_order_id"
    );

    setPreviousOrderId("");
  };

  const handleCancelPreviousCheckout = async () => {
    let orderId = previousOrderId;

    if (!orderId) {
      try {
        const savedAttempt = JSON.parse(
          localStorage.getItem(storageKey) || "{}"
        );

        orderId = savedAttempt.orderId || "";
      } catch {
        orderId = "";
      }
    }

    if (!orderId) {
      setError("Previous order ID is missing.");
      return;
    }

    if (cancellingCheckout || processing) {
      return;
    }

    if (!navigator.onLine) {
      setError(
        "You are offline. Connect to the internet to verify or cancel your payment."
      );
      return;
    }

    try {
      setCancellingCheckout(true);
      setError("");
      setNotice("");

      const response = await api.post(
        "/payments/cancel",
        {
          orderId,
          order_id: orderId
        }
      );

      const result =
        response.data?.data ||
        response.data;

      const status = String(
        result?.status ||
        result?.payment_status ||
        result?.order?.payment_status ||
        ""
      ).toLowerCase();

      if (
        status === "paid" ||
        status === "completed" ||
        status === "success"
      ) {
        setPreviousOrderId(String(orderId));

        setError(
          "This payment has already been confirmed. Please check My Orders."
        );

        return;
      }

      const confirmedCancelled =
        result?.success === true ||
        status === "cancelled" ||
        status === "canceled" ||
        status === "expired";

      if (!confirmedCancelled) {
        throw new Error(
          result?.message ||
          "The backend did not confirm that the checkout was cancelled."
        );
      }

      clearCheckoutAttempt();

      await refreshCart();

      setCouponCode("");
      setCouponDiscount(0);

      setNotice(
        "Previous checkout cancelled successfully. You can now start a new checkout."
      );
    } catch (err) {
      console.error(
        "CANCEL CHECKOUT ERROR:",
        err.response?.data || err.message
      );

      setError(
        err.response?.data?.message ||
        err.response?.data?.error?.message ||
        err.message ||
        "Unable to cancel the previous checkout."
      );
    } finally {
      setCancellingCheckout(false);
    }
  };

  const handleCheckout = async event => {
    event.preventDefault();

    if (processing || loading || attempt.current) {
      return;
    }

    setError("");
    setNotice("");

    if (!navigator.onLine) {
      setError("You are offline. Checkout requires internet.");
      return;
    }

    if (!user?.id) {
      setError("Please log in before checkout.");
      return;
    }

    if (cartItems.length === 0) {
      setError("Your shopping cart is empty.");
      return;
    }

    const customer = {
      fullName: form.fullName.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
      city: form.city.trim(),
      province: form.province.trim(),
      postalCode: form.postalCode.trim()
    };

    for (const [field, value] of Object.entries(customer)) {
      if (!value) {
        setError(`${field} is required.`);
        return;
      }
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (!/^(09\d{9}|\+639\d{9})$/.test(customer.phone)) {
      setError("Please enter a valid Philippine phone number.");
      return;
    }

    if (!/^\d{4}$/.test(customer.postalCode)) {
      setError("Please enter a valid four-digit postal code.");
      return;
    }

    const items = cartItems.map(item => {
      const product = getProduct(item);

      return {
        product_id: item.product_id || product?.id,
        quantity: getQuantity(item)
      };
    });

    if (
      items.some(item =>
        !item.product_id ||
        !Number.isSafeInteger(item.quantity) ||
        item.quantity < 1
      )
    ) {
      setError("Your cart contains invalid products.");
      return;
    }

    items.sort((a, b) =>
      String(a.product_id).localeCompare(String(b.product_id))
    );

    attempt.current = true;

    let redirecting = false;
    let requestStarted = false;

    try {
      setProcessing(true);

      // Coupon code is included in the fingerprint and checkout payload.
      const payload = {
        customer,
        items,
        couponCode: couponCode || null
      };

      const fingerprint = await createFingerprint(payload);

      const storedAttempt = localStorage.getItem(storageKey);
      let checkoutAttempt = null;

      if (storedAttempt) {
        try {
          checkoutAttempt = JSON.parse(storedAttempt);
        } catch {
          setError(
            "Unable to read your previous checkout. Please contact support."
          );
          return;
        }
      }

      if (checkoutAttempt) {
        if (!checkoutAttempt.key) {
          setError(
            "Invalid checkout reference. Please contact support."
          );
          return;
        }

        let previousAttempt;

        try {
          const attemptResponse = await api.get(
            `/payments/attempts/${encodeURIComponent(
              checkoutAttempt.key
            )}`
          );

          previousAttempt =
            attemptResponse.data?.data ||
            attemptResponse.data;
        } catch (err) {
          if (err.response?.status === 404) {
            setError(
              "Previous checkout reference was not found. Please contact support before retrying."
            );
          } else {
            setError(
              "Unable to verify your previous checkout. Please try again."
            );
          }

          return;
        }

        const previousStatus = String(
          previousAttempt?.status || ""
        ).toLowerCase();

        const previousResponse =
          previousAttempt?.response ||
          previousAttempt?.checkout ||
          previousAttempt;

        const previousOrderId =
          extractOrderId(previousResponse) ||
          previousAttempt?.order_id ||
          checkoutAttempt.orderId;

        if (previousOrderId) {
          setPreviousOrderId(String(previousOrderId));
        }

        const closedStatuses = [
          "cancelled",
          "canceled",
          "failed",
          "expired"
        ];

        if (closedStatuses.includes(previousStatus)) {
          clearCheckoutAttempt();
          await refreshCart();

          setCouponCode("");
          setCouponDiscount(0);

          setNotice(
            "Your previous checkout has been closed. You may continue with a new checkout."
          );

          return;
        }

        if (
          previousStatus === "completed" ||
          previousStatus === "paid"
        ) {
          clearCheckoutAttempt();
          await refreshCart();

          setCouponCode("");
          setCouponDiscount(0);

          setNotice(
            "Your previous payment has been confirmed. Please review your updated cart."
          );

          return;
        }

        const previousCheckoutUrl =
          extractCheckoutUrl(previousResponse);

        const previousStatusCode = Number(
          previousAttempt?.status_code ||
          checkoutAttempt.status_code ||
          0
        );

        if (
          previousStatus === "pending" &&
          checkoutAttempt.fingerprint === fingerprint &&
          previousStatusCode > 0 &&
          previousStatusCode < 500 &&
          isSecureUrl(previousCheckoutUrl) &&
          previousOrderId
        ) {
          localStorage.setItem(
            storageKey,
            JSON.stringify({
              ...checkoutAttempt,
              orderId: String(previousOrderId)
            })
          );

          sessionStorage.setItem(
            "plantify_last_order_id",
            String(previousOrderId)
          );

          window.location.assign(previousCheckoutUrl);

          redirecting = true;
          return;
        }

        if (previousOrderId) {
          try {
            const orderResponse = await api.get(
              `/orders/${encodeURIComponent(previousOrderId)}`
            );

            const previousOrder =
              orderResponse.data?.order ||
              orderResponse.data?.data?.order ||
              orderResponse.data?.data;

            const paymentStatus = String(
              previousOrder?.payment_status || ""
            ).toLowerCase();

            if (paymentStatus === "paid") {
              setError(
                "Your payment is recorded as paid. Please check My Orders."
              );
              return;
            }

            if (
              [
                "cancelled",
                "canceled",
                "failed",
                "expired"
              ].includes(paymentStatus)
            ) {
              clearCheckoutAttempt();
              await refreshCart();

              setCouponCode("");
              setCouponDiscount(0);

              setNotice(
                "Your previous payment is closed. You may continue with a new checkout."
              );

              return;
            }
          } catch (err) {
            console.error(
              "PREVIOUS ORDER CHECK:",
              err.message
            );
          }
        }

        if (checkoutAttempt.fingerprint !== fingerprint) {
          setError(
            "Your previous checkout is still unresolved. Verify or cancel it before changing your checkout details."
          );
          return;
        }

        setError(
          "Your previous checkout is still unresolved. Verify or cancel the previous payment before starting another checkout."
        );

        return;
      }

      checkoutAttempt = {
        key: crypto.randomUUID(),
        fingerprint,
        createdAt: new Date().toISOString()
      };

      localStorage.setItem(
        storageKey,
        JSON.stringify(checkoutAttempt)
      );

      requestStarted = true;

      const response = await api.post(
        "/payments/checkout",
        payload,
        {
          headers: {
            "Idempotency-Key": checkoutAttempt.key
          }
        }
      );

      const result = response.data;

      if (result?.success === false) {
        throw new Error(
          result.message || "Unable to create checkout."
        );
      }

      const checkoutUrl = extractCheckoutUrl(result);
      const orderId = extractOrderId(result);

      if (!isSecureUrl(checkoutUrl)) {
        throw new Error(
          "Maya checkout URL was not returned by the backend."
        );
      }

      if (!orderId) {
        throw new Error(
          "Order reference was not returned by the backend."
        );
      }

      localStorage.setItem(
        storageKey,
        JSON.stringify({
          ...checkoutAttempt,
          orderId: String(orderId)
        })
      );

      sessionStorage.setItem(
        "plantify_last_order_id",
        String(orderId)
      );

      window.location.assign(checkoutUrl);

      redirecting = true;
    } catch (err) {
      console.error(
        "CHECKOUT ERROR:",
        err.response?.data || err.message
      );

      const status = err.response?.status;

      const errorCode =
        err.response?.data?.error?.code ||
        err.response?.data?.code;

      const message =
        err.response?.data?.error?.message ||
        err.response?.data?.message;

      const returnedOrderId =
        extractOrderId(err.response?.data);

      if (returnedOrderId) {
        setPreviousOrderId(String(returnedOrderId));

        const saved = localStorage.getItem(storageKey);

        if (saved) {
          try {
            const savedAttempt = JSON.parse(saved);

            localStorage.setItem(
              storageKey,
              JSON.stringify({
                ...savedAttempt,
                orderId: String(returnedOrderId)
              })
            );
          } catch {
            localStorage.setItem(
              storageKey,
              JSON.stringify({
                key: "",
                orderId: String(returnedOrderId)
              })
            );
          }
        }
      }

      if (status === 401) {
        setError(
          "Your login session has expired. Please log in again."
        );
      } else if (status === 403) {
        setError(
          "You are not authorized to perform this checkout."
        );
      } else if (
        status === 409 &&
        errorCode === "CHECKOUT_CLOSED"
      ) {
        setError(
          "Your previous checkout is closed. Please continue again to create a new checkout."
        );
      } else if (status === 409) {
        setError(message || "Checkout is pending verification.");
      } else if (status === 422) {
        setError(
          message || "Please check your shipping information."
        );
      } else if (
        requestStarted &&
        (!status || status >= 500)
      ) {
        setError(
          "Checkout could not be confirmed. Your payment attempt has been retained to prevent duplicate payments."
        );
      } else {
        setError(
          message ||
          err.message ||
          "Unable to continue to Maya Payment."
        );
      }
    } finally {
      if (!redirecting) {
        attempt.current = false;
        setProcessing(false);
      }
    }
  };

  const fields = [
    {
      name: "fullName",
      label: "Full Name",
      type: "text",
      placeholder: "Enter your full name",
      autoComplete: "name"
    },
    {
      name: "email",
      label: "Email Address",
      type: "email",
      placeholder: "example@email.com",
      autoComplete: "email"
    },
    {
      name: "phone",
      label: "Phone Number",
      type: "tel",
      placeholder: "09XXXXXXXXX",
      autoComplete: "tel"
    },
    {
      name: "address",
      label: "Complete Address",
      type: "text",
      placeholder: "House, Street, Barangay",
      autoComplete: "street-address"
    },
    {
      name: "city",
      label: "City",
      type: "text",
      placeholder: "Enter city",
      autoComplete: "address-level2"
    },
    {
      name: "province",
      label: "Province",
      type: "text",
      placeholder: "Enter province",
      autoComplete: "address-level1"
    },
    {
      name: "postalCode",
      label: "Postal Code",
      type: "text",
      placeholder: "9200",
      autoComplete: "postal-code"
    }
  ];

  return (
    <main className="checkout-page">
      <div className="checkout-container">
        <Link to="/cart" className="checkout-back">
          <ArrowLeft size={19} />
          Back to Cart
        </Link>

        <div className="checkout-heading">
          <h1>Secure Checkout</h1>
          <p>
            Complete your shipping details to continue to Maya Payment.
          </p>
        </div>

        {!online && (
          <div className="checkout-error" role="alert">
            You are currently offline. Connect to the internet to continue checkout.
          </div>
        )}

        <form onSubmit={handleCheckout} className="checkout-layout">
          <section className="checkout-card">
            <h2>
              <MapPin size={25} />
              Shipping Information
            </h2>

            <div className="checkout-fields">
              {fields.map(field => (
                <div className="checkout-field" key={field.name}>
                  <label htmlFor={field.name}>
                    {field.label}
                  </label>

                  <input
                    id={field.name}
                    name={field.name}
                    type={field.type}
                    placeholder={field.placeholder}
                    autoComplete={field.autoComplete}
                    value={form[field.name]}
                    onChange={handleChange}
                    disabled={processing}
                    required
                  />
                </div>
              ))}
            </div>
          </section>

          <section className="checkout-card checkout-summary">
            <h2>
              <ShoppingBag size={25} />
              Order Summary
            </h2>

            {loading ? (
              <p role="status">Loading your cart...</p>
            ) : cartItems.length === 0 ? (
              <div className="checkout-empty">
                <Package size={36} />
                <p>Your cart is empty.</p>
                <Link to="/products">Continue Shopping</Link>
              </div>
            ) : (
              <div className="checkout-items">
                {cartItems.map(item => {
                  const product = getProduct(item);

                  return (
                    <div
                      className="checkout-item"
                      key={item.id || item.product_id || product.id}
                    >
                      <div>
                        <strong>{product?.name || "Product"}</strong>
                        <p>Quantity: {getQuantity(item)}</p>
                      </div>

                      <strong>
                        {formatPrice(
                          getPrice(item) * getQuantity(item)
                        )}
                      </strong>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Coupon section */}
            {!loading && cartItems.length > 0 && (
              <CouponInput
                subtotal={total}
                onCouponApplied={handleCouponApplied}
                onCouponRemoved={handleCouponRemoved}
              />
            )}

            {/* Subtotal */}
            <div className="checkout-total">
              <span>Subtotal</span>
              <strong>{formatPrice(total)}</strong>
            </div>

            {/* Coupon discount */}
            {couponDiscount > 0 && (
              <div className="checkout-total checkout-discount">
                <span>Coupon Discount</span>
                <strong>-{formatPrice(couponDiscount)}</strong>
              </div>
            )}

            {/* Discounted total preview */}
            <div className="checkout-total">
              <span>Estimated Total</span>
              <strong>{formatPrice(estimatedTotal)}</strong>
            </div>

            <p className="checkout-total-note">
              The backend will verify the final amount using current product prices and coupon rules.
            </p>

            <div className="checkout-payment-info">
              <CreditCard size={24} />
              <div>
                <strong>Maya Payment</strong>
                <p>Continue to Maya's secure payment page.</p>
              </div>
            </div>

            {notice && (
              <div role="status" className="checkout-notice">
                {notice}
              </div>
            )}

            {error && (
              <div role="alert" className="checkout-error">
                {error}
              </div>
            )}

            {previousOrderId && (
              <div className="checkout-previous-attempt">
                <p>Previous order reference:</p>

                <strong>{previousOrderId}</strong>

                <button
                  type="button"
                  onClick={handleCancelPreviousCheckout}
                  disabled={
                    cancellingCheckout ||
                    processing ||
                    !online
                  }
                  className="checkout-cancel-button"
                >
                  {cancellingCheckout
                    ? "Verifying and Cancelling..."
                    : "Cancel Previous Checkout"}
                </button>

                <p className="checkout-cancel-note">
                  Only cancel if you do not want to continue the previous payment.
                </p>
              </div>
            )}

            <button
              type="submit"
              className="checkout-submit"
              disabled={
                !online ||
                processing ||
                loading ||
                !user?.id ||
                cartItems.length === 0 ||
                cancellingCheckout
              }
            >
              {processing
                ? "Connecting to Maya..."
                : !online
                ? "Checkout Unavailable Offline"
                : "Continue to Maya Payment"}

              <ArrowRight size={20} />
            </button>

            <p className="checkout-secure-note">
              <ShieldCheck size={16} />
              Secure payment powered by Maya
            </p>

            <Link to="/orders" className="checkout-orders-link">
              View My Orders
            </Link>
          </section>
        </form>
      </div>
    </main>
  );
}
