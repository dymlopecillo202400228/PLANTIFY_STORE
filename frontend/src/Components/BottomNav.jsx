import { NavLink } from "react-router-dom";
import {
  House,
  Sprout,
  ShoppingCart,
  User,
  Bot
} from "lucide-react";
import { useAuth } from "../Context/AuthContext";

export default function BottomNav() {
  const { user } = useAuth();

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
      aria-label="Mobile navigation"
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
    </nav>
  );
}