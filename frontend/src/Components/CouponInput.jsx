
import { useState } from "react";
import { Tag, CheckCircle2, XCircle, LoaderCircle } from "lucide-react";
import api from "../ApiClient/api";
import "../Style/CouponInput.css";

export default function CouponInput({ subtotal, onCouponApplied, onCouponRemoved }) {
  const [code, setCode] = useState("");
  const [coupon, setCoupon] = useState(null);
  const [discount, setDiscount] = useState(0);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const applyCoupon = async () => {
    if (!code.trim()) {
      setMessage("Please enter a coupon code.");
      return;
    }

    try {
      setLoading(true);
      setMessage("");

      const response = await api.post("/coupons/validate", {
        code: code.trim().toUpperCase(),
        subtotal: Number(subtotal)
      });

      const result = response.data;

      if (!result.success) {
        throw new Error(result.message || "Unable to apply coupon.");
      }

      setCoupon(result.coupon);
      setDiscount(Number(result.discount || 0));
      setMessage(result.message || "Coupon applied successfully.");

      onCouponApplied?.({
        code: result.coupon.code,
        discount: Number(result.discount || 0),
        total: Number(result.total)
      });
    } catch (error) {
      setCoupon(null);
      setDiscount(0);

      onCouponRemoved?.();

      setMessage(
        error.response?.data?.message ||
        error.message ||
        "Invalid coupon code."
      );
    } finally {
      setLoading(false);
    }
  };

  const removeCoupon = () => {
    setCoupon(null);
    setDiscount(0);
    setCode("");
    setMessage("Coupon removed.");

    onCouponRemoved?.();
  };

  return (
    <div className="plantify-coupon">
      <div className="plantify-coupon-heading">
        <Tag size={19} />
        <div>
          <h3>Have a coupon?</h3>
          <p>Enter your discount code below.</p>
        </div>
      </div>

      {!coupon ? (
        <div className="plantify-coupon-form">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Enter coupon code"
            maxLength={50}
            disabled={loading}
          />

          <button
            type="button"
            onClick={applyCoupon}
            disabled={loading}
          >
            {loading ? (
              <LoaderCircle size={17} className="coupon-spinner" />
            ) : (
              "Apply"
            )}
          </button>
        </div>
      ) : (
        <div className="plantify-coupon-applied">
          <div>
            <CheckCircle2 size={18} />
            <span>
              <strong>{coupon.code}</strong> applied
            </span>
          </div>

          <button type="button" onClick={removeCoupon}>
            Remove
          </button>
        </div>
      )}

      {message && (
        <p className={`plantify-coupon-message ${coupon ? "success" : "error"}`}>
          {coupon ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
          {message}
        </p>
      )}

      {coupon && (
        <div className="plantify-coupon-discount">
          <span>Coupon discount</span>
          <strong>-₱{discount.toFixed(2)}</strong>
        </div>
      )}
    </div>
  );
}
