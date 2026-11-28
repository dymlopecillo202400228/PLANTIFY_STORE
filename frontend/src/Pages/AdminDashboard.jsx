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
  PackagePlus,
  Package,
  FolderPlus,
  ShoppingBag,
  Menu,
  LogOut,
  Wallet,
  ChartColumn,
  RefreshCw,
  Search
} from "lucide-react";
import api from "../ApiClient/api";
import { useAuth } from "../Context/AuthContext";
import AdminProducts from "./AdminProducts";
import AdminCategories from "./AdminCategories";
import "../Style/AdminDashboard.css";

const money = value =>
  new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP"
  }).format(Number(value || 0));

const links = [
  ["/admin", "Dashboard", LayoutDashboard],
  ["/admin/customers", "Manage Customers", Users],
  ["/admin/products/add", "Add Product", PackagePlus],
  ["/admin/products", "Manage Products", Package],
  ["/admin/categories", "Add Categories", FolderPlus],
  ["/admin/users", "Manage Users", UserRound],
  ["/admin/orders", "Manage Orders", ShoppingBag]
];

const extractRecords = (body, kind) => {
  const candidates = [
    body,
    body?.[kind],
    body?.data?.[kind],
    body?.data?.records,
    body?.records,
    body?.data
  ];

  const records = candidates.find(Array.isArray);

  if (!records) {
    throw new Error(`Invalid ${kind} response from server.`);
  }

  return records;
};

function Overview() {
  const [stats, setStats] = useState(null);
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    Promise.all([
      api.get("/admin/dashboard", {
        signal: controller.signal
      }),
      api.get("/admin/orders", {
        signal: controller.signal
      })
    ])
      .then(([a, b]) => {
        if (controller.signal.aborted) return;

        setStats(
          a.data.stats ??
          a.data.data?.stats ??
          a.data.data ??
          null
        );

        setOrders(extractRecords(b.data, "orders"));
      })
      .catch(err => {
        if (!controller.signal.aborted) {
          setError(
            err.response?.data?.error?.message ||
            err.response?.data?.message ||
            "Unable to load dashboard data."
          );
        }
      });

    return () => controller.abort();
  }, []);

  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date();

    date.setDate(date.getDate() - 6 + i);

    const total = orders
      .filter(
        order =>
          order.payment_status === "paid" &&
          new Date(order.created_at).toDateString() ===
            date.toDateString()
      )
      .reduce(
        (sum, order) =>
          sum + Number(order.total_amount || 0),
        0
      );

    return {
      label: date.toLocaleDateString("en-PH", {
        weekday: "short"
      }),
      total
    };
  });

  const max = Math.max(
    1,
    ...days.map(day => day.total)
  );

  const cards = [
    [
      "Customers",
      stats?.totalCustomers,
      Users,
      "blue"
    ],
    [
      "Revenue",
      stats?.totalSales != null
        ? money(stats.totalSales)
        : null,
      Wallet,
      "green"
    ],
    [
      "Products",
      stats?.totalProducts,
      Package,
      "orange"
    ],
    [
      "Orders",
      stats?.totalOrders,
      ShoppingBag,
      "red"
    ]
  ];

  return (
    <section className="sp-overview">
      <div className="sp-page-heading">
        <h1>Dashboard Overview</h1>
        <p>Monitor your Plantify store.</p>
      </div>

      {error && (
        <div className="error-message">
          {error}
        </div>
      )}

      <div className="sp-stats">
        {cards.map(([label, value, Icon, color]) => (
          <div
            key={label}
            className={`sp-stat ${color}`}
          >
            <div className="sp-stat-info">
              <span>{label}</span>
              <strong>{value ?? "—"}</strong>
            </div>

            <div className="sp-stat-icon">
              <Icon size={25} />
            </div>
          </div>
        ))}
      </div>

      <div className="sp-panels">
        <section className="sp-panel">
          <h2>
            <ChartColumn size={20} />
            Weekly Paid Sales
          </h2>

          <div className="sp-chart">
            {days.map((day, index) => (
              <div
                className="sp-chart-column"
                key={index}
              >
                <small>{money(day.total)}</small>

                <div className="sp-track">
                  <i
                    style={{
                      height: `${day.total / max * 100}%`
                    }}
                  />
                </div>

                <span>{day.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="sp-panel">
          <h2>Quick Management</h2>

          <div className="sp-quick-grid">
            {links.slice(1).map(([to, label, Icon]) => (
              <NavLink
                key={to}
                to={to}
                className="sp-quick-link"
              >
                <Icon size={18} />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        </section>
      </div>
    </section>
  );
}

function Records({ kind }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadRecords = async () => {
      setLoading(true);
      setError("");
      setRows([]);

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
          const status = err.response?.status;

          const message =
            err.response?.data?.error?.message ||
            err.response?.data?.message ||
            err.message ||
            `Unable to load ${kind}.`;

          console.error(
            `LOAD ${kind.toUpperCase()} ERROR:`,
            status,
            message
          );

          setError(
            status
              ? `Error ${status}: ${message}`
              : message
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

  const isOrders = kind === "orders";

  const title =
    kind.charAt(0).toUpperCase() + kind.slice(1);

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
        <p>View your Plantify {kind} records.</p>
      </div>

      <div className="sp-record-summary">
        <div className="sp-stat blue">
          <span>Total {title}</span>

          <strong>
            {loading || error ? "—" : rows.length}
          </strong>

          {isOrders ? (
            <ShoppingBag size={26} />
          ) : (
            <Users size={26} />
          )}
        </div>

        {!isOrders && (
          <>
            <div className="sp-stat green">
              <span>Customers</span>

              <strong>
                {loading || error
                  ? "—"
                  : rows.filter(
                      row => row.role === "customer"
                    ).length}
              </strong>

              <Users size={26} />
            </div>

            <div className="sp-stat orange">
              <span>Administrators</span>

              <strong>
                {loading || error
                  ? "—"
                  : rows.filter(
                      row => row.role === "admin"
                    ).length}
              </strong>

              <UserRound size={26} />
            </div>
          </>
        )}
      </div>

      <section className="sp-panel sp-records">
        <h2>
          {isOrders ? (
            <ShoppingBag size={22} />
          ) : (
            <Users size={22} />
          )}

          {title} List
        </h2>

        <div className="sp-record-toolbar">
          <div className="sp-record-search">
            <Search size={19} />

            <input
              type="search"
              className="sp-search"
              aria-label={`Search ${kind}`}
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
            <RefreshCw
              size={17}
              className={loading ? "sp-spinning" : ""}
            />

            {loading ? "Loading..." : "Refresh Data"}
          </button>
        </div>

        {error && (
          <div
            className="error-message"
            role="alert"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="admin-empty-state">
            <RefreshCw
              size={35}
              className="sp-spinning"
            />

            <p>Retrieving {kind}...</p>
          </div>
        ) : (
          <div className="admin-table-wrapper">
            <table className="admin-products-table">
              <thead>
                <tr>
                  {(isOrders
                    ? [
                        "Order ID",
                        "Customer",
                        "Total",
                        "Payment"
                      ]
                    : [
                        "Name",
                        "Email",
                        "Phone",
                        "Role"
                      ]
                  ).map(heading => (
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
                            className={`sp-payment-status ${
                              row.payment_status || "unknown"
                            }`}
                          >
                            {row.payment_status || "Unknown"}
                          </span>
                        </td>
                      </>
                    ) : (
                      <>
                        <td>
                          <div className="sp-user-cell">
                            <div className="sp-user-avatar">
                              <UserRound size={21} />
                            </div>

                            <strong>
                              {row.full_name ||
                                row.name ||
                                "Unnamed User"}
                            </strong>
                          </div>
                        </td>

                        <td>
                          {row.email || "—"}
                        </td>

                        <td>
                          {row.phone || "—"}
                        </td>

                        <td>
                          <span
                            className={`sp-role ${
                              row.role || "unknown"
                            }`}
                          >
                            {row.role || "Unknown"}
                          </span>
                        </td>
                      </>
                    )}
                  </tr>
                ))}

                {!filtered.length && (
                  <tr>
                    <td colSpan={4}>
                      <div className="admin-empty-state">
                        <Users size={42} />

                        <h3>
                          {error
                            ? "Records unavailable"
                            : "No records found"}
                        </h3>

                        <p>
                          {error
                            ? "Check the API error and refresh."
                            : search
                              ? "Try another search."
                              : `No ${kind} available.`}
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && (
          <div className="sp-record-footer">
            Showing {filtered.length} of {rows.length}{" "}
            {kind}
          </div>
        )}
      </section>
    </section>
  );
}

function ProductPage({ add }) {
  const location = useLocation();

  useEffect(() => {
    document
      .getElementById(
        add ? "add-product" : "manage-products"
      )
      ?.scrollIntoView({
        block: "start",
        behavior: "smooth"
      });
  }, [add, location.pathname]);

  return <AdminProducts />;
}

export default function AdminDashboard() {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="sp-admin">
      <aside
        className={`sp-sidebar ${open ? "open" : ""}`}
      >
        <div className="sp-brand">
          <Leaf size={27} />
          Plantify
        </div>

        <small>MANAGEMENT</small>

        <nav>
          {links.map(([to, label, Icon]) => (
            <NavLink
              end
              key={to}
              to={to}
              onClick={() => setOpen(false)}
            >
              <Icon size={19} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <button
          type="button"
          onClick={handleLogout}
        >
          <LogOut size={19} />
          Logout
        </button>
      </aside>

      {open && (
        <button
          type="button"
          className="sp-sidebar-overlay"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
      )}

      <main className="sp-main">
        <header className="sp-top sp-topbar">
          <div className="sp-topbar-left">
            <button
              type="button"
              className="sp-menu-toggle"
              aria-label="Toggle navigation"
              aria-expanded={open}
              onClick={() =>
                setOpen(value => !value)
              }
            >
              <Menu size={24} />
            </button>

            <span>Administration</span>
          </div>

          <span className="sp-account">
            <UserRound size={21} />

            {user?.full_name ||
              user?.name ||
              "Admin"}
          </span>
        </header>

        <div className="sp-content">
          <Routes>
            <Route
              index
              element={<Overview />}
            />

            <Route
              path="products/add"
              element={<ProductPage add />}
            />

            <Route
              path="products"
              element={<ProductPage />}
            />

            <Route
              path="categories"
              element={<AdminCategories />}
            />

            <Route
              path="customers"
              element={
                <Records
                  key="customers"
                  kind="customers"
                />
              }
            />

            <Route
              path="users"
              element={
                <Records
                  key="users"
                  kind="users"
                />
              }
            />

            <Route
              path="orders"
              element={
                <Records
                  key="orders"
                  kind="orders"
                />
              }
            />

            <Route
              path="*"
              element={<Overview />}
            />
          </Routes>
        </div>
      </main>
    </div>
  );
}