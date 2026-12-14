'use strict';

require('dotenv').config();
const { SiteSetting } = require('../models');
const { POLICY_DEFAULTS } = require('../content/policyDefaults');

async function seedPolicies() {
  try {
    const entries = Object.entries(POLICY_DEFAULTS);
    for (const [key, value] of entries) {
      const valueStr = JSON.stringify(value);
      const existing = await SiteSetting.findOne({ where: { key } });
      if (existing) {
        await existing.update({ value: valueStr });
        console.log(`Updated SiteSetting[${key}]`);
      } else {
        await SiteSetting.create({ key, value: valueStr });
        console.log(`Created SiteSetting[${key}]`);
      }
    }
    console.log('All 4 policies seeded successfully.');
    process.exit(0);
  } catch (err) {
    console.error('Failed to seed policies:', err);
    process.exit(1);
  }
}

seedPolicies();
