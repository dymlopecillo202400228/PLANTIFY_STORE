
import { useEffect, useState } from "react";
import {
  NavLink,
  Routes,
  Route,
  useNavigate,
  useLocation
} from "react-router-dom";

import {
  Leaf,
  LayoutDashboard,
  Users,
  UserRound,
  UserCog,
  PackagePlus,
  Package,
  FolderPlus,
  ShoppingBag,
  Menu,
  LogOut,
  Wallet,
  ChartColumn,
  RefreshCw,
  Search,
  X
} from "lucide-react";

import api from "../ApiClient/api";
import { useAuth } from "../Context/AuthContext";

import AdminProducts from "./AdminProducts";
import AdminCategories from "./AdminCategories";

import "../Style/AdminDashboard.css";

const money = value =>
  new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2
  }).format(Number(value || 0));

const extractRecords = (body, kind) => {
  const candidates = [
    body,
    body?.[kind],
    body?.data?.[kind],
    body?.data?.records,
    body?.records,
    body?.data
  ];

  const result = candidates.find(Array.isArray);

  if (!result) {
    throw new Error(
      `Invalid ${kind} response from server.`
    );
  }

  return result;
};

function Overview() {
  const [stats, setStats] = useState({});
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    const loadDashboard = async () => {
      setLoading(true);
      setError("");

      try {
        const [
          dashboardResponse,
          ordersResponse
        ] = await Promise.all([
          api.get("/admin/dashboard", {
            signal: controller.signal
          }),
          api.get("/admin/orders", {
            signal: controller.signal
          })
        ]);

        const dashboard =
          dashboardResponse.data?.stats ||
          dashboardResponse.data?.data?.stats ||
          dashboardResponse.data?.data ||
          dashboardResponse.data;

        const orderList = extractRecords(
          ordersResponse.data,
          "orders"
        );

        if (!controller.signal.aborted) {
          setStats(dashboard || {});
          setOrders(orderList);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err.response?.data?.message ||
            err.message ||
            "Unable to load dashboard."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadDashboard();

    return () => controller.abort();
  }, []);

  const paidOrders = orders.filter(
    order =>
      String(order.payment_status).toLowerCase() ===
      "paid"
  );

  const revenue = paidOrders.reduce(
    (total, order) =>
      total + Number(order.total_amount || 0),
    0
  );

  return (
    <div className="sp-overview">
      <div className="sp-page-heading">
        <h1>Dashboard</h1>
        <p>Welcome to Plantify administration.</p>
      </div>

      {error && (
        <div className="error-message">
          {error}
        </div>
      )}

      <div className="sp-stats">
        <div className="sp-stat blue">
          <span>Total Customers</span>
          <strong>
            {loading
              ? "..."
              : stats.totalCustomers ??
                stats.customers ??
                0}
          </strong>
          <Users size={26} />
        </div>

        <div className="sp-stat green">
          <span>Total Revenue</span>
          <strong>
            {loading ? "..." : money(revenue)}
          </strong>
          <Wallet size={26} />
        </div>

        <div className="sp-stat orange">
          <span>Total Products</span>
          <strong>
            {loading
              ? "..."
              : stats.totalProducts ??
                stats.products ??
                0}
          </strong>
          <Package size={26} />
        </div>

        <div className="sp-stat red">
          <span>Total Orders</span>
          <strong>
            {loading
              ? "..."
              : stats.totalOrders ??
                stats.orders ??
                orders.length}
          </strong>
          <ShoppingBag size={26} />
        </div>
      </div>

      <section className="sp-panel">
        <h2>
          <ChartColumn size={22} />
          Recent Orders
        </h2>

        <div className="admin-table-wrapper">
          <table className="admin-products-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Customer</th>
                <th>Total</th>
                <th>Payment</th>
              </tr>
            </thead>

            <tbody>
              {orders.slice(0, 8).map(order => (
                <tr key={order.id}>
                  <td>
                    {String(order.id).slice(0, 8)}
                  </td>

                  <td>
                    {order.customer_name ||
                      order.full_name ||
                      "Customer"}
                  </td>

                  <td>
                    {money(order.total_amount)}
                  </td>

                  <td>
                    <span
                      className={`sp-payment-status ${
                        order.payment_status || "pending"
                      }`}
                    >
                      {order.payment_status || "pending"}
                    </span>
                  </td>
                </tr>
              ))}

              {!orders.length && !loading && (
                <tr>
                  <td colSpan="4">
                    No orders found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Records({ kind }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [updatingId, setUpdatingId] = useState("");

  const isOrders = kind === "orders";

  const title =
    kind.charAt(0).toUpperCase() +
    kind.slice(1);

  useEffect(() => {
    const controller = new AbortController();

    const loadRecords = async () => {
      setLoading(true);
      setError("");

      try {
        const response = await api.get(
          `/admin/${kind}`,
          {
            signal: controller.signal
          }
        );

        const records = extractRecords(
          response.data,
          kind
        );

        if (!controller.signal.aborted) {
          setRows(records);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err.response?.data?.message ||
            err.message ||
            `Unable to load ${kind}.`
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadRecords();

    return () => controller.abort();
  }, [kind, refresh]);

  const getPaymentStatus = order => {
    const paymentStatus = String(
      order.payment_status || ""
    ).toLowerCase();

    if (paymentStatus === "paid") {
      return "paid";
    }

    if (
      paymentStatus === "cancelled" ||
      paymentStatus === "canceled"
    ) {
      return "cancelled";
    }

    return "pending";
  };

  const updateOrderStatus = async (
    order,
    nextStatus
  ) => {
    if (nextStatus === "cancelled") {
      const confirmed = window.confirm(
        "Are you sure you want to cancel this order?"
      );

      if (!confirmed) {
        return;
      }
    }

    setError("");
    setSuccess("");
    setUpdatingId(order.id);

    try {
      const response = await api.patch(
        `/admin/orders/${order.id}/status`,
        {
          payment_status: nextStatus
        }
      );

      const updatedOrder = response.data?.order;

      if (!updatedOrder) {
        throw new Error(
          "The server did not return the updated order."
        );
      }

      setRows(current =>
        current.map(row =>
          row.id === order.id
            ? {
                ...row,
                ...updatedOrder
              }
            : row
        )
      );

      setSuccess(
        response.data.message ||
        "Order status updated successfully."
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        "Unable to update order status."
      );
    } finally {
      setUpdatingId("");
    }
  };

  const filtered = rows.filter(row =>
    [
      row.id,
      row.full_name,
      row.name,
      row.email,
      row.phone,
      row.role,
      row.status,
      row.payment_status,
      row.customer_name
    ].some(value =>
      String(value || "")
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    )
  );

  return (
    <section className="sp-overview">
      <div className="sp-page-heading">
        <h1>Manage {title}</h1>
        <p>
          View and manage your Plantify {kind}.
        </p>
      </div>

      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div
          className="sp-order-success"
          role="status"
        >
          {success}
        </div>
      )}

      <div
        className={`sp-record-summary ${
          kind === "users"
            ? "sp-hide-summary"
            : ""
        }`}
      >
        <div className="sp-stat blue">
          <span>Total {title}</span>

          <strong>
            {loading ? "..." : rows.length}
          </strong>

          <ShoppingBag size={26} />
        </div>
      </div>

      <section className="sp-panel sp-records">
        <h2>
          <ShoppingBag size={22} />
          {title} List
        </h2>

        <div className="sp-record-toolbar">
          <div className="sp-record-search">
            <Search size={19} />

            <input
              type="search"
              className="sp-search"
              placeholder={`Search ${kind}...`}
              value={search}
              onChange={e =>
                setSearch(e.target.value)
              }
            />
          </div>

          <button
            type="button"
            className="primary-button"
            disabled={loading}
            onClick={() =>
              setRefresh(value => value + 1)
            }
          >
            <RefreshCw size={17} />
            Refresh Data
          </button>
        </div>

        {loading ? (
          <div className="admin-empty-state">
            <RefreshCw
              size={35}
              className="sp-spinning"
            />
            <p>Loading {kind}...</p>
          </div>
        ) : (
          <div className="admin-table-wrapper">
            <table className="admin-products-table">
              <thead>
                <tr>
                  {isOrders
                    ? [
                        "Order ID",
                        "Customer",
                        "Total",
                        "Payment",
                        "Manage Status"
                      ].map(heading => (
                        <th key={heading}>
                          {heading}
                        </th>
                      ))
                    : [
                        "Name",
                        "Email",
                        "Phone",
                        "Role"
                      ].map(heading => (
                        <th key={heading}>
                          {heading}
                        </th>
                      ))}
                </tr>
              </thead>

              <tbody>
                {filtered.map(row => (
                  <tr key={row.id}>
                    {isOrders ? (
                      <>
                        <td>
                          {String(row.id).slice(0, 8)}
                        </td>

                        <td>
                          {row.customer_name ||
                            row.full_name ||
                            "—"}
                        </td>

                        <td>
                          {money(row.total_amount)}
                        </td>

                        <td>
                          <span
                            className={`sp-payment-status ${getPaymentStatus(
                              row
                            )}`}
                          >
                            {getPaymentStatus(row)}
                          </span>
                        </td>

                        <td>
                          <select
                            className="sp-order-status-select"
                            value={getPaymentStatus(row)}
                            disabled={
                              updatingId === row.id ||
                              getPaymentStatus(row) ===
                                "paid"
                            }
                            onChange={e =>
                              updateOrderStatus(
                                row,
                                e.target.value
                              )
                            }
                            aria-label={`Manage order ${row.id} status`}
                          >
                            <option value="pending">
                              Pending
                            </option>

                            <option value="paid">
                              Paid
                            </option>

                            <option value="cancelled">
                              Cancelled
                            </option>
                          </select>

                          {updatingId === row.id && (
                            <small className="sp-order-updating">
                              Saving...
                            </small>
                          )}
                        </td>
                      </>
                    ) : (
                      <>
                        <td>
                          {row.full_name ||
                            row.name ||
                            "Unnamed User"}
                        </td>

                        <td>{row.email || "—"}</td>

                        <td>{row.phone || "—"}</td>

                        <td>
                          <span className="sp-role">
                            {row.role || "Unknown"}
                          </span>
                        </td>
                      </>
                    )}
                  </tr>
                ))}

                {!filtered.length && (
                  <tr>
                    <td colSpan={isOrders ? 5 : 4}>
                      <div className="admin-empty-state">
                        <ShoppingBag size={42} />

                        <h3>No records found</h3>

                        <p>
                          Try another search or refresh.
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {!loading && (
          <div className="sp-record-footer">
            Showing {filtered.length} of{" "}
            {rows.length} {kind}
          </div>
        )}
      </section>
    </section>
  );
}

function ProductPage({ add }) {
  return (
    <div className="sp-product-page">
      <div className="sp-page-heading">
        <h1>
          {add
            ? "Add New Product"
            : "Manage Products"}
        </h1>
      </div>

      <AdminProducts />
    </div>
  );
}

export default function AdminDashboard() {
  const { user, logout } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] =
    useState(false);

  const links = [
    {
      label: "Dashboard",
      path: "/admin",
      icon: LayoutDashboard
    },
    {
      label: "Manage Customers",
      path: "/admin/customers",
      icon: Users
    },
    {
      label: "Add Product",
      path: "/admin/products/add",
      icon: PackagePlus
    },
    {
      label: "Manage Products",
      path: "/admin/products",
      icon: Package
    },
    {
      label: "Add Categories",
      path: "/admin/categories",
      icon: FolderPlus
    },
    {
      label: "Manage Users",
      path: "/admin/users",
      icon: UserRound
    },
    {
      label: "Manage Orders",
      path: "/admin/orders",
      icon: ShoppingBag
    }
  ];

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    try {
      await logout();

      navigate("/login", {
        replace: true
      });
    } catch (error) {
      console.error("Admin logout failed:", error);
    }
  };

  const closeSidebar = () => {
    setMobileOpen(false);
  };

  return (
    <div className="sp-admin">
      {mobileOpen && (
        <button
          type="button"
          className="sp-sidebar-overlay"
          aria-label="Close sidebar"
          onClick={closeSidebar}
        />
      )}

      <aside
        className={`sp-sidebar ${
          mobileOpen ? "sp-sidebar-open" : ""
        }`}
      >
        <div className="sp-brand">
          <Leaf size={30} />
          <span>Plantify</span>

          <button
            type="button"
            className="sp-sidebar-close"
            onClick={closeSidebar}
            aria-label="Close admin sidebar"
          >
            <X size={22} />
          </button>
        </div>

        <p className="sp-sidebar-label">
          MANAGEMENT
        </p>

        <nav className="sp-sidebar-nav">
          {links.map(link => {
            const Icon = link.icon;

            return (
              <NavLink
                key={link.path}
                to={link.path}
                end={link.path === "/admin"}
                onClick={closeSidebar}
                className={({ isActive }) =>
                  isActive ? "active" : ""
                }
              >
                <Icon size={20} />
                <span>{link.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <button
          type="button"
          className="sp-logout"
          onClick={handleLogout}
        >
          <LogOut size={20} />
          <span>Logout</span>
        </button>
      </aside>

      <main className="sp-main">
        <header className="sp-topbar">
          <button
            type="button"
            className="sp-mobile-menu"
            aria-label="Toggle admin menu"
            aria-expanded={mobileOpen}
            onClick={() =>
              setMobileOpen(value => !value)
            }
          >
            {mobileOpen ? (
              <X size={24} />
            ) : (
              <Menu size={24} />
            )}
          </button>

          <span className="sp-topbar-title">
            Administration
          </span>

          <div className="sp-admin-account">
            <UserCog size={20} />
            <span>
              {user?.full_name ||
                user?.name ||
                user?.email ||
                "Admin"}
            </span>
          </div>
        </header>

        <div className="sp-content">
          <Routes>
            <Route
              index
              element={<Overview />}
            />

            <Route
              path="customers"
              element={<Records kind="customers" />}
            />

            <Route
              path="users"
              element={<Records kind="users" />}
            />

            <Route
              path="orders"
              element={<Records kind="orders" />}
            />

            <Route
              path="products"
              element={<ProductPage add={false} />}
            />

            <Route
              path="products/add"
              element={<ProductPage add={true} />}
            />

            <Route
              path="categories"
              element={<AdminCategories />}
            />
          </Routes>
        </div>
      </main>
    </div>
  );
}
