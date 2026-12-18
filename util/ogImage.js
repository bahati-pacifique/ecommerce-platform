// utils/seo/ogImage.js
'use strict';

const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');

const OG_W = 1200;
const OG_H = 630;
const CACHE_DIR = path.join(process.cwd(), 'public', 'og-cache');

async function ensureCacheDir() {
  await fs.mkdir(CACHE_DIR, { recursive: true });
}

/**
 * Generate (or return cached) 1200x630 social card.
 *
 * @param {object} args
 * @param {Buffer} args.sourceBuffer
 * @param {string} args.sourceKey
 * @param {string} [args.bgColor='#0f172a']
 * @param {'jpg'|'webp'} [args.format='jpg']
 * @returns {Promise<{url:string,width:number,height:number,filePath:string}>}
 */
async function generateOgCard({
  sourceBuffer,
  sourceKey,
  bgColor = '#0f172a',
  format = 'jpg',
}) {
  if (!sourceBuffer || !sourceKey) {
    throw new Error('generateOgCard: sourceBuffer and sourceKey are required');
  }

  await ensureCacheDir();

  const hash = crypto
    .createHash('sha1')
    .update(`${sourceKey}:${OG_W}x${OG_H}:${bgColor}:${format}`)
    .digest('hex')
    .slice(0, 16);

  const ext = format === 'webp' ? 'webp' : 'jpg';
  const fileName = `og-${hash}.${ext}`;
  const filePath = path.join(CACHE_DIR, fileName);

  try {
    await fs.access(filePath);
    return { url: `/og-cache/${fileName}`, width: OG_W, height: OG_H, filePath };
  } catch {
    /* miss → generate */
  }

  const pipeline = sharp(sourceBuffer)
    .resize(OG_W - 80, OG_H - 80, {
      fit: 'contain',
      background: bgColor,
    })
    .extend({
      top: 40,
      bottom: 40,
      left: 40,
      right: 40,
      background: bgColor,
    })
    .flatten({ background: bgColor });

  if (format === 'webp') pipeline.webp({ quality: 88 });
  else pipeline.jpeg({ quality: 88, progressive: true });

  await pipeline.toFile(filePath);

  return { url: `/og-cache/${fileName}`, width: OG_W, height: OG_H, filePath };
}

/** Fetch a media buffer from local disk or CDN. */
async function fetchMediaBuffer(storageKey, mediaBaseUrl) {
  const localPath = path.join(process.cwd(), 'public', storageKey);
  try {
    return await fs.readFile(localPath);
  } catch {
    /* not on local disk → try CDN */
  }

  if (!mediaBaseUrl) {
    throw new Error(`Media not found locally and no mediaBaseUrl supplied: ${storageKey}`);
  }

  const res = await fetch(`${mediaBaseUrl}/${storageKey}`);
  if (!res.ok) {
    throw new Error(`Media fetch failed (${res.status}) for ${storageKey}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

module.exports = { generateOgCard, fetchMediaBuffer, OG_W, OG_H, CACHE_DIR };