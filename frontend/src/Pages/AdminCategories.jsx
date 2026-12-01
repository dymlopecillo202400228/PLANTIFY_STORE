
import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  FolderPlus,
  Layers,
  Trash2,
  ArrowLeft,
  Leaf,
  Search,
  FolderOpen,
  CheckCircle2,
  AlertCircle
} from "lucide-react";

import api from "../ApiClient/api";
import "../Style/AdminDashboard.css";

export default function AdminCategories() {
  const [categories, setCategories] = useState([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [deletingId, setDeletingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadCategories = useCallback(async () => {
    setLoadingCategories(true);

    try {
      const response = await api.get("/categories");
      const data = response.data;

      const list = Array.isArray(data)
        ? data
        : data?.categories ??
          data?.data?.categories ??
          data?.data ??
          [];

      setCategories(Array.isArray(list) ? list : []);
      setError("");
    } catch (err) {
      console.error(
        "LOAD CATEGORIES ERROR:",
        err.response?.data || err
      );

      setCategories([]);

      setError(
        err.response?.data?.message ||
          err.response?.data?.error?.message ||
          "Unable to load categories. Please check your API."
      );
    } finally {
      setLoadingCategories(false);
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const addCategory = async e => {
    e.preventDefault();

    setError("");
    setSuccess("");

    const trimmedName = name.trim();
    const trimmedDescription = description.trim();

    if (!trimmedName) {
      setError("Category name is required.");
      return;
    }

    const exists = categories.some(
      category =>
        String(category.name || "")
          .trim()
          .toLowerCase() === trimmedName.toLowerCase()
    );

    if (exists) {
      setError("This category already exists.");
      return;
    }

    setLoading(true);

    try {
      const response = await api.post("/categories", {
        name: trimmedName,
        description: trimmedDescription
      });

      if (response.data?.success === false) {
        throw new Error(
          response.data.message ||
            "Unable to add category."
        );
      }

      setName("");
      setDescription("");
      setSuccess("Category added successfully!");

      await loadCategories();
    } catch (err) {
      console.error(
        "ADD CATEGORY ERROR:",
        err.response?.data || err
      );

      setError(
        err.response?.data?.message ||
          err.response?.data?.error?.message ||
          err.message ||
          "Unable to add category."
      );
    } finally {
      setLoading(false);
    }
  };

  const deleteCategory = async id => {
    if (!id) {
      setError("Invalid category ID.");
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to delete this category?"
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setDeletingId(String(id));

    try {
      await api.delete(`/categories/${id}`);

      setSuccess("Category deleted successfully!");

      await loadCategories();
    } catch (err) {
      console.error(
        "DELETE CATEGORY ERROR:",
        err.response?.data || err
      );

      setError(
        err.response?.data?.message ||
          err.response?.data?.error?.message ||
          "Unable to delete category. It may be connected to existing products."
      );
    } finally {
      setDeletingId("");
    }
  };

  const filteredCategories = categories.filter(category =>
    [category.name, category.description].some(value =>
      String(value || "")
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    )
  );

  const withDescription = categories.filter(
    category => String(category.description || "").trim()
  ).length;

  return (
    <div className="sp-category-page">
      <div className="sp-page-heading sp-category-heading">
        <div>
          <span className="sp-category-eyebrow">
            PLANTIFY MANAGEMENT
          </span>

          <h1>Manage Categories</h1>

          <p>
            Organize your plants and gardening products.
          </p>
        </div>

        <Link to="/admin" className="sp-category-back">
          <ArrowLeft size={17} />
          <span>Dashboard</span>
        </Link>
      </div>

      <div className="sp-category-stats">
        <div className="sp-stat green">
          <span>Total Categories</span>
          <strong>{categories.length}</strong>
          <Layers size={26} />
        </div>

        <div className="sp-stat blue">
          <span>With Description</span>
          <strong>{withDescription}</strong>
          <FolderOpen size={26} />
        </div>

        <div className="sp-stat orange">
          <span>Without Description</span>
          <strong>
            {categories.length - withDescription}
          </strong>
          <Leaf size={26} />
        </div>
      </div>

      {error && (
        <div
          className="sp-category-alert error-message"
          role="alert"
        >
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          className="sp-category-alert sp-order-success"
          role="status"
        >
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      <section className="sp-category-form-panel">
        <div className="sp-category-section-heading">
          <div className="sp-category-heading-icon">
            <FolderPlus size={22} />
          </div>

          <div>
            <h2>Add New Category</h2>
            <p>Create a category for your products.</p>
          </div>
        </div>

        <form
          className="sp-category-form"
          onSubmit={addCategory}
        >
          <div className="sp-category-field">
            <label htmlFor="category-name">
              Category Name <span>*</span>
            </label>

            <input
              id="category-name"
              type="text"
              placeholder="e.g. Indoor Plants"
              value={name}
              onChange={e => setName(e.target.value)}
              required
              maxLength={100}
              disabled={loading}
            />
          </div>

          <div className="sp-category-field">
            <label htmlFor="category-description">
              Description
            </label>

            <textarea
              id="category-description"
              placeholder="Describe this category..."
              value={description}
              onChange={e => setDescription(e.target.value)}
              rows={3}
              disabled={loading}
            />
          </div>

          <button
            type="submit"
            className="sp-category-submit"
            disabled={loading}
          >
            <FolderPlus size={18} />

            {loading
              ? "Saving Category..."
              : "Add Category"}
          </button>
        </form>
      </section>

      <section className="sp-category-existing">
        <div className="sp-category-section-heading sp-category-existing-heading">
          <div className="sp-category-heading-icon">
            <Layers size={22} />
          </div>

          <div>
            <h2>Existing Categories</h2>
            <p>Manage your product categories.</p>
          </div>

          <span className="sp-category-total">
            {categories.length} categories
          </span>
        </div>

        <div className="sp-category-toolbar">
          <div className="sp-category-search">
            <Search size={19} />

            <input
              type="search"
              aria-label="Search categories"
              placeholder="Search categories..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loadingCategories ? (
          <div className="sp-category-empty">
            <p>Loading categories...</p>
          </div>
        ) : filteredCategories.length === 0 ? (
          <div className="sp-category-empty">
            <div className="sp-category-empty-icon">
              <FolderOpen size={32} />
            </div>

            <h3>No categories found</h3>

            <p>
              {search
                ? "Try searching with another keyword."
                : "Add your first category to get started."}
            </p>
          </div>
        ) : (
          <div className="sp-category-grid">
            {filteredCategories.map(category => (
              <article
                className="sp-category-item"
                key={category.id}
              >
                <div className="sp-category-item-top">
                  <div className="sp-category-item-icon">
                    <Leaf size={23} />
                  </div>

                  <span className="sp-category-badge">
                    Category
                  </span>
                </div>

                <div className="sp-category-item-info">
                  <h3>{category.name}</h3>

                  <p>
                    {category.description ||
                      "No description provided for this category."}
                  </p>
                </div>

                <div className="sp-category-item-footer">
                  <span className="sp-category-item-label">
                    <Leaf size={14} />
                    Plantify Collection
                  </span>

                  <button
                    type="button"
                    className="sp-category-delete"
                    disabled={
                      deletingId === String(category.id)
                    }
                    onClick={() =>
                      deleteCategory(category.id)
                    }
                  >
                    <Trash2 size={15} />

                    {deletingId === String(category.id)
                      ? "Deleting..."
                      : "Delete"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
