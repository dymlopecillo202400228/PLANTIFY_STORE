
import express from "express";
import { supabase } from "../config/Supabase.js";

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("categories")
      .select("id, name, description")
      .order("name", { ascending: true });

    if (error) throw error;

    return res.status(200).json({
      success: true,
      categories: data || []
    });
  } catch (error) {
    console.error("LOAD CATEGORIES ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load categories."
    });
  }
});

router.post("/", async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const description = String(
      req.body.description || ""
    ).trim();

    if (!name) {
      return res.status(400).json({
        success: false,
        message: "Category name is required."
      });
    }

    if (name.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Category name cannot exceed 100 characters."
      });
    }

    const { data: existing, error: checkError } =
      await supabase
        .from("categories")
        .select("id, name")
        .ilike("name", name)
        .limit(1);

    if (checkError) throw checkError;

    if (existing && existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: "This category already exists."
      });
    }

    const { data, error } = await supabase
      .from("categories")
      .insert({
        name,
        description: description || null
      })
      .select("id, name, description")
      .single();

    if (error) throw error;

    return res.status(201).json({
      success: true,
      message: "Category added successfully.",
      category: data
    });
  } catch (error) {
    console.error("CREATE CATEGORY ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create category."
    });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Category ID is required."
      });
    }

    const { data, error } = await supabase
      .from("categories")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return res.status(404).json({
        success: false,
        message: "Category not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Category deleted successfully."
    });
  } catch (error) {
    console.error("DELETE CATEGORY ERROR:", error);

    return res.status(500).json({
      success: false,
      message:
        "Unable to delete category. It may be connected to existing products."
    });
  }
});

export default router;
