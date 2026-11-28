import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Package,
  PackagePlus,
  Pencil,
  Trash2,
  ArrowLeft,
  Search
} from "lucide-react";
import api from "../ApiClient/api";
import "../Style/AdminDashboard.css";

const initialForm = {
  name: "",
  description: "",
  price: "",
  stock: "",
  category_id: "",
  image_url: ""
};

const formatPrice = (amount) =>
  "\u20B1" +
  Number(amount || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

export default function AdminProducts() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    loadProducts();
    loadCategories();
  }, []);

  async function loadProducts() {
    try {
      const response = await api.get("/products");
      const data = response.data;

      const list = Array.isArray(data)
        ? data
        : data.products ??
          data.data?.products ??
          data.data ??
          [];

      setProducts(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error("LOAD PRODUCTS ERROR:", err);
      setError("Unable to load products.");
    }
  }

  async function loadCategories() {
    try {
      const response = await api.get("/categories");
      const data = response.data;

      const list = Array.isArray(data)
        ? data
        : data.categories ??
          data.data?.categories ??
          data.data ??
          [];

      setCategories(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error("LOAD CATEGORIES ERROR:", err);
      setError("Unable to load categories.");
    }
  }

  function handleChange(e) {
    const { name, value } = e.target;

    setForm(previous => ({
      ...previous,
      [name]: value
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();

    setError("");
    setMessage("");

    if (
      !form.name.trim() ||
      form.price === "" ||
      form.stock === ""
    ) {
      setError("Please complete all required fields.");
      return;
    }

    if (
      !Number.isFinite(Number(form.price)) ||
      Number(form.price) < 0 ||
      !Number.isInteger(Number(form.stock)) ||
      Number(form.stock) < 0
    ) {
      setError(
        "Enter a valid price and whole-number stock quantity."
      );
      return;
    }

    const productData = {
      name: form.name.trim(),
      description: form.description.trim(),
      price: Number(form.price),
      stock: Number(form.stock),
      category_id: form.category_id || null,
      image_url: form.image_url.trim() || null
    };

    setLoading(true);

    try {
      if (editingId) {
        await api.put(
          `/products/${editingId}`,
          productData
        );

        setMessage("Product updated successfully!");
      } else {
        await api.post("/products", productData);

        setMessage("Product added successfully!");
      }

      setForm(initialForm);
      setEditingId(null);

      await loadProducts();
    } catch (err) {
      console.error("SAVE PRODUCT ERROR:", err);

      setError(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        "Unable to save product."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleEdit(product) {
    setEditingId(product.id);

    setForm({
      name: product.name || "",
      description: product.description || "",
      price: String(product.price ?? ""),
      stock: String(
        product.stock ??
        product.stock_quantity ??
        ""
      ),
      category_id: product.category_id || "",
      image_url: product.image_url || ""
    });

    setError("");
    setMessage("");

    document
      .getElementById("add-product")
      ?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
  }

  async function handleDelete(id) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this product?"
    );

    if (!confirmed) return;

    setError("");
    setMessage("");

    try {
      await api.delete(`/products/${id}`);

      if (editingId === id) {
        setEditingId(null);
        setForm(initialForm);
      }

      setMessage("Product deleted successfully!");

      await loadProducts();
    } catch (err) {
      console.error("DELETE PRODUCT ERROR:", err);

      setError(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        "Unable to delete product."
      );
    }
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(initialForm);
    setError("");
    setMessage("");
  }

  function getCategoryName(product) {
    return (
      product.categories?.name ||
      categories.find(
        category => category.id === product.category_id
      )?.name ||
      "Uncategorized"
    );
  }

  const filteredProducts = products.filter(product =>
    [
      product.name,
      product.description,
      getCategoryName(product)
    ].some(value =>
      String(value || "")
        .toLowerCase()
        .includes(search.toLowerCase())
    )
  );

  return (
    <div className="admin-products-page">

      <div className="admin-products-header">
        <div>
          <p className="eyebrow">
            PLANTIFY ADMIN
          </p>

          <h1>Product Management</h1>

          <p>
            Manage the products available in your shop.
          </p>
        </div>

        <Link to="/admin" className="primary-button">
          <ArrowLeft size={18} />
          Back to Dashboard
        </Link>
      </div>

      <div className="sp-stats">

        <div className="sp-stat blue">
          <span>Total Products</span>
          <strong>{products.length}</strong>
          <Package size={26} />
        </div>

        <div className="sp-stat green">
          <span>In Stock</span>

          <strong>
            {
              products.filter(
                product =>
                  Number(
                    product.stock ??
                    product.stock_quantity ??
                    0
                  ) > 0
              ).length
            }
          </strong>

          <Package size={26} />
        </div>

        <div className="sp-stat orange">
          <span>Low Stock</span>

          <strong>
            {
              products.filter(product => {
                const stock = Number(
                  product.stock ??
                  product.stock_quantity ??
                  0
                );

                return stock > 0 && stock <= 5;
              }).length
            }
          </strong>

          <Package size={26} />
        </div>

        <div className="sp-stat red">
          <span>Out of Stock</span>

          <strong>
            {
              products.filter(
                product =>
                  Number(
                    product.stock ??
                    product.stock_quantity ??
                    0
                  ) === 0
              ).length
            }
          </strong>

          <Package size={26} />
        </div>

      </div>

      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      {message && (
        <div className="success-message" role="status">
          {message}
        </div>
      )}

      <div
        id="add-product"
        className="admin-product-form-card"
      >
        <h2>
          <PackagePlus size={23} />

          {editingId
            ? "Edit Product"
            : "Add New Product"}
        </h2>

        <form onSubmit={handleSubmit}>

          <div className="admin-form-grid">

            <div>
              <label htmlFor="product-name">
                Product Name *
              </label>

              <input
                id="product-name"
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="Enter product name"
                required
              />
            </div>

            <div>
              <label htmlFor="product-price">
                Price ({"\u20B1"}) *
              </label>

              <input
                id="product-price"
                type="number"
                name="price"
                value={form.price}
                onChange={handleChange}
                min="0"
                step="0.01"
                placeholder="0.00"
                required
              />
            </div>

            <div>
              <label htmlFor="product-stock">
                Stock Quantity *
              </label>

              <input
                id="product-stock"
                type="number"
                name="stock"
                value={form.stock}
                onChange={handleChange}
                min="0"
                step="1"
                placeholder="0"
                required
              />
            </div>

            <div>
              <label htmlFor="product-category">
                Category
              </label>

              <select
                id="product-category"
                name="category_id"
                value={form.category_id}
                onChange={handleChange}
              >
                <option value="">
                  Select Category
                </option>

                {categories.map(category => (
                  <option
                    key={category.id}
                    value={category.id}
                  >
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-form-full">
              <label htmlFor="product-image">
                Product Image URL
              </label>

              <input
                id="product-image"
                type="url"
                name="image_url"
                value={form.image_url}
                onChange={handleChange}
                placeholder="https://example.com/plant.jpg"
              />

              {form.image_url && (
                <div className="admin-image-preview">
                  <img
                    src={form.image_url}
                    alt="Product preview"
                    onError={e => {
                      e.currentTarget.style.display =
                        "none";
                    }}
                    onLoad={e => {
                      e.currentTarget.style.display =
                        "block";
                    }}
                  />
                </div>
              )}
            </div>

            <div className="admin-form-full">
              <label htmlFor="product-description">
                Description
              </label>

              <textarea
                id="product-description"
                name="description"
                value={form.description}
                onChange={handleChange}
                placeholder="Describe your product..."
                rows={4}
              />
            </div>

          </div>

          <div className="admin-form-actions">

            <button
              type="submit"
              className="primary-button"
              disabled={loading}
            >
              <PackagePlus size={18} />

              {loading
                ? "Saving..."
                : editingId
                  ? "Update Product"
                  : "Add Product"}
            </button>

            {editingId && (
              <button
                type="button"
                className="secondary-button"
                onClick={cancelEdit}
              >
                Cancel
              </button>
            )}

          </div>

        </form>
      </div>

      <div
        id="manage-products"
        className="admin-product-list"
      >
        <h2>
          <Package size={23} />
          All Products ({products.length})
        </h2>

        <div className="admin-product-search">
          <Search size={20} />

          <input
            type="search"
            aria-label="Search products"
            placeholder="Search products..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        {filteredProducts.length === 0 ? (
          <div className="admin-empty-state">
            <Package size={42} />
            <p>No products found.</p>
          </div>
        ) : (
          <div className="admin-table-wrapper">

            <table className="admin-products-table">

              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredProducts.map(product => {
                  const stock = Number(
                    product.stock ??
                    product.stock_quantity ??
                    0
                  );

                  return (
                    <tr key={product.id}>

                      <td>
                        <div className="admin-product-cell">

                          {product.image_url ? (
                            <img
                              src={product.image_url}
                              alt={product.name}
                              loading="lazy"
                              className="admin-product-image"
                              onError={e => {
                                e.currentTarget.style.display =
                                  "none";
                              }}
                            />
                          ) : (
                            <div className="admin-product-placeholder">
                              <Package size={23} />
                            </div>
                          )}

                          <strong>
                            {product.name}
                          </strong>

                        </div>
                      </td>

                      <td>
                        {getCategoryName(product)}
                      </td>

                      <td>
                        {formatPrice(product.price)}
                      </td>

                      <td>{stock}</td>

                      <td>
                        <span
                          className={`admin-stock-status ${
                            stock === 0
                              ? "out-stock"
                              : stock <= 5
                                ? "low-stock"
                                : "in-stock"
                          }`}
                        >
                          {stock === 0
                            ? "Out of Stock"
                            : stock <= 5
                              ? "Low Stock"
                              : "In Stock"}
                        </span>
                      </td>

                      <td className="admin-product-actions">

                        <button
                          type="button"
                          onClick={() => handleEdit(product)}
                          className="edit-button"
                        >
                          <Pencil size={15} />
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleDelete(product.id)
                          }
                          className="delete-button"
                        >
                          <Trash2 size={15} />
                          Delete
                        </button>

                      </td>

                    </tr>
                  );
                })}
              </tbody>

            </table>

          </div>
        )}

      </div>

    </div>
  );
}