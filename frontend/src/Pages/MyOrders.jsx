import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  Package,
  RefreshCw,
  ShoppingBag,
  CalendarDays,
  CreditCard,
  AlertCircle,
  ArrowRight
} from "lucide-react";
import api from "../ApiClient/api";
import { useAuth } from "../Context/AuthContext";
import "../Style/MyOrders.css";

export default function MyOrders() {
  const { user, loading: authLoading } = useAuth();

  const userId = user?.id;

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchOrders = useCallback(
    async (silent = false, signal) => {
      if (!userId) {
        setOrders([]);
        setLoading(false);
        return;
      }

      if (!silent) {
        setLoading(true);
        setError("");
      }

      try {
        const response = await api.get("/orders", {
          signal,
          headers: {
            "Cache-Control": "no-cache, no-store"
          }
        });

        const body = response.data;
        const result = body?.data ?? body;

        const list = Array.isArray(result)
          ? result
          : result?.orders;

        if (!Array.isArray(list)) {
          throw new Error("Invalid orders response.");
        }

        if (signal?.aborted) return;

        setOrders(list);
        setError("");

      } catch (err) {
        if (signal?.aborted) return;

        console.error(
          "MY ORDERS ERROR:",
          err.message
        );

        if (!silent) {
          setError(
            err.response?.data?.error?.message ||
            err.response?.data?.message ||
            "Unable to load orders."
          );
        }

      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [userId]
  );

  useEffect(() => {
    if (authLoading) return;

    const controller = new AbortController();

    fetchOrders(false, controller.signal);

    const interval = setInterval(() => {
      if (navigator.onLine) {
        fetchOrders(true, controller.signal);
      }
    }, 10000);

    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [authLoading, fetchOrders]);

  const formatPrice = amount =>
    "\u20B1" +
    Number(amount || 0).toLocaleString("en-PH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });

  const formatDate = date =>
    date
      ? new Date(date).toLocaleDateString("en-PH", {
          year: "numeric",
          month: "long",
          day: "numeric"
        })
      : "Date unavailable";

  const statusClass = status => {
    switch (status) {
      case "paid":
      case "confirmed":
      case "delivered":
        return "status-success";

      case "processing":
      case "shipped":
        return "status-info";

      case "cancelled":
      case "failed":
      case "expired":
        return "status-danger";

      default:
        return "status-pending";
    }
  };

  return (
    <main className="myorders-page">
      <div className="myorders-container">

        <div className="myorders-header">
          <div>
            <p className="myorders-eyebrow">
              YOUR ACCOUNT / ORDER HISTORY
            </p>

            <h1>My Orders</h1>

            <p className="myorders-description">
              View and track all your Plantify purchases
              in one place.
            </p>
          </div>

          <button
            type="button"
            className="myorders-refresh"
            onClick={() => fetchOrders()}
            disabled={loading || authLoading}
          >
            <RefreshCw size={18} />
            Refresh
          </button>
        </div>

        {error && (
          <div
            className="myorders-error"
            role="alert"
          >
            <AlertCircle size={19} />
            <span>{error}</span>
          </div>
        )}

        {(loading || authLoading) && (
          <div className="myorders-empty">
            <RefreshCw size={36} />

            <h2>Loading orders...</h2>

            <p>Please wait.</p>
          </div>
        )}

        {!loading &&
          !authLoading &&
          !error &&
          orders.length === 0 && (
            <div className="myorders-empty">

              <div className="myorders-empty-icon">
                <Package size={43} />
              </div>

              <h2>No orders yet</h2>

              <p>
                Your plant collection is waiting to grow!
                Start shopping to place your first order.
              </p>

              <Link
                to="/products"
                className="myorders-shop-button"
              >
                <ShoppingBag size={18} />

                Explore Plants

                <ArrowRight size={18} />
              </Link>

            </div>
          )}

        {!loading &&
          !authLoading &&
          !error &&
          orders.length > 0 && (
            <div className="myorders-list">

              {orders.map(order => {
                const paymentStatus = String(
                  order.payment_status || "pending"
                ).trim().toLowerCase();

                const orderStatus = String(
                  order.status || "pending_payment"
                ).trim().toLowerCase();

                const isPaid =
                  paymentStatus === "paid";

                let status = orderStatus;

                if (orderStatus === "cancelled") {
                  status = "cancelled";

                } else if (isPaid) {
                  status = [
                    "processing",
                    "shipped",
                    "delivered"
                  ].includes(orderStatus)
                    ? orderStatus
                    : "paid";

                } else if (
                  [
                    "failed",
                    "cancelled",
                    "expired"
                  ].includes(paymentStatus)
                ) {
                  status = paymentStatus;

                } else {
                  status = "pending_payment";
                }

                const items = Array.isArray(
                  order.order_items
                )
                  ? order.order_items
                  : [];

                return (
                  <article
                    className="myorders-card"
                    key={order.id}
                  >

                    <div className="myorders-card-top">

                      <div>
                        <span className="myorders-order-label">
                          ORDER NUMBER
                        </span>

                        <h3>
                          #{String(order.id)
                            .slice(0, 8)
                            .toUpperCase()}
                        </h3>
                      </div>

                      <span
                        className={
                          "myorders-status " +
                          statusClass(status)
                        }
                      >
                        {status
                          .replaceAll("_", " ")
                          .toUpperCase()}
                      </span>

                    </div>

                    {items.length > 0 && (
                      <div className="myorders-products">

                        {items.map(item => (
                          <div
                            className="myorders-product"
                            key={
                              item.id ||
                              item.product_id
                            }
                          >

                            {item.products?.image_url ? (
                              <img
                                src={
                                  item.products.image_url
                                }
                                alt={
                                  item.product_name ||
                                  item.products?.name ||
                                  "Product"
                                }
                                loading="lazy"
                              />
                            ) : (
                              <div className="myorders-product-placeholder">
                                <Package size={28} />
                              </div>
                            )}

                            <div className="myorders-product-info">

                              <strong>
                                {item.product_name ||
                                  item.products?.name ||
                                  "Product"}
                              </strong>

                              <p>
                                Quantity: {item.quantity}
                              </p>

                              <p>
                                {formatPrice(
                                  item.unit_price
                                )}
                                {" "}each
                              </p>

                            </div>

                            <strong>
                              {formatPrice(
                                item.subtotal ??
                                Number(item.unit_price) *
                                Number(item.quantity)
                              )}
                            </strong>

                          </div>
                        ))}

                      </div>
                    )}

                    <div className="myorders-card-details">

                      <div className="myorders-detail">

                        <CalendarDays size={19} />

                        <div>
                          <small>Order Date</small>

                          <strong>
                            {formatDate(
                              order.created_at
                            )}
                          </strong>
                        </div>

                      </div>

                      <div className="myorders-detail">

                        <CreditCard size={19} />

                        <div>
                          <small>Payment Method</small>

                          <strong>
                            Maya Payment
                          </strong>

                          <small
                            style={{
                              color: isPaid
                                ? "#216943"
                                : paymentStatus === "failed"
                                ? "#b91c1c"
                                : undefined
                            }}
                          >
                            {isPaid
                              ? "Payment confirmed"
                              : paymentStatus === "failed"
                              ? "Payment failed"
                              : paymentStatus === "expired"
                              ? "Payment expired"
                              : paymentStatus === "cancelled"
                              ? "Payment cancelled"
                              : "Payment not confirmed"}
                          </small>

                        </div>

                      </div>

                      <div className="myorders-total">

                        <small>Total Amount</small>

                        <strong>
                          {formatPrice(
                            order.total_amount ??
                            order.total
                          )}
                        </strong>

                      </div>

                    </div>

                  </article>
                );
              })}

            </div>
          )}

      </div>
    </main>
  );
}