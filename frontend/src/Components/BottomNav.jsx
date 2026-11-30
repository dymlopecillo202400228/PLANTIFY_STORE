
import { NavLink, useNavigate } from "react-router-dom";
import {
  House,
  Sprout,
  ShoppingCart,
  User,
  Bot,
  LogOut
} from "lucide-react";
import { useAuth } from "../Context/AuthContext";

export default function BottomNav() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  const navigation = [
    {
      path: "/",
      icon: House,
      label: "Home"
    },
    {
      path: "/products",
      icon: Sprout,
      label: "Shop"
    },
    {
      path: "/cart",
      icon: ShoppingCart,
      label: "Cart"
    },
    {
      path: "/ai-assistant",
      icon: Bot,
      label: "AI"
    },
    {
      path: user
        ? user.role === "admin"
          ? "/admin"
          : "/settings"
        : "/login",
      icon: User,
      label: "Profile"
    }
  ];

  return (
    <nav
      className="pwa-bottom-nav"
      aria-label="Customer mobile navigation"
    >
      {navigation.map(({ path, icon: Icon, label }) => (
        <NavLink
          key={label}
          to={path}
          end={path === "/"}
          className={({ isActive }) =>
            isActive ? "active" : ""
          }
          aria-label={label}
        >
          <Icon size={22} />
          <span>{label}</span>
        </NavLink>
      ))}

      {user && user.role !== "admin" && (
        <button
          type="button"
          className="pwa-bottom-logout"
          onClick={handleLogout}
          aria-label="Logout"
        >
          <LogOut size={22} />
          <span>Logout</span>
        </button>
      )}
    </nav>
  );
}
