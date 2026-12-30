'use strict';
require('dotenv').config();
const app = require('./app');
const { sequelize } = require('./models');

const PORT = process.env.PORT || 5000;

const start = async () => {
  try {
    // 1. Authenticate DB connection
    await sequelize.authenticate();
    console.log('✅ Database connected');

    // Run safe pre-sync alters for Wishlists table
    try {
      const queryInterface = sequelize.getQueryInterface();
      const wishlistTableDesc = await queryInterface.describeTable('Wishlists').catch(() => null);
      if (wishlistTableDesc) {
        if (!wishlistTableDesc.selectedVariant) {
          await sequelize.query("ALTER TABLE Wishlists ADD COLUMN selectedVariant JSON NULL AFTER productId");
          console.log('✅ Wishlists table selectedVariant column added');
        }
        try { await sequelize.query("ALTER TABLE Wishlists DROP INDEX customerId_productId"); } catch (e) {}
        try { await sequelize.query("ALTER TABLE Wishlists DROP INDEX customer_id_product_id"); } catch (e) {}
      }
    } catch (alterErr) {
      console.log('⚠️ Pre-sync Wishlists alter note:', alterErr.message);
    }

    // Run safe pre-sync alters for StockAlerts table
    try {
      const queryInterface = sequelize.getQueryInterface();
      const stockAlertTableDesc = await queryInterface.describeTable('StockAlerts').catch(() => null);
      if (stockAlertTableDesc) {
        if (!stockAlertTableDesc.variantId) {
          await sequelize.query("ALTER TABLE StockAlerts ADD COLUMN variantId INT NULL AFTER productId");
          console.log('✅ StockAlerts table variantId column added');
        }
        if (!stockAlertTableDesc.selectedVariant) {
          await sequelize.query("ALTER TABLE StockAlerts ADD COLUMN selectedVariant JSON NULL AFTER variantId");
          console.log('✅ StockAlerts table selectedVariant column added');
        }
      }
    } catch (alterErr) {
      console.log('⚠️ Pre-sync StockAlerts alter note:', alterErr.message);
    }

    // Run safe pre-sync alters for OrderItems and CartItems embroidery columns
    try {
      const queryInterface = sequelize.getQueryInterface();
      const orderItemsTableDesc = await queryInterface.describeTable('OrderItems').catch(() => null);
      if (orderItemsTableDesc && !orderItemsTableDesc.embroidery) {
        await sequelize.query("ALTER TABLE OrderItems ADD COLUMN embroidery JSON NULL");
        console.log('✅ OrderItems table embroidery column added');
      }
      const cartItemsTableDesc = await queryInterface.describeTable('CartItems').catch(() => null);
      if (cartItemsTableDesc && !cartItemsTableDesc.embroidery) {
        await sequelize.query("ALTER TABLE CartItems ADD COLUMN embroidery JSON NULL");
        console.log('✅ CartItems table embroidery column added');
      }
      const productsTableDesc = await queryInterface.describeTable('Products').catch(() => null);
      if (productsTableDesc && !productsTableDesc.isEmbroideryAvailable) {
        await sequelize.query("ALTER TABLE Products ADD COLUMN isEmbroideryAvailable TINYINT(1) NOT NULL DEFAULT 1");
        console.log('✅ Products table isEmbroideryAvailable column added');
      }
      const variantsTableDesc = await queryInterface.describeTable('productvariants').catch(() => null);
      if (variantsTableDesc && !variantsTableDesc.customEmbroidery) {
        await sequelize.query("ALTER TABLE productvariants ADD COLUMN customEmbroidery JSON NULL");
        console.log('✅ productvariants table customEmbroidery column added');
      }
    } catch (embAlterErr) {
      console.log('⚠️ Pre-sync Embroidery alter note:', embAlterErr.message);
    }

    // 2. Sync all active models
    require('./models/CodReceipt');
    require('./models/CodEvent');
    await sequelize.sync();
    const { Coupon, ContactEnquiry } = require('./models');
    const schema = sequelize.getQueryInterface();
    const fields = await schema.describeTable(ContactEnquiry.getTableName());
    for (const name of ['referenceFile', 'referenceType']) {
      if (!fields[name]) await schema.addColumn(ContactEnquiry.getTableName(), name, {type: ContactEnquiry.rawAttributes[name].type, allowNull:true});
    }
    if (!(await schema.describeTable(Coupon.getTableName())).minQuantity) {
      await schema.addColumn(Coupon.getTableName(), 'minQuantity', { type: require('sequelize').DataTypes.INTEGER, allowNull: false, defaultValue: 1 });
    }
    if (!(await schema.describeTable(Coupon.getTableName())).sameProductOnly) {
      await schema.addColumn(Coupon.getTableName(), 'sameProductOnly', Coupon.rawAttributes.sameProductOnly);
    }
    if (!(await schema.describeTable(Coupon.getTableName())).eligibleProductIds) {
      await schema.addColumn(Coupon.getTableName(), 'eligibleProductIds', Coupon.rawAttributes.eligibleProductIds);
    }
    await require('./services/enquiryScope').ensureEnquiryStatuses(sequelize);
    await require('./services/catalogSku').migrateCatalog();
    console.log('✅ Models synced');

    // Run manual database alters for Banners table
    try {
      await sequelize.query("ALTER TABLE Banners MODIFY COLUMN type ENUM('HERO', 'PROMO', 'DEAL', 'EXCLUSIVE_DEAL', 'BRAND', 'COUNTDOWN', 'ABOUT') DEFAULT 'PROMO'");
      await sequelize.query("ALTER TABLE Banners MODIFY COLUMN title VARCHAR(200) NULL");
      await sequelize.query("ALTER TABLE Banners ADD COLUMN description TEXT NULL");
    } catch (alterErr) {}

    // Run manual database alters for Orders table status definitions.
    // CANCELLED is a real status (customer pre-shipment cancellation, admin cancel) and must
    // survive a restart; only the retired RETURNED / RTO values are folded into CONFIRMED.
    try {
      await sequelize.query("UPDATE Orders SET status = 'CONFIRMED' WHERE status IN ('RETURNED', 'RTO')");
      await sequelize.query("ALTER TABLE Orders MODIFY COLUMN status ENUM('PENDING_PAYMENT', 'PAID', 'PAYMENT_RECEIVED_STOCK_FAILED', 'PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'REFUNDED', 'EXPIRED') DEFAULT 'PENDING_PAYMENT'");
    } catch (alterErr) {}

    // Safe column adder helper
    const safeAddColumn = async (query) => {
      try {
        await sequelize.query(query);
      } catch (alterErr) {}
    };

    await safeAddColumn("ALTER TABLE Reviews ADD COLUMN moderatedAt DATETIME NULL");
    await safeAddColumn("ALTER TABLE Orders ADD COLUMN sessionId VARCHAR(100) NULL");
    await safeAddColumn("ALTER TABLE Orders ADD COLUMN razorpay_payment_id VARCHAR(100) NULL UNIQUE");
    await safeAddColumn("ALTER TABLE Orders ADD COLUMN razorpay_order_id VARCHAR(100) NULL UNIQUE");
    await safeAddColumn("ALTER TABLE Orders ADD COLUMN razorpay_signature VARCHAR(255) NULL");
    await safeAddColumn("ALTER TABLE Orders ADD COLUMN inventoryProcessed BOOLEAN NOT NULL DEFAULT FALSE");
    await safeAddColumn("ALTER TABLE Orders ADD COLUMN taxRate DECIMAL(5, 2) NULL DEFAULT 0");
    await safeAddColumn("ALTER TABLE Orders ADD COLUMN statusTimeline JSON NULL");
    await safeAddColumn("ALTER TABLE Orders ADD COLUMN couponDiscount DECIMAL(12, 2) NULL DEFAULT 0");

    // Shipment tracking (Shiprocket or a courier booked by hand)
    await safeAddColumn("ALTER TABLE Orders ADD COLUMN shiprocketOrderId VARCHAR(40) NULL");
    await safeAddColumn("ALTER TABLE Orders ADD COLUMN shiprocketShipmentId VARCHAR(40) NULL");
    await safeAddColumn("ALTER TABLE Orders ADD COLUMN awbCode VARCHAR(80) NULL");
    await safeAddColumn("ALTER TABLE Orders ADD COLUMN courierName VARCHAR(120) NULL");
    await safeAddColumn("ALTER TABLE Orders ADD COLUMN trackingUrl VARCHAR(500) NULL");
    await safeAddColumn("ALTER TABLE Orders ADD COLUMN labelUrl VARCHAR(600) NULL");
    await safeAddColumn("ALTER TABLE Orders ADD COLUMN shipmentStatus VARCHAR(80) NULL");
    await safeAddColumn("ALTER TABLE Orders ADD COLUMN shippedAt DATETIME NULL");

    await safeAddColumn("ALTER TABLE CartItems ADD COLUMN variantId INT NULL");
    await safeAddColumn("ALTER TABLE OrderItems MODIFY COLUMN productId INT NULL");
    await safeAddColumn("ALTER TABLE OrderItems MODIFY COLUMN variantId INT NULL");
    await safeAddColumn("ALTER TABLE OrderItems ADD COLUMN gstRate VARCHAR(20) NULL DEFAULT '0%'");

    await safeAddColumn("ALTER TABLE Carts ADD COLUMN sessionId VARCHAR(100) NULL");
    await safeAddColumn("ALTER TABLE Carts MODIFY COLUMN customerId INT NULL DEFAULT NULL");
    await safeAddColumn("ALTER TABLE Carts ADD COLUMN lastEmailSentAt DATETIME NULL");

    await safeAddColumn("ALTER TABLE Products ADD COLUMN defaultProductImage VARCHAR(500) NULL");
    await safeAddColumn("ALTER TABLE Products ADD COLUMN subCategoryId INT NULL");
    await safeAddColumn("ALTER TABLE Products ADD COLUMN lowStockThreshold INT NULL DEFAULT 10");
    await safeAddColumn("ALTER TABLE Products ADD COLUMN gstRate VARCHAR(20) NULL DEFAULT '18%'");
    await safeAddColumn("ALTER TABLE Products ADD COLUMN isEmbroideryAvailable TINYINT(1) NOT NULL DEFAULT 1");
    await safeAddColumn("ALTER TABLE Products ADD COLUMN embroideryMockupImage VARCHAR(1000) NULL");

    await safeAddColumn("ALTER TABLE ProductVariants ADD COLUMN lowStockThreshold INT NULL DEFAULT 10");
    await safeAddColumn("ALTER TABLE ProductVariants ADD COLUMN gstRate VARCHAR(20) NULL DEFAULT '18%'");
    await safeAddColumn("ALTER TABLE ProductVariants ADD COLUMN mrp DECIMAL(10, 2) NULL");
    await safeAddColumn("ALTER TABLE ProductVariants ADD COLUMN image VARCHAR(255) NULL");
    await safeAddColumn("ALTER TABLE ProductVariants ADD COLUMN images JSON NULL");
    await safeAddColumn("ALTER TABLE ProductVariants ADD COLUMN colorHex VARCHAR(7) NULL");

    await safeAddColumn('ALTER TABLE Customers ADD COLUMN passwordResetToken VARCHAR(128) NULL DEFAULT NULL');
    await safeAddColumn('ALTER TABLE Customers ADD COLUMN passwordResetExpiry DATETIME NULL DEFAULT NULL');

    await safeAddColumn("ALTER TABLE Banners ADD COLUMN badgeText VARCHAR(50) NULL");
    await safeAddColumn("ALTER TABLE Banners ADD COLUMN countdown DATETIME NULL");
    await safeAddColumn("ALTER TABLE Banners ADD COLUMN position INT DEFAULT 0");

    await safeAddColumn("ALTER TABLE Categories ADD COLUMN showOnHome TINYINT(1) NOT NULL DEFAULT 0");
    await safeAddColumn("ALTER TABLE Categories ADD COLUMN homeGroup VARCHAR(100) NULL");
    await safeAddColumn("ALTER TABLE Categories ADD COLUMN homeEyebrow VARCHAR(150) NULL");
    await safeAddColumn("ALTER TABLE Categories ADD COLUMN homeTitle VARCHAR(200) NULL");
    await safeAddColumn("ALTER TABLE Categories ADD COLUMN homeSubtitle TEXT NULL");
    await safeAddColumn("ALTER TABLE Categories ADD COLUMN homeCtaText VARCHAR(150) NULL");

    // 2.5 Run search keywords sync
    try {
      const { syncAllExisting } = require('./services/searchSyncService');
      await syncAllExisting();
    } catch (e) {}

    // 2.6 Sync empty product slugs
    try {
      const { Op } = require('sequelize');
      const { Product } = require('./models');
      const productsWithEmptySlugs = await Product.findAll({
        where: {
          [Op.or]: [
            { slug: '' },
            { slug: { [Op.is]: null } }
          ]
        }
      });
      for (const p of productsWithEmptySlugs) {
        const generatedSlug = p.name
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');
        
        let finalSlug = generatedSlug;
        let count = 1;
        while (await Product.findOne({ where: { slug: finalSlug } })) {
          finalSlug = `${generatedSlug}-${count}`;
          count++;
        }
        await p.update({ slug: finalSlug });
      }
    } catch (slugErr) {}

    // 3. Sync product ratings
    try {
      const { syncAllProductRatings } = require('./controllers/reviewController');
      await syncAllProductRatings();
    } catch (e) {}

    // 3.5 Auto-seed database when tables are empty
    try {
      const seedAll = require('./seeders');
      await seedAll();
    } catch (seedErr) {
      console.warn('⚠️ Seeding note:', seedErr.message);
    }

    // 3.6 Sync env-configured Admin login credentials on startup
    if (process.env.ADMIN_LOGIN_EMAIL && process.env.ADMIN_LOGIN_PASSWORD) {
      try {
        const bcrypt = require('bcryptjs');
        const { AdminUser, Role } = require('./models');
        const [adminRole] = await Role.findOrCreate({
          where: { name: 'ADMIN' },
          defaults: { permissions: { all: true } }
        });
        const envEmail = process.env.ADMIN_LOGIN_EMAIL.trim();
        const envPassword = process.env.ADMIN_LOGIN_PASSWORD;

        let admin = await AdminUser.findOne({ where: { email: envEmail } });
        if (!admin) {
          admin = await AdminUser.findOne({ where: { name: 'Super Admin', roleId: adminRole.id } });
        }

        if (admin) {
          const passwordMatches = await bcrypt.compare(envPassword, admin.password);
          if (admin.email !== envEmail || !passwordMatches || !admin.isActive || admin.roleId !== adminRole.id) {
            const hashedPassword = passwordMatches ? admin.password : await bcrypt.hash(envPassword, 12);
            await admin.update({
              email: envEmail,
              password: hashedPassword,
              roleId: adminRole.id,
              isActive: true
            });
            console.log(`✅ Admin credentials synced from .env (${envEmail})`);
          }
        } else {
          const hashedPassword = await bcrypt.hash(envPassword, 12);
          await AdminUser.create({
            name: 'Super Admin',
            email: envEmail,
            password: hashedPassword,
            roleId: adminRole.id,
            isActive: true
          });
          console.log(`✅ Admin user created from .env (${envEmail})`);
        }
      } catch (adminSyncErr) {
        console.warn('⚠️ Admin env sync note:', adminSyncErr.message);
      }
    }

    // 4. Start server
    app.listen(PORT, () => {
      console.log(`🚀 ANR Hospital Garments API running at http://localhost:${PORT}`);
      console.log(`   Client: ${process.env.CLIENT_URL}`);
      console.log(`   Admin:  ${process.env.ADMIN_URL}`);
    });
  } catch (err) {
    console.error('❌ Server startup failed:', err);
    process.exit(1);
  }
};

start();
