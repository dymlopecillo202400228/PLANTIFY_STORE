import React from "react";import {BrowserRouter,Routes,Route,Navigate,useLocation} from "react-router-dom";
import {AuthProvider,useAuth} from "./Context/AuthContext";
import Navbar from "./Components/Navbar";
import Footer from "./Components/Footer";
import AIAssistant from "./Components/AIAssistant";
const Home = React.lazy(() => import("./Pages/Home"));
const Products = React.lazy(() => import("./Pages/Products"));
const Login = React.lazy(() => import("./Pages/Login"));
const Register = React.lazy(() => import("./Pages/Register"));
const Cart = React.lazy(() => import("./Pages/Cart"));
const Checkout = React.lazy(() => import("./Pages/Checkout"));
const MyOrders = React.lazy(() => import("./Pages/MyOrders"));
const PaymentSuccess = React.lazy(() => import("./Pages/PaymentSuccess"));
const Settings = React.lazy(() => import("./Pages/Settings"));
const AdminDashboard = React.lazy(() => import("./Pages/AdminDashboard"));
import "./index.css";
import "./Style/PWA.css";
import BottomNav from "./Components/BottomNav";
import OfflineBanner from "./Components/OfflineBanner";
import InstallPWA from "./Components/InstallPWA";
import { NetworkStatusProvider } from "./Context/NetworkStatusContext";
import { CartProvider } from "./Context/CartContext";
import Detail from "./Pages/Detail";
import { Link } from "react-router-dom";

function LoadingScreen() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#f4f8f3",
        color: "#216b45",
        fontSize: "18px",
        fontWeight: "600"
      }}
    >
      Loading Plantify...
    </div>
  );
}

function ProtectedRoute({
  children,
  adminOnly = false
}) {
  const { user, loading } = useAuth();

  const location = useLocation();

  if (loading) {
    return <LoadingScreen />;
  }

  if (!user) {
    return (
      <Navigate
        to="/login"
        state={{ from: location }}
        replace
      />
    );
  }

  if (adminOnly && user.role !== "admin") {
    return <Navigate to="/" replace />;
  }

  return children;
}

function PublicRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <LoadingScreen />;
  }

  if (user) {
    return (
      <Navigate
        to={
          user.role === "admin"
            ? "/admin"
            : "/products"
        }
        replace
      />
    );
  }

  return children;
}

function AppLayout() {
  const location = useLocation();

  const isAdminPage =
    location.pathname.startsWith("/admin");

  const isAuthPage =
    location.pathname === "/login" ||
    location.pathname === "/register";

  const hideNavbar = isAdminPage;

  const hideFooter =
    isAdminPage || isAuthPage;

  const hideAssistant =
    isAdminPage || isAuthPage;

  return (
    <div
      className={`app-container ${isAdminPage ? "" : "pwa-mobile"}`}
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column"
      }}
    >
      <OfflineBanner />
      {!hideNavbar && <Navbar />}
      {!hideNavbar && <InstallPWA />}

      <main
        className="app-main"
        style={{ flex: 1 }}
      >
        <React.Suspense fallback={<LoadingScreen />}><Routes>
          <Route path="/products/:id" element={<Detail kind="products" />} />
          <Route path="/orders/:id" element={<ProtectedRoute><Detail kind="orders" /></ProtectedRoute>} />
          <Route path="/ai-assistant" element={<section className="pwa-detail"><h1>AI-Assisted Plant Discovery</h1><p>Ask the gardening assistant below.</p></section>} />
          <Route path="/payment/success" element={<ProtectedRoute><PaymentSuccess /></ProtectedRoute>} />
          <Route path="/payment/cancelled" element={<ProtectedRoute><PaymentSuccess /></ProtectedRoute>} />
          <Route
            path="/"
            element={<Home />}
          />

          <Route
            path="/products"
            element={<Products />}
          />

          <Route
            path="/shop"
            element={<Products />}
          />

          <Route
            path="/login"
            element={
              <PublicRoute>
                <Login />
              </PublicRoute>
            }
          />

          <Route
            path="/register"
            element={
              <PublicRoute>
                <Register />
              </PublicRoute>
            }
          />

          <Route
            path="/cart"
            element={
              <ProtectedRoute>
                <Cart />
              </ProtectedRoute>
            }
          />

          <Route
            path="/checkout"
            element={
              <ProtectedRoute>
                <Checkout />
              </ProtectedRoute>
            }
          />

          <Route
            path="/orders"
            element={
              <ProtectedRoute>
                <MyOrders />
              </ProtectedRoute>
            }
          />

          <Route
            path="/my-orders"
            element={
              <ProtectedRoute>
                <MyOrders />
              </ProtectedRoute>
            }
          />

          <Route
            path="/payment-success"
            element={
              <ProtectedRoute>
                <PaymentSuccess />
              </ProtectedRoute>
            }
          />

          <Route
            path="/payment-failed"
            element={
              <ProtectedRoute>
                <Navigate
                  to="/orders"
                  replace
                />
              </ProtectedRoute>
            }
          />

          <Route
            path="/payment-cancelled"
            element={
              <ProtectedRoute>
                <Navigate
                  to="/orders"
                  replace
                />
              </ProtectedRoute>
            }
          />

          <Route
            path="/settings"
            element={
              <ProtectedRoute>
                <Settings />
              </ProtectedRoute>
            }
          />

          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <Settings />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/*"
            element={
              <ProtectedRoute adminOnly>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="*"
            element={
              <section className="pwa-detail"><h1>Page not found</h1><Link to="/">Return home</Link></section>
            }
          />
        </Routes></React.Suspense>
      </main>

      {!hideAssistant && <AIAssistant key={location.pathname === "/ai-assistant" ? "page" : "floating"} initialOpen={location.pathname === "/ai-assistant"} />}
      {!isAdminPage && <BottomNav />}

      {!hideFooter && <Footer />}
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <NetworkStatusProvider><CartProvider><AppLayout /></CartProvider></NetworkStatusProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}