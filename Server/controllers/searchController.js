'use strict';
const { Op } = require('sequelize');
const { SearchKeyword, Product, TrendingCache, sequelize } = require('../models');

const autocomplete = async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 1) {
      return res.json({ success: true, suggestions: [], products: [] });
    }

    const query = q.trim().toLowerCase();
    const pattern = `%${query}%`;

    // 1. Prefix match suggestions on SearchKeyword table (case-insensitive)
    const keywords = await SearchKeyword.findAll({
      where: sequelize.where(sequelize.fn('LOWER', sequelize.col('keyword')), Op.like, `${query}%`),
      order: [['search_count', 'DESC']],
      limit: 8,
      attributes: ['keyword']
    });

    const suggestions = keywords.map(k => k.keyword);

    // 2. Query top 6 matching products (case-insensitive across name, sku, tags, description, variant sku)
    const products = await Product.findAll({
      where: {
        isActive: true,
        [Op.or]: [
          sequelize.where(sequelize.fn('LOWER', sequelize.col('Product.name')), Op.like, pattern),
          sequelize.where(sequelize.fn('LOWER', sequelize.col('Product.sku')), Op.like, pattern),
          sequelize.where(sequelize.fn('LOWER', sequelize.col('Product.tags')), Op.like, pattern),
          sequelize.where(sequelize.fn('LOWER', sequelize.col('Product.description')), Op.like, pattern),
          sequelize.where(sequelize.fn('LOWER', sequelize.col('Product.shortDescription')), Op.like, pattern),
          sequelize.literal(
            `EXISTS (SELECT 1 FROM ProductVariants pv WHERE pv.productId = Product.id AND LOWER(pv.sku) LIKE ${sequelize.escape(pattern)})`
          ),
        ]
      },
      limit: 6,
      attributes: ['id', 'name', 'price', 'comparePrice', 'images', 'defaultProductImage', 'slug', 'discountPercent']
    });

    const formattedProducts = products.map(p => ({
      id: p.id,
      name: p.name,
      price: p.price,
      comparePrice: p.comparePrice,
      image: p.images?.[0] || '',
      slug: p.slug,
      discountPercent: p.discountPercent || 0
    }));

    res.json({
      success: true,
      suggestions,
      products: formattedProducts
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const trending = async (req, res) => {
  try {
    // Cron-free real-time database query for trending searches
    const topKeywords = await SearchKeyword.findAll({
      order: [
        ['is_trending', 'DESC'],
        ['search_count_today', 'DESC'],
        ['search_count', 'DESC']
      ],
      limit: 10,
      attributes: ['keyword']
    });

    let list = topKeywords.map(k => k.keyword);

    if (list.length === 0) {
      list = ['Luxury Watches', 'Designer Shirts', 'Leather Jackets', 'Handbags', 'Sneakers'];
    }

    res.json({ success: true, trending: list });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const track = async (req, res) => {
  try {
    const { q } = req.body;
    if (!q || q.trim().length < 1) {
      return res.status(400).json({ success: false, message: 'Query is required' });
    }

    const keywordStr = q.trim();

    // Increment counts on target keyword
    const [record, created] = await SearchKeyword.findOrCreate({
      where: { keyword: keywordStr },
      defaults: {
        search_count: 1,
        search_count_today: 1,
        search_count_week: 1,
        last_searched_at: new Date()
      }
    });

    if (!created) {
      await record.increment({
        search_count: 1,
        search_count_today: 1,
        search_count_week: 1
      });
      await record.update({ last_searched_at: new Date() });
    }

    res.json({ success: true, message: 'Search tracked successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { autocomplete, trending, track };
