
import { NavLink, useNavigate } from "react-router-dom";
import { useState } from "react";
import {
  House,
  Sprout,
  ShoppingCart,
  User,
  Bot,
  LogOut
} from "lucide-react";
import { useAuth } from "../Context/AuthContext";
import "../Style/Navbar.css";

export default function BottomNav() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const handleLogout = async () => {
    try {
      await logout();
      setShowProfileMenu(false);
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
      path: user?.role === "admin" ? "/admin" : "/settings",
      icon: User,
      label: "Profile"
    }
  ];

  return (
    <nav className="pwa-bottom-nav">
      {navigation.map(({ path, icon: Icon, label }) => (
        <NavLink
          key={label}
          to={path}
          end={path === "/"}
          className={({ isActive }) =>
            isActive ? "active" : ""
          }
          onClick={() => {
            if (label === "Profile") {
              setShowProfileMenu((previous) => !previous);
            } else {
              setShowProfileMenu(false);
            }
          }}
        >
          <Icon size={22} />
          <span>{label}</span>
        </NavLink>
      ))}

      {user && user.role !== "admin" && showProfileMenu && (
        <div className="pwa-profile-menu">
          <button
            type="button"
            className="pwa-profile-logout"
            onClick={handleLogout}
          >
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      )}
    </nav>
  );
}
