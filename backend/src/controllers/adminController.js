import { supabase } from "../config/Supabase.js";

export const getDashboard = async (req, res) => {
  try {
    const [
      products,
      orders,
      customers,
      sales
    ] = await Promise.all([
      supabase
        .from("products")
        .select("*", {
          count: "exact",
          head: true
        }),

      supabase
        .from("orders")
        .select("*", {
          count: "exact",
          head: true
        }),

      supabase
        .from("profiles")
        .select("*", {
          count: "exact",
          head: true
        })
        .eq("role", "customer"),

      supabase
        .from("orders")
        .select("total_amount")
        .eq("payment_status", "paid")
    ]);

    if (products.error) throw products.error;
    if (orders.error) throw orders.error;
    if (customers.error) throw customers.error;
    if (sales.error) throw sales.error;

    const totalSales = (sales.data || []).reduce(
      (total, order) =>
        total + Number(order.total_amount || 0),
      0
    );

    const stats = {
      totalProducts: products.count || 0,
      totalOrders: orders.count || 0,
      totalCustomers: customers.count || 0,
      totalSales
    };

    return res.status(200).json({
      success: true,
      stats,
      dashboard: stats
    });

  } catch (error) {
    console.error("ADMIN DASHBOARD ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load admin dashboard."
    });
  }
};

export const getUsers = async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("*");

    if (error) throw error;

    const users = (data || []).map(user => ({
      id: user.id,
      full_name: user.full_name || user.name || "",
      email: user.email || "",
      phone: user.phone || "",
      role: user.role || "unknown",
      created_at: user.created_at || null
    }));

    return res.status(200).json({
      success: true,
      users
    });

  } catch (error) {
    console.error("GET USERS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve users."
    });
  }
};

export const getCustomers = async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("role", "customer");

    if (error) throw error;

    const customers = (data || []).map(customer => ({
      id: customer.id,
      full_name: customer.full_name || "",
      email: customer.email || "",
      phone: customer.phone || "",
      role: customer.role
    }));

    return res.status(200).json({
      success: true,
      customers
    });

  } catch (error) {
    console.error("GET CUSTOMERS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve customers."
    });
  }
};

export const getOrders = async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("orders")
      .select("*")
      .order("created_at", {
        ascending: false
      });

    if (error) throw error;

    return res.status(200).json({
      success: true,
      orders: data || []
    });

  } catch (error) {
    console.error("GET ORDERS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve orders."
    });
  }
};