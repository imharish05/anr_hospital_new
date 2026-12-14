'use strict';
const { Op } = require('sequelize');
const { Product, ProductVariant } = require('../models');
const { toRelativeUrl, toAbsoluteUrl } = require('../utils/imageUrl');
const { deleteLocalFile } = require('../utils/fileHelper');
const { deleteProductsCascade } = require('../services/productCascadeService');

// Product.attributes carries two kinds of data: the option summary that is rebuilt
// from the variants ("Size": "S, M, L") and descriptive keys the variants know
// nothing about (shop filters, badge, colour list, features). The descriptive keys
// below, and any key holding an object or array, are never touched by the sync.
const RESERVED_ATTRIBUTE_KEYS = ['filters', 'badge', 'colors', 'features', 'sizes', 'fabric', 'occasion', 'productSections', 'specifications', 'completeLook'];

const isReservedAttribute = (key, value) =>
  RESERVED_ATTRIBUTE_KEYS.includes(String(key).trim()) || (value !== null && typeof value === 'object');

const parseAttributes = (raw) => {
  let attrs = raw;
  if (typeof attrs === 'string') {
    try { attrs = JSON.parse(attrs); } catch (e) { attrs = {}; }
  }
  return attrs && typeof attrs === 'object' && !Array.isArray(attrs) ? attrs : {};
};

// Descriptive keys of a product's attributes (kept across every save and sync)
const pickReservedAttributes = (raw) => {
  const out = {};
  Object.entries(parseAttributes(raw)).forEach(([k, v]) => {
    if (isReservedAttribute(k, v)) out[k] = v;
  });
  return out;
};

// Option keys only (what a variant may carry)
const pickOptionAttributes = (raw) => {
  const out = {};
  Object.entries(parseAttributes(raw)).forEach(([k, v]) => {
    if (!isReservedAttribute(k, v)) out[k] = v;
  });
  return out;
};

// '' / null / 'null' / undefined -> null, anything else -> number (NaN when not numeric)
const toNullableNumber = (val) => {
  if (val === undefined || val === null) return null;
  const str = String(val).trim();
  if (str === '' || str.toLowerCase() === 'null' || str.toLowerCase() === 'undefined') return null;
  return Number(str);
};

/**
 * Shared price / MRP / stock rules for products and variants.
 * Returns an error message, or null when the values are acceptable.
 * `price`, `mrp` and `stock` are raw request values; undefined means "not sent".
 */
const validatePricing = ({ price, mrp, stock, priceRequired = false, currentPrice = null, label = '' }) => {
  const prefix = label ? `${label}: ` : '';
  let effectivePrice = currentPrice !== null && currentPrice !== undefined ? Number(currentPrice) : null;

  if (price !== undefined) {
    const p = toNullableNumber(price);
    if (p === null || !Number.isFinite(p) || p <= 0) return `${prefix}Selling price must be a number greater than 0`;
    effectivePrice = p;
  } else if (priceRequired) {
    return `${prefix}Selling price is required`;
  }

  if (mrp !== undefined) {
    const m = toNullableNumber(mrp);
    if (m !== null) {
      if (!Number.isFinite(m) || m <= 0) return `${prefix}MRP must be a number greater than 0, or left empty`;
      if (Number.isFinite(effectivePrice) && m < effectivePrice) return `${prefix}MRP cannot be lower than the selling price`;
    }
  }

  if (stock !== undefined && stock !== null && String(stock).trim() !== '') {
    const s = Number(stock);
    if (!Number.isInteger(s) || s < 0) return `${prefix}Stock must be a whole number of 0 or more`;
  }
  return null;
};

// Helper to generate a unique sequential SKU if not provided
const generateSku = async (productId) => {
  const count = await ProductVariant.count({ where: { productId } });
  let nextNum = count + 1;
  let candidate = `SKU-P${productId}-V${nextNum}`;
  while (await ProductVariant.findOne({ where: { sku: candidate } })) {
    nextNum++;
    candidate = `SKU-P${productId}-V${nextNum}`;
  }
  return candidate;
};

// Helper to normalize file paths
const buildImagePath = (file) => {
  if (!file) return null;
  return '/' + file.path.replace(/\\/g, '/').replace(/^.*uploads\//, 'uploads/');
};

/**
 * Normalize and safely update a variant's independent customEmbroidery JSON.
 * Preserves saved top/bottom image URLs when a position is deselected unless
 * explicitly removed (`removeImage: true` or empty string while active) or replaced.
 */
const normalizeVariantCustomEmbroidery = (rawConfig, existingConfig = null, { topFilePath = null, bottomFilePath = null } = {}) => {
  if (rawConfig === undefined && !topFilePath && !bottomFilePath) {
    return undefined;
  }

  let parsed = rawConfig;
  if (typeof parsed === 'string') {
    const trimmed = parsed.trim();
    if (!trimmed) {
      parsed = null;
    } else {
      try {
        parsed = JSON.parse(trimmed);
      } catch (e) {
        parsed = null;
      }
    }
  }

  if (parsed === null && !topFilePath && !bottomFilePath) {
    return null;
  }

  const base = (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
  const prev = (existingConfig && typeof existingConfig === 'object') ? existingConfig : {};

  const resolvePosition = (posKey, uploadedPath) => {
    const pos = (base[posKey] && typeof base[posKey] === 'object') ? base[posKey] : {};
    const prevPos = (prev[posKey] && typeof prev[posKey] === 'object') ? prev[posKey] : {};
    const prevImg = prevPos.image ? toRelativeUrl(prevPos.image) : null;
    const posEnabled = Boolean(pos.enabled);

    let nextImg = prevImg;
    if (uploadedPath) {
      nextImg = toRelativeUrl(uploadedPath);
    } else if (pos.removeImage === true) {
      nextImg = null;
    } else if (pos.image !== undefined) {
      const candidate = typeof pos.image === 'string' ? pos.image.trim() : '';
      if (candidate) {
        nextImg = toRelativeUrl(candidate);
      } else if (pos.image === null || pos.image === '') {
        // Explicit empty string / null clears the image
        nextImg = null;
      }
    }

    // Safely delete old replaced/removed file from disk
    if (prevImg && prevImg !== nextImg) {
      deleteLocalFile(prevImg);
    }

    return {
      enabled: posEnabled,
      image: nextImg || null,
    };
  };

  return {
    enabled: Boolean(base.enabled),
    top: resolvePosition('top', topFilePath),
    bottom: resolvePosition('bottom', bottomFilePath),
  };
};

const formatVariantCustomEmbroidery = (emb, req) => {
  if (!emb || typeof emb !== 'object') return null;
  return {
    enabled: Boolean(emb.enabled),
    top: {
      enabled: Boolean(emb.top?.enabled),
      image: emb.top?.image ? toAbsoluteUrl(emb.top.image, req) : null,
    },
    bottom: {
      enabled: Boolean(emb.bottom?.enabled),
      image: emb.bottom?.image ? toAbsoluteUrl(emb.bottom.image, req) : null,
    },
  };
};

// Helper to sync variant details back to the main Product (price, stock, and attributes)
const syncProductVariants = async (productId) => {
  if (!productId) return;
  try {
    const product = await Product.findByPk(productId);
    if (!product) return;

    const variants = await ProductVariant.findAll({ where: { productId } });

    if (variants.length > 0) {
      // The product shows its cheapest variant. The compare price comes from that same
      // variant, so the discount on the card is one a shopper can actually buy.
      const priced = variants
        .map(v => ({ price: parseFloat(v.price), mrp: parseFloat(v.mrp) }))
        .filter(v => Number.isFinite(v.price) && v.price > 0);
      let price = parseFloat(product.price) || 0;
      let comparePrice = product.comparePrice ? parseFloat(product.comparePrice) : null;
      if (priced.length > 0) {
        price = Math.min(...priced.map(v => v.price));
        const cheapestMrps = priced
          .filter(v => v.price === price && Number.isFinite(v.mrp) && v.mrp > price)
          .map(v => v.mrp);
        comparePrice = cheapestMrps.length > 0 ? Math.max(...cheapestMrps) : null;
      }

      const stock = variants.reduce((sum, v) => sum + (parseInt(v.stock, 10) || 0), 0);
      // GST is set on the product and copied down to its variants, never the other way round
      const gstRate = product.gstRate || variants[0].gstRate || '0%';

      // Collect and aggregate attributes from all active variants
      const aggregatedAttrs = {};
      variants.forEach(v => {
        const vAttrs = pickOptionAttributes(v.attributes);
        Object.entries(vAttrs).forEach(([k, val]) => {
          if (!k || val === undefined || val === null) return;
          const cleanK = k.trim();
          const cleanVal = String(val).trim();
          if (!cleanK || !cleanVal) return;

          if (!aggregatedAttrs[cleanK]) {
            aggregatedAttrs[cleanK] = [cleanVal];
          } else if (!aggregatedAttrs[cleanK].includes(cleanVal)) {
            aggregatedAttrs[cleanK].push(cleanVal);
          }
        });
      });

      // Keep the descriptive keys (shop filters, badge, colours, features) as they are
      const finalAttributes = pickReservedAttributes(product.attributes);
      Object.entries(aggregatedAttrs).forEach(([k, vals]) => {
        finalAttributes[k] = vals.join(', ');
      });

      await product.update({ price, comparePrice, stock, gstRate, attributes: finalAttributes });
    }
  } catch (err) {
    console.error('[syncProductVariants] Error:', err.message);
  }
};

// GET /api/variants
const getAll = async (req, res) => {
  try {
    const variants = await ProductVariant.findAll({
      include: [
        { model: Product, as: 'product', attributes: ['id', 'name', 'slug'] }
      ],
      order: [['createdAt', 'DESC']],
    });

    res.json({ success: true, variants });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/variants/product/:productId
const getByProduct = async (req, res) => {
  try {
    const variants = await ProductVariant.findAll({
      where: { productId: req.params.productId },
      order: [['createdAt', 'ASC']],
    });
    res.json({ success: true, variants });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/variants/add
const add = async (req, res) => {
  try {
    const { productId, sku, price, mrp, stock, attributes } = req.body;

    if (!productId) return res.status(400).json({ success: false, message: 'productId is required' });
    const pricingError = validatePricing({ price, mrp, stock, priceRequired: true });
    if (pricingError) return res.status(400).json({ success: false, message: pricingError });

    const finalSku = (sku && sku.trim() !== '') ? sku.trim() : await generateSku(productId);

    // Check SKU conflicts
    const conflict = await ProductVariant.findOne({ where: { sku: finalSku } });
    if (conflict) {
      return res.status(400).json({ success: false, message: `SKU "${finalSku}" is already in use` });
    }

    // Process file uploads (up to 10 images per variant)
    let existingImagesParsed = [];
    if (req.body.existingImages) {
      try { existingImagesParsed = JSON.parse(req.body.existingImages); }
      catch (e) { existingImagesParsed = Array.isArray(req.body.existingImages) ? req.body.existingImages : []; }
    }

    // The main image arrives under its own field ("mainImage"); everything else is gallery.
    const uploadedFiles = Array.isArray(req.files) ? req.files : (req.file ? [req.file] : []);
    const mainFile = uploadedFiles.find(f => f.fieldname === 'mainImage');
    const embTopFile = uploadedFiles.find(f => f.fieldname === 'embroideryTopImage');
    const embBotFile = uploadedFiles.find(f => f.fieldname === 'embroideryBottomImage');
    const galleryPaths = uploadedFiles
      .filter(f => f !== mainFile && f !== embTopFile && f !== embBotFile)
      .map(buildImagePath)
      .filter(Boolean);

    const keptImages = (Array.isArray(existingImagesParsed) ? existingImagesParsed : []).map(toRelativeUrl).filter(Boolean);
    const allImages = [...keptImages, ...galleryPaths];
    const mainVarImg = (mainFile && buildImagePath(mainFile))
      || toRelativeUrl(req.body.mainImageUrl || '')
      || allImages[0]
      || null;

    const parsedAttributes = pickOptionAttributes(attributes);

    // Check if variant with identical attributes already exists for this product
    const existingVariants = await ProductVariant.findAll({ where: { productId: parseInt(productId, 10) } });
    const isDuplicate = existingVariants.some(v => {
      const vAttrs = v.attributes || {};
      const keysA = Object.keys(vAttrs).sort();
      const keysB = Object.keys(parsedAttributes).sort();
      if (keysA.length !== keysB.length) return false;
      return keysA.every(k => String(vAttrs[k]).trim().toLowerCase() === String(parsedAttributes[k]).trim().toLowerCase());
    });

    if (isDuplicate) {
      return res.status(400).json({ success: false, message: 'A variant with this combination of option attributes already exists for this product.' });
    }

    const { lowStockThreshold } = req.body;
    if (lowStockThreshold !== undefined && lowStockThreshold !== '' && lowStockThreshold !== null) {
      const th = Number(lowStockThreshold);
      if (!Number.isInteger(th) || th < 0) {
        return res.status(400).json({ success: false, message: 'Low stock threshold must be a whole number of 0 or more' });
      }
    }

    // Auto-inherit GST from parent product
    const parentProduct = await Product.findByPk(parseInt(productId, 10));
    const inheritedGstRate = parentProduct?.gstRate || '0%';

    const customEmbroidery = normalizeVariantCustomEmbroidery(
      req.body.customEmbroidery,
      null,
      {
        topFilePath: embTopFile ? buildImagePath(embTopFile) : null,
        bottomFilePath: embBotFile ? buildImagePath(embBotFile) : null,
      }
    );

    const variant = await ProductVariant.create({
      productId: parseInt(productId, 10),
      sku: finalSku,
      price: toNullableNumber(price),
      mrp: toNullableNumber(mrp),
      stock: stock === '' || stock === undefined ? 0 : parseInt(stock, 10),
      lowStockThreshold: lowStockThreshold ? parseInt(lowStockThreshold, 10) : 10,
      gstRate: inheritedGstRate,
      attributes: parsedAttributes,
      colorHex: req.body.colorHex || null,
      image: mainVarImg,
      images: allImages.filter(img => img !== mainVarImg).slice(0, 5),
      ...(customEmbroidery !== undefined && { customEmbroidery }),
    });

    // Sync product price and stock
    await syncProductVariants(variant.productId);

    res.status(201).json({ success: true, variant });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// PUT /api/variants/update/:id
const update = async (req, res) => {
  try {
    const variant = await ProductVariant.findByPk(req.params.id);
    if (!variant) return res.status(404).json({ success: false, message: 'Variant not found' });

    const { sku, price, mrp, stock, attributes, lowStockThreshold } = req.body;

    const parentProduct = await Product.findByPk(variant.productId);
    const inheritedGstRate = parentProduct?.gstRate || variant.gstRate || '0%';

    const pricingError = validatePricing({ price, mrp, stock, currentPrice: variant.price });
    if (pricingError) return res.status(400).json({ success: false, message: pricingError });
    if (lowStockThreshold !== undefined && lowStockThreshold !== '' && lowStockThreshold !== null) {
      const th = Number(lowStockThreshold);
      if (!Number.isInteger(th) || th < 0) {
        return res.status(400).json({ success: false, message: 'Low stock threshold must be a whole number of 0 or more' });
      }
    }
    // Raising the price above an MRP that is not being changed would invert the discount
    if (price !== undefined && mrp === undefined && variant.mrp !== null && Number(variant.mrp) > 0 && Number(price) > Number(variant.mrp)) {
      return res.status(400).json({ success: false, message: 'Selling price cannot be higher than the MRP' });
    }

    if (sku && sku.trim() !== variant.sku) {
      const conflict = await ProductVariant.findOne({ where: { sku: sku.trim(), id: { [Op.ne]: variant.id } } });
      if (conflict) {
        return res.status(400).json({ success: false, message: `SKU "${sku}" is already in use` });
      }
    }

    const updates = {
      ...(req.body.colorHex !== undefined && { colorHex: req.body.colorHex || null }),
      ...(sku !== undefined && { sku: sku.trim() }),
      ...(price !== undefined && { price: toNullableNumber(price) }),
      ...(mrp !== undefined && { mrp: toNullableNumber(mrp) }),
      ...(stock !== undefined && { stock: stock === '' ? 0 : parseInt(stock, 10) }),
      ...(lowStockThreshold !== undefined && { lowStockThreshold: parseInt(lowStockThreshold, 10) }),
      gstRate: inheritedGstRate,
    };

    if (attributes !== undefined) {
      updates.attributes = pickOptionAttributes(attributes);
    }

    // Images. The main image and the gallery are separate:
    //   mainImage      (file)  a newly uploaded main image
    //   mainImageUrl   (text)  the main image being kept
    //   existingImages (JSON)  the gallery images being kept
    //   any other file         a new gallery image
    // Fields that are not sent leave the stored value alone, so a stock-only edit
    // can never wipe or swap the picture.
    const uploadedFiles = Array.isArray(req.files) ? req.files : (req.file ? [req.file] : []);
    const mainFile = uploadedFiles.find(f => f.fieldname === 'mainImage');
    const embTopFile = uploadedFiles.find(f => f.fieldname === 'embroideryTopImage');
    const embBotFile = uploadedFiles.find(f => f.fieldname === 'embroideryBottomImage');
    const galleryPaths = uploadedFiles
      .filter(f => f !== mainFile && f !== embTopFile && f !== embBotFile)
      .map(buildImagePath)
      .filter(Boolean);

    let nextMain = variant.image || null;
    if (mainFile) {
      nextMain = buildImagePath(mainFile);
    } else if (typeof req.body.mainImageUrl === 'string' && req.body.mainImageUrl.trim() !== '') {
      nextMain = toRelativeUrl(req.body.mainImageUrl.trim());
    }

    const galleryWasSent = req.body.existingImages !== undefined;
    if (galleryWasSent || galleryPaths.length > 0) {
      let keptGallery = Array.isArray(variant.images) ? variant.images : [];
      if (galleryWasSent) {
        try { keptGallery = JSON.parse(req.body.existingImages); }
        catch (e) { keptGallery = Array.isArray(req.body.existingImages) ? req.body.existingImages : []; }
        if (!Array.isArray(keptGallery)) keptGallery = [];
      }
      const gallery = [...keptGallery.map(toRelativeUrl), ...galleryPaths].filter(Boolean);
      // A variant that never had a main image takes the first gallery picture
      if (!nextMain && gallery.length > 0) nextMain = gallery[0];
      updates.images = gallery.filter(img => img !== nextMain).slice(0, 5);
    }

    if (nextMain !== (variant.image || null)) {
      updates.image = nextMain;
    }

    const nextCustomEmbroidery = normalizeVariantCustomEmbroidery(
      req.body.customEmbroidery,
      variant.customEmbroidery || null,
      {
        topFilePath: embTopFile ? buildImagePath(embTopFile) : null,
        bottomFilePath: embBotFile ? buildImagePath(embBotFile) : null,
      }
    );
    if (nextCustomEmbroidery !== undefined) {
      updates.customEmbroidery = nextCustomEmbroidery;
    }

    await variant.update(updates);

    // Sync product price and stock
    await syncProductVariants(variant.productId);

    const fresh = await ProductVariant.findByPk(variant.id);
    res.json({ success: true, variant: fresh });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// DELETE /api/variants/:id
const remove = async (req, res) => {
  try {
    const variant = await ProductVariant.findByPk(req.params.id);
    if (!variant) return res.status(404).json({ success: false, message: 'Variant not found' });

    const productId = variant.productId;

    const productVariants = await ProductVariant.findAll({
      where: { productId },
      order: [['id', 'ASC']]
    });

    if (productVariants.length <= 1) {
      // Removing the last variant removes the product too. Both go in one transaction
      // through the cascade service (carts, wishlists, stock logs), so a failure can
      // never leave a product behind with no variants.
      const transaction = await Product.sequelize.transaction();
      try {
        await deleteProductsCascade(productId, transaction);
        await transaction.commit();
      } catch (cascadeErr) {
        await transaction.rollback();
        throw cascadeErr;
      }

      return res.json({
        success: true,
        cascadeDeletedProduct: true,
        productId,
        message: 'Last variant removed — parent product has also been deleted from the catalog.'
      });
    }

    await variant.destroy();

    // Re-sync parent product (price, stock, attributes) from remaining variants
    await syncProductVariants(productId);

    res.json({
      success: true,
      cascadeDeletedProduct: false,
      message: 'Variant deleted successfully. Product default has been updated to the next available variant.'
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = {
  getAll, getByProduct, add, update, remove, syncProductVariants,
  pickReservedAttributes, pickOptionAttributes, toNullableNumber, validatePricing,
  normalizeVariantCustomEmbroidery, formatVariantCustomEmbroidery, buildImagePath,
};
