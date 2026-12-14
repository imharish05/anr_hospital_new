'use strict';
const fs = require('fs');
const path = require('path');
const {
  sequelize,
  Role,
  AdminUser,
  Category,
  SubCategory,
  Product,
  ProductVariant,
  Banner,
  Coupon,
  MarketingMessage,
  SiteSetting,
  SearchKeyword,
  ColorCollection,
} = require('../models');

const SEED_DATA_PATH = path.join(__dirname, 'seedData.json');

const SEED_ORDER = [
  { key: 'Roles', model: Role },
  { key: 'AdminUsers', model: AdminUser },
  { key: 'Categories', model: Category },
  { key: 'SubCategories', model: SubCategory },
  { key: 'Products', model: Product },
  { key: 'ProductVariants', model: ProductVariant },
  { key: 'Banners', model: Banner },
  { key: 'Coupons', model: Coupon },
  { key: 'MarketingMessages', model: MarketingMessage },
  { key: 'SiteSettings', model: SiteSetting },
  { key: 'SearchKeywords', model: SearchKeyword },
  { key: 'color_collections', model: ColorCollection },
];

const isTableEmpty = async (Model) => {
  try {
    const count = await Model.count();
    return count === 0;
  } catch {
    return false;
  }
};

const seedAll = async () => {
  if (!fs.existsSync(SEED_DATA_PATH)) {
    console.warn('⚠️ seedData.json not found, skipping auto-seed.');
    return;
  }

  console.log('🌱 Checking auto-seed requirements for ANR Hospital Garments...');
  const seedData = JSON.parse(fs.readFileSync(SEED_DATA_PATH, 'utf8'));

  await sequelize.query('SET FOREIGN_KEY_CHECKS = 0');
  try {
    for (const { key, model } of SEED_ORDER) {
      if (!model) continue;
      const rows = seedData[key];
      if (!Array.isArray(rows) || rows.length === 0) continue;

      if (await isTableEmpty(model)) {
        await model.bulkCreate(rows, {
          ignoreDuplicates: true,
          validate: false,
        });
        console.log(`✅ Seeded ${key} (${rows.length} rows)`);
      }
    }
  } finally {
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');
  }
};

module.exports = seedAll;
