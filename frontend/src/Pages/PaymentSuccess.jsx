import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle, Clock, Package } from "lucide-react";
import { useAuth } from "../Context/AuthContext";
import api from "../ApiClient/api";

export default function PaymentSuccess() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const orderId =
    searchParams.get("order_id") ||
    sessionStorage.getItem("plantify_last_order_id");

  useEffect(() => {
    if (!user?.id) return;

    let active = true;
    let timer;

    const controller = new AbortController();
    const startedAt = Date.now();

    const checkOrder = async () => {
      if (!orderId) {
        setLoading(false);
        setError("Order reference not found.");
        return;
      }

      try {
        const response = await api.get(
          `/orders/${encodeURIComponent(orderId)}`,
          {
            signal: controller.signal
          }
        );

        const result =
          response.data?.order ||
          response.data?.data?.order ||
          response.data?.data;

        if (!active) return;

        setOrder(result);
        setError("");

        if (result?.payment_status === "paid") {
          const storageKey =
            `plantify_checkout_attempt_${user.id}`;

          const stored = localStorage.getItem(storageKey);

          if (stored) {
            try {
              const attempt = JSON.parse(stored);

              if (String(attempt.orderId) === String(orderId)) {
                localStorage.removeItem(storageKey);
              }
            } catch {
              console.error("Invalid checkout storage.");
            }
          }

          sessionStorage.removeItem(
            "plantify_last_order_id"
          );

          window.dispatchEvent(
            new Event("plantify:cart-updated")
          );

          return;
        }
      } catch (err) {
        if (!active) return;

        setError("Unable to retrieve payment status.");
      } finally {
        if (active) setLoading(false);
      }

      if (active && Date.now() - startedAt < 60000) {
        timer = setTimeout(checkOrder, 5000);
      }
    };

    checkOrder();

    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [orderId, user?.id]);

  const paid = order?.payment_status === "paid";

  return (
    <main
      style={{
        minHeight: "80vh",
        background: "#f4f8f3",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "25px"
      }}
    >
      <div
        style={{
          background: "white",
          borderRadius: "22px",
          padding: "35px",
          maxWidth: "500px",
          width: "100%",
          textAlign: "center",
          border: "1px solid #dfe9df"
        }}
      >
        {paid ? (
          <CheckCircle size={75} color="#216943" />
        ) : (
          <Clock size={75} color="#ca8a04" />
        )}

        <h1 style={{ color: "#174b35" }}>
          {loading
            ? "Checking Payment..."
            : paid
            ? "Payment Successful!"
            : "Payment Confirmation Pending"}
        </h1>

        <p
          style={{
            color: "#82988a",
            lineHeight: 1.8
          }}
        >
          {paid
            ? "Thank you for shopping with Plantify. Your payment has been confirmed."
            : "We are waiting for verified payment confirmation. Please check your order status in My Orders."}
        </p>

        {error && (
          <p style={{ color: "#b91c1c" }}>
            {error}
          </p>
        )}

        {order?.id && (
          <p>
            Order #{String(order.id).slice(0, 8)}
          </p>
        )}

        <Link
          to="/orders"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "10px",
            background: "#216943",
            color: "white",
            padding: "15px 25px",
            borderRadius: "10px",
            textDecoration: "none",
            marginTop: "20px"
          }}
        >
          <Package size={20} />
          View My Orders
        </Link>
      </div>
    </main>
  );
}