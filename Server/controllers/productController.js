'use strict';
const { Op } = require('sequelize');
const { Product, Category, SubCategory, ProductVariant, sequelize } = require('../models');
const {
  syncProductVariants, pickReservedAttributes, pickOptionAttributes, toNullableNumber, validatePricing,
  normalizeVariantCustomEmbroidery, formatVariantCustomEmbroidery, buildImagePath,
} = require('./variantController');
const fs = require('fs');
const path = require('path');
const { deleteLocalFile, deleteFile } = require('../utils/fileHelper');
const { getUploadedUrl } = require('../utils/fileHelper');
const { deleteProductsCascade } = require('../services/productCascadeService');

const VARIANT_INCLUDE_ATTRIBUTES = ['id', 'sku', 'price', 'mrp', 'stock', 'attributes', 'colorHex', 'image', 'images', 'lowStockThreshold', 'gstRate', 'customEmbroidery'];
// Variants always come back oldest first, so "the first variant" means the same row everywhere
const VARIANT_ORDER = [{ model: ProductVariant, as: 'variants' }, 'id', 'ASC'];

const parseVariantsPayload = (raw) => {
  if (raw === undefined || raw === null || raw === '') return null;
  let parsed = raw;
  if (typeof raw === 'string') {
    try { parsed = JSON.parse(raw); } catch (e) { return []; }
  }
  return Array.isArray(parsed) ? parsed : [];
};

// SKUs the admin UI makes up when the field is left alone (SKU-P12-V3, SKU-ABC-V1).
// Only these may be auto-suffixed on a clash; a SKU somebody typed must be unique.
const isGeneratedSku = (sku) => /^SKU-.*V\d+(-\d+)?$/i.test(String(sku || '').trim()) || /^SKU-P\d+$/i.test(String(sku || '').trim());

const cleanList = (val, maxItems = 12) => {
  const raw = Array.isArray(val) ? val : typeof val === 'string' ? val.split(',') : [];
  const seen = new Set();
  const out = [];
  raw.forEach((entry) => {
    const text = String(entry ?? '').trim().slice(0, 60);
    if (!text || seen.has(text.toLowerCase())) return;
    seen.add(text.toLowerCase());
    out.push(text);
  });
  return out.slice(0, maxItems);
};

const GENDER_VALUES = { men: 'Men', women: 'Women', unisex: 'Unisex' };

/**
 * Shop filter values set from the admin product form, stored as attributes.filters:
 *   { gender, fabric, style: [], pockets: [], collection: [] }
 * Returns undefined when the request did not send the field (leave as is) and
 * null when it was sent empty (remove the key).
 */
const cleanFilters = (raw) => {
  if (raw === undefined) return undefined;
  let input = raw;
  if (typeof raw === 'string') {
    try { input = JSON.parse(raw); } catch (e) { input = {}; }
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;

  const out = {};
  const gender = GENDER_VALUES[String(input.gender || '').trim().toLowerCase()];
  if (gender) out.gender = gender;
  const fabric = String(input.fabric || '').trim().slice(0, 60);
  if (fabric) out.fabric = fabric;
  ['style', 'pockets', 'collection'].forEach((key) => {
    const list = cleanList(input[key]);
    if (list.length) out[key] = list;
  });
  return Object.keys(out).length ? out : null;
};

const cleanProductSections = (raw) => {
  if (raw === undefined) return undefined;
  let input = raw;
  if (typeof raw === 'string') {
    try { input = JSON.parse(raw); } catch (e) { input = {}; }
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const out = {};
  ['detailsAndFit', 'fabricAndCare', 'returnAndExchange'].forEach((key) => {
    const val = String(input[key] ?? '').trim();
    if (val) out[key] = val;
  });
  return Object.keys(out).length ? out : null;
};

const cleanSpecifications = (raw) => {
  if (raw === undefined) return undefined;
  let input = raw;
  if (typeof raw === 'string') {
    try { input = JSON.parse(raw); } catch (e) { input = []; }
  }
  if (!Array.isArray(input)) return null;
  const out = input
    .map((row) => ({
      label: String(row?.label ?? '').trim().slice(0, 100),
      value: String(row?.value ?? '').trim().slice(0, 500),
    }))
    .filter((row) => row.label && row.value);
  return out.length ? out : null;
};

const cleanCompleteLook = (raw) => {
  if (raw === undefined) return undefined;
  let input = raw;
  if (typeof raw === 'string') {
    try { input = JSON.parse(raw); } catch (e) { input = []; }
  }
  if (!Array.isArray(input)) return null;
  const seen = new Set();
  const out = [];
  input.forEach((entry) => {
    const idNum = Number(entry);
    if (!Number.isInteger(idNum) || idNum <= 0 || seen.has(idNum)) return;
    seen.add(idNum);
    out.push(idNum);
  });
  return out.length ? out : null;
};

// Option summary from the request + descriptive keys already on the product + filters
const buildProductAttributes = (existingAttrs, incomingAttrs, filters, productSections, specifications, completeLook) => {
  if (
    incomingAttrs === undefined &&
    filters === undefined &&
    productSections === undefined &&
    specifications === undefined &&
    completeLook === undefined
  ) return undefined;
  const out = {
    ...pickReservedAttributes(existingAttrs),
    ...pickReservedAttributes(incomingAttrs),
    ...pickOptionAttributes(incomingAttrs !== undefined ? incomingAttrs : existingAttrs),
  };
  if (filters !== undefined) {
    if (filters) out.filters = filters;
    else delete out.filters;
  }
  if (productSections !== undefined) {
    if (productSections) out.productSections = productSections;
    else delete out.productSections;
  }
  if (specifications !== undefined) {
    if (specifications) out.specifications = specifications;
    else delete out.specifications;
  }
  if (completeLook !== undefined) {
    if (completeLook) out.completeLook = completeLook;
    else delete out.completeLook;
  }
  return out;
};

// Multer has already written the files by the time a request is rejected
const discardUploads = (req) => {
  (Array.isArray(req.files) ? req.files : []).forEach((file) => {
    if (file && file.path) fs.unlink(file.path, () => {});
  });
};

/**
 * Checks a create / update request before anything is written.
 * Returns an error message for a 400, or null.
 */
const validateProductRequest = async (req, { product = null, variants = null } = {}) => {
  const body = req.body || {};
  const isCreate = !product;

  if (isCreate) {
    const name = String(body.name || body.productName || '').trim();
    if (!name) return 'Product name is required';
    if (!body.categoryId || !Number.isInteger(Number(body.categoryId)) || Number(body.categoryId) <= 0) return 'Category is required';
  } else if (body.name !== undefined && String(body.name).trim() === '') {
    return 'Product name is required';
  }

  const pricingError = validatePricing({
    price: body.price,
    mrp: body.comparePrice,
    stock: body.stock,
    priceRequired: isCreate,
    currentPrice: product ? product.price : null,
  });
  if (pricingError) return pricingError;

  const basePrice = body.price !== undefined ? toNullableNumber(body.price) : (product ? Number(product.price) : null);

  // An explicitly entered product SKU must not belong to another product
  const sku = typeof body.sku === 'string' ? body.sku.trim().toUpperCase() : '';
  if (sku && !isGeneratedSku(sku)) {
    const clash = await Product.findOne({
      where: { sku, ...(product ? { id: { [Op.ne]: product.id } } : {}) },
      attributes: ['id'],
    });
    if (clash) return `SKU "${sku}" is already in use by another product`;
  }

  if (Array.isArray(variants)) {
    const singleEdit = body.isSingleVariantEdit === 'true' || body.isSingleVariantEdit === true;
    const ownVariants = product
      ? await ProductVariant.findAll({ where: { productId: product.id }, attributes: ['id'], order: [['id', 'ASC']] })
      : [];
    const ownIds = new Set(ownVariants.map(v => v.id));
    const seenSkus = new Set();

    for (let i = 0; i < variants.length; i++) {
      const v = variants[i] || {};
      const label = variants.length > 1 ? `Variant ${i + 1}` : '';
      const variantPrice = v.price === undefined || v.price === null || String(v.price).trim() === '' ? undefined : v.price;
      const error = validatePricing({
        price: variantPrice,
        mrp: v.mrp === undefined ? undefined : v.mrp,
        stock: v.stock === undefined || v.stock === null ? undefined : v.stock,
        currentPrice: basePrice,
        label,
      });
      if (error) return error;

      const vSku = typeof v.sku === 'string' ? v.sku.trim().toUpperCase() : '';
      if (vSku && !isGeneratedSku(vSku)) {
        if (seenSkus.has(vSku)) return `SKU "${vSku}" is used by more than one variant`;
        seenSkus.add(vSku);
        // The row this entry will be written to
        let targetId = v.id && ownIds.has(parseInt(v.id, 10)) ? parseInt(v.id, 10) : null;
        if (!targetId && singleEdit && ownVariants.length > 0) targetId = ownVariants[0].id;
        const clash = await ProductVariant.findOne({
          where: { sku: vSku, ...(targetId ? { id: { [Op.ne]: targetId } } : {}) },
          attributes: ['id'],
        });
        if (clash) return `SKU "${vSku}" is already in use by another variant`;
      }
    }
  }

  return null;
};

// Helper to process FormData body & files
const processProductData = async (req) => {
  const data = { ...req.body };

  if (data.productName && !data.name) {
    data.name = data.productName.trim();
  }

  if (data.sku !== undefined) {
    data.sku = (typeof data.sku === 'string' && data.sku.trim() !== '') ? data.sku.trim() : null;
  }

  // Helper to safely parse JSON strings
  const parseJsonField = (field) => {
    if (typeof field === 'string') {
      try {
        return JSON.parse(field);
      } catch (e) {
        return field;
      }
    }
    return field;
  };

  if (data.tags) data.tags = parseJsonField(data.tags);
  if (data.attributes) data.attributes = parseJsonField(data.attributes);

  // Parse dynamic variant options [{ optionName, optionValue }] -> attributes object
  if (data.variantOptions) {
    const parsedOptions = parseJsonField(data.variantOptions);
    if (Array.isArray(parsedOptions)) {
      const attrsObj = {};
      parsedOptions.forEach(opt => {
        if (opt.optionName && opt.optionValue) {
          attrsObj[opt.optionName.trim()] = opt.optionValue.trim();
        }
      });
      data.attributes = attrsObj;
    }
  }

  // Cast values from FormData strings
  if (data.price !== undefined) data.price = toNullableNumber(data.price);
  if (data.comparePrice !== undefined) data.comparePrice = toNullableNumber(data.comparePrice);
  if (data.stock !== undefined) data.stock = data.stock === '' || data.stock === null ? 0 : parseInt(data.stock, 10);
  if (data.weight !== undefined) data.weight = toNullableNumber(data.weight);
  if (data.length !== undefined) data.length = toNullableNumber(data.length);
  if (data.breadth !== undefined) data.breadth = toNullableNumber(data.breadth);
  if (data.height !== undefined) data.height = toNullableNumber(data.height);
  ['price', 'comparePrice', 'stock', 'weight', 'length', 'breadth', 'height'].forEach((key) => {
    if (typeof data[key] === 'number' && !Number.isFinite(data[key])) delete data[key];
  });

  // Shop filter values travel in their own field and are merged into attributes by the caller
  data.shopFilters = cleanFilters(data.filters);
  delete data.filters;
  data.productSectionsData = cleanProductSections(data.productSections);
  delete data.productSections;
  data.specificationsData = cleanSpecifications(data.specifications);
  delete data.specifications;
  data.completeLookData = cleanCompleteLook(data.completeLook);
  delete data.completeLook;
  if (data.categoryId !== undefined) data.categoryId = data.categoryId === '' || data.categoryId === 'null' ? null : parseInt(data.categoryId, 10);
  if (data.subCategoryId !== undefined) data.subCategoryId = data.subCategoryId === '' || data.subCategoryId === 'null' ? null : parseInt(data.subCategoryId, 10);
  if (data.gstType !== undefined) {
    const normalizedGstType = String(data.gstType).trim().toLowerCase();
    data.gstType = normalizedGstType === 'exclusive' ? 'exclusive' : 'inclusive';
  }

  if (data.isFeatured !== undefined) data.isFeatured = data.isFeatured === 'true' || data.isFeatured === true;
  if (data.isNewArrival !== undefined) data.isNewArrival = data.isNewArrival === 'true' || data.isNewArrival === true;
  if (data.isBestSeller !== undefined) data.isBestSeller = data.isBestSeller === 'true' || data.isBestSeller === true;
  if (data.isActive !== undefined) data.isActive = data.isActive === 'true' || data.isActive === true;
  if (data.isEmbroideryAvailable !== undefined) data.isEmbroideryAvailable = data.isEmbroideryAvailable === 'true' || data.isEmbroideryAvailable === true;

  // Handle uploaded images
  let existingImages = [];
  if (data.existingImages) {
    existingImages = parseJsonField(data.existingImages);
    if (!Array.isArray(existingImages)) {
      existingImages = typeof existingImages === 'string' ? [existingImages] : [];
    }
  }
  existingImages = existingImages.map(img => toRelativeUrl(img));

  let hoverImage = null;
  if (data.hoverImageUrl && typeof data.hoverImageUrl === 'string') {
    hoverImage = toRelativeUrl(data.hoverImageUrl);
  }

  const newImages = [];

  if (req.files && Array.isArray(req.files)) {
    for (const file of req.files) {
      const pathString = await getUploadedUrl(file, 'products');
      if (file.fieldname === 'hoverImage' || file.fieldname === 'secondaryImage') {
        hoverImage = pathString;
      } else if (file.fieldname === 'defaultProductImage') {
        data.defaultProductImage = pathString;
      } else if (file.fieldname === 'images' || file.fieldname === 'variantImages') {
        if (pathString) newImages.push(pathString);
      }
    }
  }

  if (data.defaultProductImage) {
    data.defaultProductImage = toRelativeUrl(data.defaultProductImage);
  }
  if (hoverImage) {
    hoverImage = toRelativeUrl(hoverImage);
  }

  // Assemble images preserving default image at index 0 and hover image at index 1
  const gallery = [...existingImages, ...newImages].filter(
    img => img && img !== data.defaultProductImage && img !== hoverImage
  );

  const assembledImages = [];
  if (data.defaultProductImage) assembledImages.push(data.defaultProductImage);
  if (hoverImage) assembledImages.push(hoverImage);
  assembledImages.push(...gallery);

  data.images = assembledImages;
  delete data.existingImages;
  delete data.hoverImageUrl;

  // Sync defaultProductImage and images array
  if (data.defaultProductImage) {
    if (!data.images.includes(data.defaultProductImage)) {
      data.images = [data.defaultProductImage, ...data.images];
    }
  } else if (data.images && data.images.length > 0) {
    data.defaultProductImage = data.images[0];
  }

  return { data, existingImages };
};

const { toAbsoluteUrl, toRelativeUrl } = require('../utils/imageUrl');

const formatProduct = (product, req) => {
  if (!product) return product;
  const json = typeof product.toJSON === 'function' ? product.toJSON() : { ...product };

  if (json.defaultProductImage) {
    json.defaultProductImage = toAbsoluteUrl(json.defaultProductImage, req);
  }

  if (json.embroideryMockupImage) {
    json.embroideryMockupImage = toAbsoluteUrl(json.embroideryMockupImage, req);
  }

  if (Array.isArray(json.images)) {
    json.images = json.images.map(img => toAbsoluteUrl(img, req));
  }

  // Hover image is second image in the ordered array
  if (Array.isArray(json.images) && json.images.length > 1) {
    json.hoverImage = json.images[1];
  } else {
    json.hoverImage = null;
  }

  if (Array.isArray(json.variants)) {
    json.variants = json.variants.map(v => {
      const vJson = typeof v.toJSON === 'function' ? v.toJSON() : { ...v };
      if (vJson.image) {
        vJson.image = toAbsoluteUrl(vJson.image, req);
      }
      if (Array.isArray(vJson.images)) {
        vJson.images = vJson.images.map(img => toAbsoluteUrl(img, req));
      }
      if (vJson.customEmbroidery) {
        vJson.customEmbroidery = formatVariantCustomEmbroidery(vJson.customEmbroidery, req);
      }
      return vJson;
    });
  }

  return json;
};

const getAll = async (req, res) => {
  try {
    const {
      page = 1, limit = 12,
      category, subCategoryId, minPrice, maxPrice,
      sort = 'createdAt', order = 'DESC',
      search, featured, newArrival, bestSeller,
      minDiscount, maxDiscount
    } = req.query;

    // Public catalog must follow the same publication rule as product details.
    // The admin panel (authenticated, admin=true) also sees hidden products so they can be re-published.
    const isAdminView = req.query.admin === 'true' && Boolean(req.admin);
    const where = isAdminView ? {} : { isActive: true };
    if (subCategoryId && Number.isInteger(Number(subCategoryId)) && Number(subCategoryId) > 0) {
      where.subCategoryId = Number(subCategoryId);
    }
    if (category) {
      if (isNaN(category)) {
        const normalizedSlug = String(category)
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '');
        const slugCandidates = [...new Set([String(category).trim(), normalizedSlug].filter(Boolean))];
        let found = await Category.findOne({ where: { slug: { [Op.in]: slugCandidates }, isActive: true } });
        if (found) {
          where.categoryId = found.id;
        } else {
          found = await SubCategory.findOne({ where: { slug: { [Op.in]: slugCandidates }, isActive: true } });
          if (found) {
            where.subCategoryId = found.id;
          } else {
            where.categoryId = -1;
          }
        }
      } else {
        where.categoryId = parseInt(category);
      }
    }
    if (minPrice || maxPrice) where.price = {};
    if (minPrice) where.price[Op.gte] = minPrice;
    if (maxPrice) where.price[Op.lte] = maxPrice;
    if (search) {
      const q = String(search).trim().toLowerCase();
      if (q) {
        const pattern = `%${q}%`;
        where[Op.and] = where[Op.and] || [];
        where[Op.and].push({
          [Op.or]: [
            sequelize.where(sequelize.fn('LOWER', sequelize.col('Product.name')), Op.like, pattern),
            sequelize.where(sequelize.fn('LOWER', sequelize.col('Product.sku')), Op.like, pattern),
            sequelize.where(sequelize.fn('LOWER', sequelize.col('Product.description')), Op.like, pattern),
            sequelize.where(sequelize.fn('LOWER', sequelize.col('Product.shortDescription')), Op.like, pattern),
            sequelize.literal(
              `EXISTS (SELECT 1 FROM Categories c WHERE c.id = Product.categoryId AND LOWER(c.name) LIKE ${sequelize.escape(pattern)})`
            ),
            sequelize.literal(
              `EXISTS (SELECT 1 FROM SubCategories sc WHERE sc.id = Product.subCategoryId AND LOWER(sc.name) LIKE ${sequelize.escape(pattern)})`
            ),
            sequelize.literal(
              `EXISTS (SELECT 1 FROM ProductVariants pv WHERE pv.productId = Product.id AND LOWER(pv.sku) LIKE ${sequelize.escape(pattern)})`
            ),
          ],
        });
      }
    }
    if (featured === 'true') where.isFeatured = true;
    if (newArrival === 'true') where.isNewArrival = true;
    if (bestSeller === 'true') where.isBestSeller = true;

    if (minDiscount || maxDiscount) {
      where[Op.and] = where[Op.and] || [];
      where[Op.and].push({
        comparePrice: { [Op.gt]: Product.sequelize.col('Product.price') }
      });

      const discountFormula = Product.sequelize.literal('ROUND(((`Product`.`comparePrice` - `Product`.`price`) / `Product`.`comparePrice`) * 100)');

      if (minDiscount) {
        where[Op.and].push(
          Product.sequelize.where(discountFormula, { [Op.gte]: parseInt(minDiscount, 10) })
        );
      }
      if (maxDiscount) {
        where[Op.and].push(
          Product.sequelize.where(discountFormula, { [Op.lte]: parseInt(maxDiscount, 10) })
        );
      }
    }

    const { count, rows } = await Product.findAndCountAll({
      where,
      distinct: true,
      limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit),
      order: [[sort, order], ['id', 'DESC'], VARIANT_ORDER],
      include: [
        { model: Category, as: 'category', attributes: ['id', 'name', 'slug'] },
        { model: SubCategory, as: 'subcategory', attributes: ['id', 'name', 'slug'] },
        { model: ProductVariant, as: 'variants', attributes: VARIANT_INCLUDE_ATTRIBUTES }
      ],
    });

    const formattedProducts = rows.map(p => formatProduct(p, req));
    res.json({ success: true, products: formattedProducts, total: count, page: parseInt(page), totalPages: Math.ceil(count / parseInt(limit)) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getOne = async (req, res) => {
  try {
    const param = req.params.slug;
    const isNum = !isNaN(param) && Number(param) > 0;
    const whereClause = isNum
      ? { [Op.or]: [{ slug: param }, { id: Number(param) }], isActive: true }
      : { slug: param, isActive: true };

    const product = await Product.findOne({
      where: whereClause,
      include: [
        { model: Category, as: 'category' },
        { model: SubCategory, as: 'subcategory' },
        { model: ProductVariant, as: 'variants', attributes: VARIANT_INCLUDE_ATTRIBUTES }
      ],
      order: [VARIANT_ORDER],
    });
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    res.json({ success: true, product: formatProduct(product, req) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const create = async (req, res) => {
  try {
    const incomingVariants = parseVariantsPayload(req.body.variants);
    const invalid = await validateProductRequest(req, { variants: incomingVariants });
    if (invalid) {
      discardUploads(req);
      return res.status(400).json({ success: false, message: invalid });
    }

    const { data } = await processProductData(req);
    const { shopFilters, productSectionsData, specificationsData, completeLookData } = data;
    delete data.shopFilters;
    delete data.productSectionsData;
    delete data.specificationsData;
    delete data.completeLookData;
    const mergedAttributes = buildProductAttributes({}, data.attributes, shopFilters, productSectionsData, specificationsData, completeLookData);
    if (mergedAttributes !== undefined) data.attributes = mergedAttributes;

    const product = await Product.create(data);

    // Handle single default variant sync if req.body.variants is not supplied
    if (!incomingVariants || incomingVariants.length === 0) {
      const defEmbTopFile = req.files ? req.files.find(f => f.fieldname === 'defaultEmbroideryTop') : null;
      const defEmbBotFile = req.files ? req.files.find(f => f.fieldname === 'defaultEmbroideryBottom') : null;
      const defCustomEmbroidery = normalizeVariantCustomEmbroidery(
        req.body.defaultCustomEmbroidery,
        null,
        {
          topFilePath: defEmbTopFile ? buildImagePath(defEmbTopFile) : null,
          bottomFilePath: defEmbBotFile ? buildImagePath(defEmbBotFile) : null,
        }
      );

      const [defaultVar, created] = await ProductVariant.findOrCreate({
        where: { productId: product.id },
        defaults: {
          sku: product.sku ? `${product.sku}-V1` : `SKU-P${product.id}-V1`,
          price: product.price,
          mrp: product.comparePrice,
          stock: product.stock,
          attributes: pickOptionAttributes(product.attributes),
          image: product.defaultProductImage || product.images?.[0] || null,
          images: product.images || [],
          gstRate: product.gstRate || '0%',
          ...(defCustomEmbroidery !== undefined && { customEmbroidery: defCustomEmbroidery }),
        }
      });
      if (!created) {
        await defaultVar.update({
          sku: product.sku || defaultVar.sku,
          price: product.price,
          mrp: product.comparePrice,
          stock: product.stock,
          attributes: pickOptionAttributes(product.attributes),
          image: product.defaultProductImage || product.images?.[0] || defaultVar.image,
          images: product.images || [],
          gstRate: product.gstRate || defaultVar.gstRate || '0%',
          ...(defCustomEmbroidery !== undefined && { customEmbroidery: defCustomEmbroidery }),
        });
      }
    } else {
      const parsedVariants = incomingVariants;

      if (Array.isArray(parsedVariants)) {
        for (let i = 0; i < parsedVariants.length; i++) {
          const v = parsedVariants[i];

          const vMainFile = req.files
            ? req.files.find(f => f.fieldname === `variantMain_${i}` || f.fieldname === `variantMainImage_${i}`)
            : null;
          const vMainPath = vMainFile ? buildImagePath(vMainFile) : null;

          const vEmbTopFile = req.files ? req.files.find(f => f.fieldname === `variantEmbroideryTop_${i}`) : null;
          const vEmbBotFile = req.files ? req.files.find(f => f.fieldname === `variantEmbroideryBottom_${i}`) : null;
          const customEmbroidery = normalizeVariantCustomEmbroidery(
            v.customEmbroidery,
            null,
            {
              topFilePath: vEmbTopFile ? buildImagePath(vEmbTopFile) : null,
              bottomFilePath: vEmbBotFile ? buildImagePath(vEmbBotFile) : null,
            }
          );

          const vGalleryFiles = req.files
            ? req.files.filter(f =>
                f.fieldname === `variantGallery_${i}` ||
                f.fieldname === `variantFiles_${i}` ||
                f.fieldname === `variantImages_${i}`
              )
            : [];
          const newGalleryPaths = vGalleryFiles.map(buildImagePath).filter(Boolean);

          const mainVarImg = vMainPath || toRelativeUrl(v.image || v.mainImage) || newGalleryPaths[0] || product.defaultProductImage || product.images?.[0] || null;
          const fallbackSku = `SKU-P${product.id}-V${i + 1}`;
          const createPrice = toNullableNumber(v.price);
          const givenGallery = Array.isArray(v.images) ? v.images.map(toRelativeUrl) : [];

          await ProductVariant.create({
            productId: product.id,
            sku: (v.sku && v.sku.trim() !== '') ? v.sku.trim() : fallbackSku,
            price: Number.isFinite(createPrice) ? createPrice : parseFloat(product.price || 0),
            // An MRP left empty means "no MRP"; only a missing field inherits the product's
            mrp: v.mrp === undefined ? (product.comparePrice ? parseFloat(product.comparePrice) : null) : toNullableNumber(v.mrp),
            stock: (v.stock !== undefined && v.stock !== null && v.stock !== '') ? parseInt(v.stock, 10) : parseInt(product.stock || 0, 10),
            lowStockThreshold: v.lowStockThreshold ? parseInt(v.lowStockThreshold, 10) : (product.lowStockThreshold || 10),
            // GST is set once on the product and copied to every variant
            gstRate: product.gstRate || '0%',
            attributes: pickOptionAttributes(v.attributes),
            ...(v.colorHex !== undefined && { colorHex: v.colorHex || null }),
            image: mainVarImg,
            images: (newGalleryPaths.length > 0 ? newGalleryPaths : givenGallery).filter(img => img && img !== mainVarImg).slice(0, 5),
            ...(customEmbroidery !== undefined && { customEmbroidery }),
          });
        }
        await syncProductVariants(product.id);
      }
    }

    const freshProduct = await Product.findByPk(product.id, {
      include: [
        { model: Category, as: 'category', attributes: ['id', 'name', 'slug'] },
        { model: SubCategory, as: 'subcategory', attributes: ['id', 'name', 'slug'] },
        { model: ProductVariant, as: 'variants', attributes: VARIANT_INCLUDE_ATTRIBUTES }
      ],
      order: [VARIANT_ORDER]
    });

    res.status(201).json({ success: true, product: formatProduct(freshProduct, req) });
  } catch (err) {
    console.error('[Create Product Error]:', err);
    const detailMsg = err.errors && Array.isArray(err.errors) ? err.errors.map(e => e.message).join(', ') : err.message;
    res.status(500).json({ success: false, message: detailMsg || err.message });
  }
};

const update = async (req, res) => {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) {
      discardUploads(req);
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const incomingVariants = parseVariantsPayload(req.body.variants);
    const invalid = await validateProductRequest(req, { product, variants: incomingVariants });
    if (invalid) {
      discardUploads(req);
      return res.status(400).json({ success: false, message: invalid });
    }

    const { data } = await processProductData(req);
    const { shopFilters, productSectionsData, specificationsData, completeLookData } = data;
    delete data.shopFilters;
    delete data.productSectionsData;
    delete data.specificationsData;
    delete data.completeLookData;
    const mergedAttributes = buildProductAttributes(product.attributes, data.attributes, shopFilters, productSectionsData, specificationsData, completeLookData);
    if (mergedAttributes !== undefined) data.attributes = mergedAttributes;

    // A JSON-only update (status toggle, filters) carries no image fields; leave the gallery alone
    const touchesImages = req.body.existingImages !== undefined || req.body.defaultProductImage !== undefined
      || req.body.hoverImageUrl !== undefined || (Array.isArray(req.files) && req.files.length > 0);
    if (!touchesImages) {
      delete data.images;
      delete data.defaultProductImage;
    }

    // Identify and delete removed files safely
    const oldImages = product.images || [];
    const activeImages = new Set([
      ...(data?.images || []),
      ...(data.defaultProductImage ? [data.defaultProductImage] : []),
      ...(product.defaultProductImage ? [product.defaultProductImage] : [])
    ]);
    const removedImages = touchesImages ? oldImages.filter(img => img && !activeImages.has(img)) : [];
    removedImages.forEach(img => deleteLocalFile(img));

    await product.update(data);

    // Update variants if supplied
    if (incomingVariants) {
      const parsedVariants = incomingVariants;

      if (Array.isArray(parsedVariants)) {
        const oldVariants = await ProductVariant.findAll({ where: { productId: product.id }, order: [['id', 'ASC']] });
        const oldVariantMap = new Map(oldVariants.map(v => [v.id, v]));
        const activeVariantIds = new Set();

        for (let i = 0; i < parsedVariants.length; i++) {
          const v = parsedVariants[i];
          
          const vMainFile = req.files
            ? req.files.find(f => f.fieldname === `variantMain_${i}` || f.fieldname === `variantMainImage_${i}`)
            : null;
          const vMainPath = vMainFile ? buildImagePath(vMainFile) : null;

          const vGalleryFiles = req.files
            ? req.files.filter(f =>
                f.fieldname === `variantGallery_${i}` ||
                f.fieldname === `variantFiles_${i}` ||
                f.fieldname === `variantImages_${i}`
              )
            : [];
          const newGalleryPaths = vGalleryFiles.map(buildImagePath).filter(Boolean);

          let existingGallery = v.images ? v.images : (v.existingImages || []);
          if (typeof existingGallery === 'string') {
            try { existingGallery = JSON.parse(existingGallery); } catch (e) { existingGallery = []; }
          }
          existingGallery = (Array.isArray(existingGallery) ? existingGallery : []).map(toRelativeUrl);
          const mainVarImg = vMainPath || toRelativeUrl(v.image || v.mainImage) || product.defaultProductImage || null;
          const galleryFiltered = existingGallery.filter(img => img && img !== mainVarImg);
          const vImages = [...galleryFiltered, ...newGalleryPaths].slice(0, 5);

          let existingVariant = null;
          if (v.id && oldVariantMap.has(parseInt(v.id, 10))) {
            existingVariant = oldVariantMap.get(parseInt(v.id, 10));
          } else if ((req.body.isSingleVariantEdit === 'true' || req.body.isSingleVariantEdit === true) && oldVariants.length > 0) {
            existingVariant = oldVariants[0];
          }

          const vEmbTopFile = req.files ? req.files.find(f => f.fieldname === `variantEmbroideryTop_${i}`) : null;
          const vEmbBotFile = req.files ? req.files.find(f => f.fieldname === `variantEmbroideryBottom_${i}`) : null;
          const customEmbroidery = normalizeVariantCustomEmbroidery(
            v.customEmbroidery,
            existingVariant ? existingVariant.customEmbroidery : null,
            {
              topFilePath: vEmbTopFile ? buildImagePath(vEmbTopFile) : null,
              bottomFilePath: vEmbBotFile ? buildImagePath(vEmbBotFile) : null,
            }
          );

          const sentPrice = toNullableNumber(v.price);
          const varPrice = Number.isFinite(sentPrice) ? sentPrice : parseFloat(product.price || 0);
          // An MRP left empty means "no MRP"; only a missing field keeps what is stored
          const varMrp = v.mrp === undefined
            ? (existingVariant ? existingVariant.mrp : (product.comparePrice ? parseFloat(product.comparePrice) : null))
            : toNullableNumber(v.mrp);
          const varStock = (v.stock !== undefined && v.stock !== null && v.stock !== '') ? parseInt(v.stock, 10) : parseInt(product.stock || 0, 10);
          const varLowStock = v.lowStockThreshold ? parseInt(v.lowStockThreshold, 10) : (product.lowStockThreshold || 10);
          // GST is set once on the product and copied to every variant
          const varGst = product.gstRate || '0%';
          const fallbackSku = `SKU-P${product.id}-V${i + 1}`;

          if (existingVariant) {
            await existingVariant.update({
              sku: (v.sku && v.sku.trim() !== '') ? v.sku.trim() : (existingVariant.sku || fallbackSku),
              price: varPrice,
              mrp: varMrp,
              stock: varStock,
              lowStockThreshold: varLowStock,
              gstRate: varGst,
              attributes: pickOptionAttributes(v.attributes),
              ...(v.colorHex !== undefined && { colorHex: v.colorHex || null }),
              image: mainVarImg,
              images: vImages,
              ...(customEmbroidery !== undefined && { customEmbroidery }),
            });
            activeVariantIds.add(existingVariant.id);
          } else {
            const newVar = await ProductVariant.create({
              productId: product.id,
              sku: (v.sku && v.sku.trim() !== '') ? v.sku.trim() : fallbackSku,
              price: varPrice,
              mrp: varMrp,
              stock: varStock,
              lowStockThreshold: varLowStock,
              gstRate: varGst,
              attributes: pickOptionAttributes(v.attributes),
              ...(v.colorHex !== undefined && { colorHex: v.colorHex || null }),
              image: mainVarImg,
              images: vImages,
              ...(customEmbroidery !== undefined && { customEmbroidery }),
            });
            activeVariantIds.add(newVar.id);
          }
        }

        if (req.body.isSingleVariantEdit !== 'true' && req.body.isSingleVariantEdit !== true) {
          const deletedVariants = oldVariants.filter(ov => !activeVariantIds.has(ov.id));
          for (const dv of deletedVariants) {
            await dv.destroy();
          }
        } else {
          // Sync sibling variants with the product's active option schema:
          // 1) Prune option keys removed/renamed from variantOptions
          // 2) Backfill any newly added option keys from optionBackfill
          let allowedOptionKeys = null;
          if (req.body.variantOptions) {
            let parsedOpts = req.body.variantOptions;
            if (typeof parsedOpts === 'string') {
              try { parsedOpts = JSON.parse(parsedOpts); } catch (e) { parsedOpts = null; }
            }
            if (Array.isArray(parsedOpts) && parsedOpts.length > 0) {
              allowedOptionKeys = new Set(
                parsedOpts
                  .map(o => String(o?.name || o?.optionName || '').trim().toLowerCase())
                  .filter(Boolean)
              );
            }
          }

          let backfillEntries = [];
          if (req.body.optionBackfill) {
            let backfillMap = req.body.optionBackfill;
            if (typeof backfillMap === 'string') {
              try { backfillMap = JSON.parse(backfillMap); } catch (e) { backfillMap = null; }
            }
            if (backfillMap && typeof backfillMap === 'object' && !Array.isArray(backfillMap)) {
              backfillEntries = Object.entries(backfillMap)
                .map(([k, val]) => [String(k || '').trim(), String(val ?? '').trim()])
                .filter(([k, val]) => k !== '' && val !== '');
            }
          }

          if ((allowedOptionKeys && allowedOptionKeys.size > 0) || backfillEntries.length > 0) {
            const siblingVariants = oldVariants.filter(ov => !activeVariantIds.has(ov.id));
            for (const sv of siblingVariants) {
              let svAttrs = sv.attributes || {};
              if (typeof svAttrs === 'string') {
                try { svAttrs = JSON.parse(svAttrs) || {}; } catch (e) { svAttrs = {}; }
              }
              if (!svAttrs || typeof svAttrs !== 'object' || Array.isArray(svAttrs)) svAttrs = {};

              let changed = false;
              const nextAttrs = { ...svAttrs };

              if (allowedOptionKeys && allowedOptionKeys.size > 0) {
                for (const key of Object.keys(nextAttrs)) {
                  if (!allowedOptionKeys.has(key.trim().toLowerCase())) {
                    delete nextAttrs[key];
                    changed = true;
                  }
                }
              }

              for (const [optKey, defaultVal] of backfillEntries) {
                const existingKey = Object.keys(nextAttrs).find(
                  k => k.trim().toLowerCase() === optKey.toLowerCase()
                );
                const hasNonEmpty = existingKey && String(nextAttrs[existingKey] ?? '').trim() !== '';
                if (!hasNonEmpty) {
                  nextAttrs[existingKey || optKey] = defaultVal;
                  changed = true;
                }
              }

              if (changed) {
                await sv.update({ attributes: pickOptionAttributes(nextAttrs) });
              }
            }
          }
        }

        // In single-variant mode the other variants are not in the request; they still take the product's GST
        await ProductVariant.update(
          { gstRate: product.gstRate || '0%' },
          { where: { productId: product.id }, hooks: false }
        );

        await syncProductVariants(product.id);
      }
    } else {
      const existingVariants = await ProductVariant.findAll({ where: { productId: product.id } });
      if (existingVariants.length === 1) {
        const defEmbTopFile = req.files ? req.files.find(f => f.fieldname === 'defaultEmbroideryTop') : null;
        const defEmbBotFile = req.files ? req.files.find(f => f.fieldname === 'defaultEmbroideryBottom') : null;
        const defCustomEmbroidery = normalizeVariantCustomEmbroidery(
          req.body.defaultCustomEmbroidery,
          existingVariants[0].customEmbroidery || null,
          {
            topFilePath: defEmbTopFile ? buildImagePath(defEmbTopFile) : null,
            bottomFilePath: defEmbBotFile ? buildImagePath(defEmbBotFile) : null,
          }
        );
        const varUpdates = {};
        if (data.price !== undefined || data.comparePrice !== undefined || data.stock !== undefined) {
          varUpdates.stock = product.stock;
          varUpdates.price = product.price;
          varUpdates.mrp = product.comparePrice;
        }
        if (defCustomEmbroidery !== undefined) {
          varUpdates.customEmbroidery = defCustomEmbroidery;
        }
        if (Object.keys(varUpdates).length > 0) {
          await existingVariants[0].update(varUpdates);
        }
      }
      if (data.gstRate !== undefined) {
        await ProductVariant.update(
          { gstRate: product.gstRate || '0%' },
          { where: { productId: product.id }, hooks: false }
        );
      }
    }

    const freshProduct = await Product.findByPk(product.id, {
      include: [
        { model: Category, as: 'category', attributes: ['id', 'name', 'slug'] },
        { model: SubCategory, as: 'subcategory', attributes: ['id', 'name', 'slug'] },
        { model: ProductVariant, as: 'variants', attributes: VARIANT_INCLUDE_ATTRIBUTES }
      ],
      order: [VARIANT_ORDER]
    });

    res.json({ success: true, product: formatProduct(freshProduct, req) });
  } catch (err) {
    console.error('[Update Product Error]:', err);
    const detailMsg = err.errors && Array.isArray(err.errors) ? err.errors.map(e => e.message).join(', ') : err.message;
    res.status(500).json({ success: false, message: detailMsg || err.message });
  }
};

const remove = async (req, res) => {
  const transaction = await Product.sequelize.transaction();
  try {
    const { id } = req.params;
    const product = await Product.findByPk(id, { transaction });
    if (!product) {
      await transaction.rollback();
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    await deleteProductsCascade(id, transaction);

    await transaction.commit();
    res.json({ success: true, message: 'Product and all its variants deleted successfully' });
  } catch (err) {
    await transaction.rollback();
    console.error(`[Delete Product Error]:`, err);
    res.status(500).json({ success: false, message: err.message });
  }
};

const getFeatured = async (req, res) => {
  try {
    const products = await Product.findAll({
      where: { isFeatured: true, isActive: true },
      limit: 12,
      include: [
        { model: Category, as: 'category', attributes: ['name', 'slug'] },
        { model: ProductVariant, as: 'variants', attributes: VARIANT_INCLUDE_ATTRIBUTES },
      ],
    });
    res.json({ success: true, products: products.map(product => formatProduct(product, req)) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const search = async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 1) return res.json({ success: true, products: [] });
    const products = await Product.findAll({
      where: {
        isActive: true,
        name: { [Op.like]: `%${q.trim()}%` },
      },
      limit: 8,
      attributes: ['id', 'name', 'slug', 'price', 'images', 'discountPercent'],
    });
    res.json({ success: true, products });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const getPriceRange = async (req, res) => {
  try {
    const { sequelize } = require('../models');
    const [[result]] = await sequelize.query(
      'SELECT COALESCE(MIN(price), 0) AS minPrice, COALESCE(MAX(price), 50000) AS maxPrice FROM Products WHERE isActive = 1'
    );
    res.json({
      success: true,
      minPrice: Number(result.minPrice),
      maxPrice: Number(result.maxPrice),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { formatProduct, getAll, getOne, create, update, remove, getFeatured, search, getPriceRange };
