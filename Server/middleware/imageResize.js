'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * On-the-fly thumbnails for locally stored uploads.
 *
 *   /uploads/products/photo.jpg?w=640  ->  a 640px-wide WebP (or JPEG) copy
 *
 * A product card shows a photo about 300px wide, but the originals are ~500 KB
 * each, so a 24-card listing would download ~12 MB. With this the same listing
 * is well under 1 MB. Results are written to uploads/.cache and reused.
 *
 * Anything unexpected (unknown width, missing file, non-image, sharp not
 * installed, a decode error) falls through to express.static, which serves the
 * untouched original — so this can never break an image that works today.
 */
let sharp = null;
try {
  // Optional dependency: the site still works without it, just with full-size images
  sharp = require('sharp');
} catch (err) {
  console.warn('[imageResize] sharp is not installed; serving original images only.');
}

const ALLOWED_WIDTHS = [96, 160, 320, 480, 640, 960, 1280];
const RESIZABLE = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ONE_MONTH = 60 * 60 * 24 * 30;

const createImageResizer = (uploadsDir) => {
  const root = path.resolve(uploadsDir);
  const cacheDir = path.join(root, '.cache');
  const inFlight = new Map();

  const build = async (source, target, width, format) => {
    await fs.promises.mkdir(cacheDir, { recursive: true });
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
    const pipeline = sharp(source).rotate().resize({ width, withoutEnlargement: true });
    if (format === 'webp') pipeline.webp({ quality: 78 });
    else pipeline.jpeg({ quality: 80, mozjpeg: true });
    await pipeline.toFile(tmp);
    await fs.promises.rename(tmp, target);
  };

  return async (req, res, next) => {
    try {
      if (!sharp || (req.method !== 'GET' && req.method !== 'HEAD')) return next();

      const width = Number(req.query.w);
      if (!ALLOWED_WIDTHS.includes(width)) return next();

      const relative = decodeURIComponent(req.path);
      const ext = path.extname(relative).toLowerCase();
      if (!RESIZABLE.has(ext)) return next();

      // Never leave the uploads folder, and never re-process our own cache
      const source = path.resolve(root, `.${relative}`);
      if (!source.startsWith(root + path.sep) || source.startsWith(cacheDir + path.sep)) return next();

      let stat;
      try {
        stat = await fs.promises.stat(source);
      } catch {
        return next();
      }
      if (!stat.isFile()) return next();

      const wantsWebp = /image\/webp/.test(String(req.headers.accept || ''));
      const format = wantsWebp ? 'webp' : 'jpeg';
      // The key changes when the original is replaced, so stale thumbnails are never served
      const key = crypto
        .createHash('sha1')
        .update(`${relative}|${stat.size}|${stat.mtimeMs}|${width}|${format}`)
        .digest('hex');
      const target = path.join(cacheDir, `${key}.${format === 'webp' ? 'webp' : 'jpg'}`);

      if (!fs.existsSync(target)) {
        if (!inFlight.has(target)) {
          inFlight.set(
            target,
            build(source, target, width, format).finally(() => inFlight.delete(target))
          );
        }
        await inFlight.get(target);
      }

      // Headers go through sendFile so they are only applied when the thumbnail is
      // really sent. `dotfiles: allow` is needed because the cache folder is ".cache".
      return res.sendFile(
        target,
        {
          dotfiles: 'allow',
          maxAge: ONE_MONTH * 1000,
          headers: {
            'Content-Type': format === 'webp' ? 'image/webp' : 'image/jpeg',
            Vary: 'Accept',
          },
        },
        (sendErr) => {
          if (sendErr && !res.headersSent) next();
        }
      );
    } catch (err) {
      console.warn('[imageResize] falling back to the original:', err.message);
      return next();
    }
  };
};

module.exports = { createImageResizer, ALLOWED_WIDTHS };
