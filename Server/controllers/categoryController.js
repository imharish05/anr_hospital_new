'use strict';
const { Category, SubCategory, Product, sequelize } = require('../models');
const fs = require('fs');
const path = require('path');

const handleDBError = (err, res, type = 'item') => {
  if (err.name === 'SequelizeUniqueConstraintError') {
    return res.status(400).json({ success: false, message: `A ${type} with this name or slug already exists.` });
  }
  if (err.name === 'SequelizeForeignKeyConstraintError') {
    return res.status(400).json({ success: false, message: 'Foreign key constraint fails. Please verify that all parent links are valid.' });
  }
  if (err.name === 'SequelizeValidationError') {
    const msg = err.errors.map(e => e.message).join(', ');
    return res.status(400).json({ success: false, message: msg });
  }
  return res.status(500).json({ success: false, message: err.message });
};

const { deleteLocalFile, deleteFile } = require('../utils/fileHelper');
const { getUploadedUrl } = require('../utils/fileHelper');
const { deleteProductsCascade } = require('../services/productCascadeService');
const { toAbsoluteUrl } = require('../utils/imageUrl');

const formatCategoryNode = (cat, req) => {
  if (!cat) return cat;
  const json = typeof cat.toJSON === 'function' ? cat.toJSON() : { ...cat };
  if (json.image) json.image = toAbsoluteUrl(json.image, req);
  if (Array.isArray(json.subcategories)) {
    json.subcategories = json.subcategories.map(sc => formatCategoryNode(sc, req));
  }
  if (Array.isArray(json.children)) {
    json.children = json.children.map(ch => formatCategoryNode(ch, req));
  }
  return json;
};

const getTree = async (req, res) => {
  try {
    const { all } = req.query;
    const where = {};
    if (!all) where.isActive = true;

    const categories = await Category.findAll({
      where,
      attributes: [
        'id', 'name', 'slug', 'description', 'image', 'sortOrder', 'isActive', 'showHeader',
        'showOnHome', 'homeGroup', 'homeEyebrow', 'homeTitle', 'homeSubtitle', 'homeCtaText'
      ],
      include: [
        {
          model: SubCategory,
          as: 'subcategories',
          attributes: ['id', 'categoryId', 'name', 'slug', 'image', 'sortOrder', 'isActive'],
          required: false,
          where
        }
      ],
      order: [
        ['sortOrder', 'ASC'],
        ['id', 'ASC'],
        [{ model: SubCategory, as: 'subcategories' }, 'sortOrder', 'ASC'],
        [{ model: SubCategory, as: 'subcategories' }, 'id', 'ASC'],
      ]
    });

    const tree = categories.map(c => {
      const cJson = c.toJSON ? c.toJSON() : { ...c };
      const subcategories = (cJson.subcategories || []).map(sub => {
        const sJson = sub.toJSON ? sub.toJSON() : { ...sub };
        return {
          id: sJson.id,
          categoryId: sJson.categoryId,
          name: sJson.name,
          slug: sJson.slug,
          image: toAbsoluteUrl(sJson.image, req),
          sortOrder: sJson.sortOrder,
          isActive: sJson.isActive
        };
      });

      return {
        id: cJson.id,
        name: cJson.name,
        slug: cJson.slug,
        description: cJson.description,
        image: toAbsoluteUrl(cJson.image, req),
        sortOrder: cJson.sortOrder,
        isActive: cJson.isActive,
        showHeader: cJson.showHeader,
        showOnHome: Boolean(cJson.showOnHome),
        homeGroup: cJson.homeGroup || null,
        homeEyebrow: cJson.homeEyebrow || null,
        homeTitle: cJson.homeTitle || null,
        homeSubtitle: cJson.homeSubtitle || null,
        homeCtaText: cJson.homeCtaText || null,
        subcategories
      };
    });

    res.json({ success: true, categories: tree });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getAll = async (req, res) => {
  try {
    const { all, page, limit, search } = req.query;
    const { Op } = require('sequelize');
    const where = {};
    if (!all) where.isActive = true;
    if (search) where.name = { [Op.like]: `%${search}%` };

    if (page !== undefined || limit !== undefined) {
      const p = Math.max(1, parseInt(page || 1, 10));
      const l = Math.max(1, parseInt(limit || 10, 10));

      const { count, rows } = await Category.findAndCountAll({
        where,
        attributes: [
          'id', 'name', 'slug', 'description', 'image', 'sortOrder', 'isActive', 'showHeader',
          'showOnHome', 'homeGroup', 'homeEyebrow', 'homeTitle', 'homeSubtitle', 'homeCtaText'
        ],
        order: [['sortOrder', 'ASC'], ['id', 'ASC']],
        limit: l,
        offset: (p - 1) * l
      });

      return res.json({
        success: true,
        categories: rows,
        total: count,
        page: p,
        limit: l,
        totalPages: Math.ceil(count / l)
      });
    }

    const categories = await Category.findAll({
      where,
      attributes: [
        'id', 'name', 'slug', 'description', 'image', 'sortOrder', 'isActive', 'showHeader',
        'showOnHome', 'homeGroup', 'homeEyebrow', 'homeTitle', 'homeSubtitle', 'homeCtaText'
      ],
      order: [['sortOrder', 'ASC'], ['id', 'ASC']]
    });
    res.json({ success: true, categories });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const create = async (req, res) => {
  try {
    const data = { ...req.body };
    if (req.file) {
      if (req.file.size > 5 * 1024 * 1024) {
        const normalizedPath = req.file.path.replace(/\\/g, '/');
        const uploadsIndex = normalizedPath.indexOf('uploads');
        deleteLocalFile('/' + normalizedPath.substring(uploadsIndex));
        return res.status(400).json({ success: false, message: 'Category image file size exceeds 5MB limit. Please upload an image under 5MB.' });
      }
      data.image = await getUploadedUrl(req.file, 'categories');
    }
    if (data.isActive !== undefined) {
      data.isActive = data.isActive === 'true' || data.isActive === true;
    }
    if (data.showHeader !== undefined) {
      data.showHeader = data.showHeader === 'true' || data.showHeader === true;
    }
    if (data.showOnHome !== undefined) {
      data.showOnHome = data.showOnHome === 'true' || data.showOnHome === true;
    }
    for (const field of ['homeGroup', 'homeEyebrow', 'homeTitle', 'homeSubtitle', 'homeCtaText']) {
      if (data[field] !== undefined) {
        const trimmed = String(data[field] ?? '').trim();
        data[field] = trimmed || null;
      }
    }
    const category = await Category.create(data);
    res.status(201).json({ success: true, category });
  } catch (err) {
    return handleDBError(err, res, 'category');
  }
};

const update = async (req, res) => {
  try {
    const category = await Category.findByPk(req.params.id);
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
    
    const data = { ...req.body };
    if (req.file) {
      if (req.file.size > 5 * 1024 * 1024) {
        const normalizedPath = req.file.path.replace(/\\/g, '/');
        const uploadsIndex = normalizedPath.indexOf('uploads');
        deleteLocalFile('/' + normalizedPath.substring(uploadsIndex));
        return res.status(400).json({ success: false, message: 'Category image file size exceeds 5MB limit. Please upload an image under 5MB.' });
      }
      await deleteFile(category.image);
      data.image = await getUploadedUrl(req.file, 'categories');
    }
    if (data.isActive !== undefined) {
      data.isActive = data.isActive === 'true' || data.isActive === true;
    }
    if (data.showHeader !== undefined) {
      data.showHeader = data.showHeader === 'true' || data.showHeader === true;
    }
    if (data.showOnHome !== undefined) {
      data.showOnHome = data.showOnHome === 'true' || data.showOnHome === true;
    }
    for (const field of ['homeGroup', 'homeEyebrow', 'homeTitle', 'homeSubtitle', 'homeCtaText']) {
      if (data[field] !== undefined) {
        const trimmed = String(data[field] ?? '').trim();
        data[field] = trimmed || null;
      }
    }
    
    await category.update(data);
    res.json({ success: true, category });
  } catch (err) {
    return handleDBError(err, res, 'category');
  }
};

const remove = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { id } = req.params;
    const category = await Category.findByPk(id, { transaction });
    if (!category) {
      await transaction.rollback();
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    // 1. Find all sub-categories belonging to this category
    const subCategories = await SubCategory.findAll({
      where: { categoryId: category.id },
      transaction
    });
    const subCategoryIds = subCategories.map(sc => sc.id);

    // 2. Find all products linked directly to this category OR to any of its sub-categories
    const { Op } = require('sequelize');
    const productWhere = {
      [Op.or]: [
        { categoryId: category.id },
        ...(subCategoryIds.length > 0 ? [{ subCategoryId: { [Op.in]: subCategoryIds } }] : [])
      ]
    };
    const products = await Product.findAll({
      where: productWhere,
      attributes: ['id'],
      transaction
    });
    const productIds = products.map(p => p.id);

    // 3. Cascade delete products and their variants (preserves product & variant images on disk)
    if (productIds.length > 0) {
      await deleteProductsCascade(productIds, transaction);
    }

    // 4. Delete sub-category images from disk and destroy sub-categories
    if (subCategoryIds.length > 0) {
      for (const sc of subCategories) {
        if (sc.image) {
          deleteLocalFile(sc.image);
        }
      }
      await SubCategory.destroy({ where: { categoryId: category.id }, transaction });
    }

    // 5. Delete category image from disk
    if (category.image) {
      await deleteFile(category.image);
    }

    // 6. Delete SearchKeyword entries referring to this category
    const { SearchKeyword } = require('../models');
    if (SearchKeyword) {
      await SearchKeyword.destroy({ where: { category_id: category.id }, transaction });
    }

    // 7. Destroy the category
    await category.destroy({ transaction });

    await transaction.commit();

    res.json({
      success: true,
      message: `Category, its sub-categories, and all linked products and variants have been deleted successfully.`
    });

  } catch (err) {
    await transaction.rollback();
    return handleDBError(err, res, 'category');
  }
};


/**
 * Applies a drag-reorder to a full, ordered list of rows.
 * `items` is what the admin sends for the rows it can see: [{ id, sortOrder }].
 * The rows keep the slots they already occupy in the complete list and are only
 * rearranged among themselves; every row is then renumbered 0..n-1. That keeps the
 * result correct when the admin is on page 2, has a search active, or when old
 * rows share the same sortOrder.
 */
const applyReorder = (orderedIds, items) => {
  const wanted = [];
  items
    .map((it, idx) => ({ id: parseInt(it && it.id, 10), pos: Number.isFinite(Number(it && it.sortOrder)) ? Number(it.sortOrder) : idx, idx }))
    .filter(it => Number.isInteger(it.id) && orderedIds.includes(it.id))
    .sort((a, b) => a.pos - b.pos || a.idx - b.idx)
    .forEach(it => { if (!wanted.includes(it.id)) wanted.push(it.id); });

  const slots = orderedIds.map((id, i) => (wanted.includes(id) ? i : -1)).filter(i => i >= 0);
  const finalIds = [...orderedIds];
  slots.forEach((slot, i) => { finalIds[slot] = wanted[i]; });
  return finalIds;
};

const reorder = async (req, res) => {
  try {
    const { items } = req.body; // [{ id, sortOrder }] for the rows on screen
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'items array required' });
    }

    const all = await Category.findAll({
      attributes: ['id', 'sortOrder'],
      order: [['sortOrder', 'ASC'], ['id', 'ASC']],
    });
    const finalIds = applyReorder(all.map(c => c.id), items);
    const current = new Map(all.map(c => [c.id, c.sortOrder]));

    await sequelize.transaction(async (transaction) => {
      for (let index = 0; index < finalIds.length; index++) {
        if (current.get(finalIds[index]) !== index) {
          await Category.update({ sortOrder: index }, { where: { id: finalIds[index] }, transaction });
        }
      }
    });
    res.json({ success: true });
  } catch (err) {
    return handleDBError(err, res, 'category');
  }
};

const seed = async (req, res) => {
  try {
    const slugify = (text, prefix = '') => {
      let str = (prefix ? `${prefix}-` : '') + text;
      return str
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, '')
        .replace(/[\s_-]+/g, '-')
        .replace(/^-+|-+$/g, '');
    };

    const getSmallPlaceholderImage = (title) => {
      const encodedTitle = encodeURIComponent(title);
      return `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 300 200"><rect width="100%" height="100%" fill="%23f4f4f5"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="600" fill="%23a1a1aa">${encodedTitle}</text></svg>`;
    };

    const data = [
      {
        root: "Electronics & Gadgets",
        parents: [
          { name: "Audio", children: ["Headphones", "Earbuds", "Bluetooth Speakers", "Soundbars"] },
          { name: "Computers & Laptops", children: ["Laptops", "Desktops", "Monitors", "Components (RAM, SSDs)"] },
          { name: "Smartphones & Tablets", children: ["Phones", "Tablets", "Cases", "Chargers", "Power Banks"] },
          { name: "Smart Home & IoT", children: ["Smart Speakers", "Security Cameras", "Smart Lighting"] },
          { name: "Wearable Tech", children: ["Smartwatches", "Fitness Trackers"] }
        ]
      },
      {
        root: "Apparel & Fashion",
        parents: [
          { name: "Men's Clothing", children: ["Shirts", "T-Shirts", "Pants", "Jackets", "Activewear"] },
          { name: "Women's Clothing", children: ["Dresses", "Tops", "Skirts", "Jeans", "Outerwear", "Activewear"] },
          { name: "Kids & Baby", children: ["Infant Rompers", "Toddler Clothes", "School Uniforms"] },
          { name: "Footwear", children: ["Sneakers", "Boots", "Sandals", "Formal Shoes"] },
          { name: "Accessories", children: ["Bags & Backpacks", "Wallets", "Belts", "Sunglasses", "Jewelry", "Watches"] }
        ]
      },
      {
        root: "Home & Living",
        parents: [
          { name: "Furniture", children: ["Living Room (Sofas, Tables)", "Bedroom (Beds, Wardrobes)", "Office Chairs"] },
          { name: "Kitchen & Dining", children: ["Cookware", "Dinnerware", "Small Appliances (Blenders, Coffee Makers)"] },
          { name: "Bedding & Bath", children: ["Sheets", "Pillows", "Towels", "Shower Curtains"] },
          { name: "Home Decor", children: ["Rugs", "Lighting", "Wall Art", "Candles", "Vases"] },
          { name: "Garden & Outdoor", children: ["Patio Furniture", "Grills", "Gardening Tools", "Outdoor Lighting"] }
        ]
      },
      {
        root: "Beauty & Personal Care",
        parents: [
          { name: "Skincare", children: ["Cleansers", "Moisturizers", "Serums", "Sunscreen"] },
          { name: "Makeup", children: ["Face", "Eyes", "Lips", "Brushes & Tools"] },
          { name: "Haircare", children: ["Shampoo", "Conditioner", "Styling Products", "Hair Dryers"] },
          { name: "Fragrances", children: ["Perfumes", "Colognes", "Body Sprays"] },
          { name: "Personal Care", children: ["Oral Care", "Deodorants", "Shaving & Grooming"] }
        ]
      },
      {
        root: "Sports & Outdoors",
        parents: [
          { name: "Fitness & Exercise", children: ["Dumbbells", "Yoga Mats", "Resistance Bands", "Treadmills"] },
          { name: "Camping & Hiking", children: ["Tents", "Sleeping Bags", "Backpacks", "Navigation"] },
          { name: "Cycling", children: ["Bicycles", "Helmets", "Bike Accessories"] },
          { name: "Water Sports", children: ["Kayaks", "Swim Gear", "Paddleboards"] }
        ]
      },
      {
        root: "Toys, Hobbies & Media",
        parents: [
          { name: "Toys & Games", children: ["Board Games", "Puzzles", "Action Figures", "Dolls", "Building Blocks"] },
          { name: "Video Games", children: ["Consoles", "Controller Accessories", "Game Discs/Codes"] },
          { name: "Books", children: ["Fiction", "Non-Fiction", "Children's Books", "E-books"] }
        ]
      }
    ];

    let rootCount = 0;
    let parentCount = 0;
    let childCount = 0;

    for (let rIdx = 0; rIdx < data.length; rIdx++) {
      const item = data[rIdx];
      const rootSlug = slugify(item.root);

      let [rootCat] = await Category.findOrCreate({
        where: { slug: rootSlug },
        defaults: {
          name: item.root,
          slug: rootSlug,
          description: `Curated collection of ${item.root}`,
          image: getSmallPlaceholderImage(item.root),
          sortOrder: rIdx + 1,
          isActive: true,
          showHeader: true
        }
      });
      rootCount++;

      for (let pIdx = 0; pIdx < item.parents.length; pIdx++) {
        const parent = item.parents[pIdx];
        const parentSlug = slugify(parent.name, rootSlug);

        let [parentCat] = await SubCategory.findOrCreate({
          where: { slug: parentSlug },
          defaults: {
            categoryId: rootCat.id,
            name: parent.name,
            slug: parentSlug,
            description: `${parent.name} under ${item.root}`,
            image: getSmallPlaceholderImage(parent.name),
            sortOrder: pIdx + 1,
            isActive: true
          }
        });
        parentCount++;
      }
    }

    return res.json({
      success: true,
      message: 'Categories auto-seeded successfully!',
      summary: {
        rootCategories: rootCount,
        subCategories: parentCount
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getTree, getAll, create, update, remove, reorder, seed };

