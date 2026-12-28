const { Op, fn, col, where } = require('sequelize');

const contactStatuses = ['PENDING', 'IN_PROGRESS', 'RESOLVED'];
const bulkStatuses = [...contactStatuses, 'QUOTED', 'CONFIRMED', 'PRODUCTION', 'DISPATCHED', 'DELIVERED', 'CANCELLED'];

// Existing website submissions identify institutional requests in the subject or message.
function scope(bulk) {
  const match = { [Op.or]: [
    where(fn('LOWER', col('subject')), { [Op.like]: '%bulk order%' }),
    { message: { [Op.like]: '%[BULK INSTITUTIONAL ENQUIRY]%' } }
  ] };
  return bulk ? match : { [Op.not]: match };
}

async function ensureEnquiryStatuses(db) {
  const [columns] = await db.query("SHOW COLUMNS FROM contactenquiries LIKE 'status'");
  const type = columns[0].Type;
  if (!type.startsWith('enum(')) return;
  const missing = bulkStatuses.filter(status => !type.includes("'" + status + "'"));
  if (!missing.length) return;
  const additions = missing.map(status => db.escape(status)).join(',');
  await db.query("ALTER TABLE contactenquiries MODIFY COLUMN status " + type.slice(0, -1) + "," + additions + ") NOT NULL DEFAULT 'PENDING'");
}

module.exports = { scope, contactStatuses, bulkStatuses, ensureEnquiryStatuses };
