import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  FolderPlus,
  Layers,
  Trash2,
  ArrowLeft,
  Leaf,
  Search,
  FolderOpen
} from "lucide-react";
import api from "../ApiClient/api";
import "../Style/AdminDashboard.css";

export default function AdminCategories() {
  const [categories, setCategories] = useState([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadCategories = async () => {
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
      setError("");
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        "Unable to load categories."
      );
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  const addCategory = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!name.trim()) {
      setError("Category name is required.");
      return;
    }

    const exists = categories.some(
      category =>
        category.name?.trim().toLowerCase() ===
        name.trim().toLowerCase()
    );

    if (exists) {
      setError("This category already exists.");
      return;
    }

    setLoading(true);

    try {
      await api.post("/categories", {
        name: name.trim(),
        description: description.trim()
      });

      setName("");
      setDescription("");

      setSuccess("Category added successfully!");

      await loadCategories();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        "Unable to add category."
      );
    } finally {
      setLoading(false);
    }
  };

  const deleteCategory = async (id) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this category?"
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      await api.delete(`/categories/${id}`);

      setSuccess("Category deleted successfully!");

      await loadCategories();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        "Unable to delete category."
      );
    }
  };

  const filteredCategories = categories.filter(
    category =>
      [
        category.name,
        category.description
      ].some(value =>
        String(value || "")
          .toLowerCase()
          .includes(search.toLowerCase())
      )
  );

  return (
    <div className="category-page">

      <div className="category-heading">

        <div>
          <p className="category-eyebrow">
            PLANTIFY MANAGEMENT
          </p>

          <h1>Manage Categories</h1>

          <p>
            Organize your plants and gardening products.
          </p>
        </div>

        <Link to="/admin" className="primary-button">
          <ArrowLeft size={18} />
          Back to Dashboard
        </Link>

      </div>

      <div className="sp-stats">

        <div className="sp-stat blue">
          <span>Total Categories</span>

          <strong>{categories.length}</strong>

          <Layers size={26} />
        </div>

        <div className="sp-stat green">
          <span>With Description</span>

          <strong>
            {
              categories.filter(
                category => category.description?.trim()
              ).length
            }
          </strong>

          <FolderOpen size={26} />
        </div>

        <div className="sp-stat orange">
          <span>Without Description</span>

          <strong>
            {
              categories.filter(
                category => !category.description?.trim()
              ).length
            }
          </strong>

          <Leaf size={26} />
        </div>

      </div>

      {error && (
        <div className="category-error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="category-success" role="status">
          {success}
        </div>
      )}

      <div className="category-card">

        <h2>
          <FolderPlus size={24} />
          Add New Category
        </h2>

        <form
          onSubmit={addCategory}
          className="category-form"
        >

          <label htmlFor="category-name">
            Category Name *
          </label>

          <input
            id="category-name"
            type="text"
            placeholder="e.g. Indoor Plants"
            value={name}
            onChange={e => setName(e.target.value)}
            required
            maxLength={100}
          />

          <label htmlFor="category-description">
            Description
          </label>

          <textarea
            id="category-description"
            placeholder="Enter category description"
            value={description}
            onChange={e =>
              setDescription(e.target.value)
            }
            rows={4}
          />

          <button
            type="submit"
            disabled={loading}
          >
            <FolderPlus size={18} />

            {loading
              ? "Saving..."
              : "Add Category"}
          </button>

        </form>

      </div>

      <div className="category-card">

        <h2>
          <Layers size={23} />
          Existing Categories ({categories.length})
        </h2>

        <div className="admin-product-search">

          <Search size={20} />

          <input
            type="search"
            aria-label="Search categories"
            placeholder="Search categories..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />

        </div>

        {filteredCategories.length === 0 ? (
          <div className="admin-empty-state">

            <FolderOpen size={45} />

            <h3>No categories found</h3>

            <p>
              {search
                ? "Try another search."
                : "Add your first category to get started."}
            </p>

          </div>
        ) : (
          <div className="category-list">

            {filteredCategories.map(category => (
              <div
                className="category-item"
                key={category.id}
              >

                <div className="category-item-icon">
                  <Leaf size={24} />
                </div>

                <div className="category-item-info">

                  <h3>{category.name}</h3>

                  <p>
                    {category.description ||
                      "No description"}
                  </p>

                </div>

                <button
                  type="button"
                  className="category-delete"
                  onClick={() =>
                    deleteCategory(category.id)
                  }
                >
                  <Trash2 size={16} />
                  Delete
                </button>

              </div>
            ))}

          </div>
        )}

      </div>

    </div>
  );
}