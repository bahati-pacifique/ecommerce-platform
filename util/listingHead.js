// utils/seo/listingHead.js
'use strict';

const DEFAULT_OG_WIDTH = 1200;
const DEFAULT_OG_HEIGHT = 630;

/* ------------------------------------------------------------------ */
/* Low-level helpers                                                   */
/* ------------------------------------------------------------------ */

/** Strip HTML tags and collapse whitespace. */
function stripHtml(html = '') {
  return String(html)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Truncate on a word boundary, appending an ellipsis when cut. */
function truncate(str, maxLen = 160) {
  if (!str) return '';
  const s = String(str);
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > 0 ? lastSpace : maxLen).trim()}…`;
}

/** Format a price with currency symbol; RWF has no decimals. */
function formatPrice(amount, currency) {
  if (amount == null || !currency) return '';
  try {
    return `${currency.symbol || currency.code || ''}${Number(amount).toLocaleString(
      'en-RW',
      { maximumFractionDigits: 0 }
    )}`;
  } catch {
    return `${currency.code || ''}${amount}`;
  }
}

/** Resolve a media record to an absolute URL. */
function resolveMediaUrl(media, mediaBaseUrl) {
  if (!media) return '';
  if (media.url) return media.url;
  if (media.storage_key) return `${mediaBaseUrl}/${media.storage_key}`;
  return '';
}

/* ------------------------------------------------------------------ */
/* hreflang                                                            */
/* ------------------------------------------------------------------ */

/**
 * Build hreflang alternate links.
 *
 * @param {object} listing
 * @param {object} opts
 * @param {string} opts.baseUrl
 * @param {string} [opts.canonicalPath]
 * @param {Array<{code:string,lang:string}>} [opts.locales]
 * @param {'query'|'path'} [opts.mode='query']
 * @returns {Array<{hreflang:string, href:string}>}
 */
function buildHreflangAlternates(listing, opts = {}) {
  const {
    baseUrl = '',
    canonicalPath,
    locales = [{ code: 'en-RW', lang: 'en' }],
    mode = 'query',
  } = opts;

  const path =
    canonicalPath || `/products/${listing?.product_id || listing?.id || ''}`;

  const alternates = locales.map(({ code, lang }) => {
    let href;
    if (mode === 'path') {
      const prefix = lang === 'en' ? '/en' : `/${lang}`;
      href = `${baseUrl}${prefix}${path}`;
    } else {
      const sep = path.includes('?') ? '&' : '?';
      href = `${baseUrl}${path}${lang === 'en' ? '' : `${sep}lang=${lang}`}`;
    }
    return { hreflang: code, href };
  });

  alternates.push({ hreflang: 'x-default', href: `${baseUrl}${path}` });
  return alternates;
}

/* ------------------------------------------------------------------ */
/* Breadcrumb JSON-LD                                                  */
/* ------------------------------------------------------------------ */

/**
 * Build a BreadcrumbList JSON-LD object.
 * Only includes category/family crumbs when their URL builder is supplied
 * (so you never emit 404 links).
 *
 * @param {object} listing
 * @param {object} opts
 * @param {string} opts.baseUrl
 * @param {string} [opts.canonicalPath]
 * @param {(category:string)=>string} [opts.categoryUrl]
 * @param {(family:string)=>string} [opts.familyUrl]
 */
function buildBreadcrumbJsonLd(listing, opts = {}) {
  const { baseUrl = '', canonicalPath, categoryUrl, familyUrl } = opts;
  const productPath =
    canonicalPath || `/products/${listing?.product_id || listing?.id || ''}`;

  const items = [{ name: 'Home', url: `${baseUrl}/` }];

  if (listing?.category && typeof categoryUrl === 'function') {
    items.push({ name: listing.category, url: categoryUrl(listing.category) });
  }

  if (listing?.family && typeof familyUrl === 'function') {
    items.push({ name: listing.family, url: familyUrl(listing.family) });
  }

  items.push({
    name: listing?.product_title || listing?.title || 'Product',
    url: `${baseUrl}${productPath}`,
  });

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Main payload builder                                                */
/* ------------------------------------------------------------------ */

/**
 * Build the complete head payload for a listing page.
 *
 * @param {object|null} listing
 * @param {object} opts
 * @param {string} opts.baseUrl
 * @param {string} opts.mediaBaseUrl
 * @param {string} [opts.canonicalPath]
 * @param {string} [opts.ogImageOverride]
 * @param {Array<{code:string,lang:string}>} [opts.locales]
 * @param {'query'|'path'} [opts.hreflangMode='query']
 * @param {(category:string)=>string} [opts.categoryUrl]
 * @param {(family:string)=>string} [opts.familyUrl]
 */
function buildListingHeadPayload(listing, opts = {}) {
  const {
    baseUrl = '',
    mediaBaseUrl = '',
    canonicalPath,
    ogImageOverride,
    locales = [{ code: 'en-RW', lang: 'en' }],
    hreflangMode = 'query',
    categoryUrl,
    familyUrl,
  } = opts;

  if (!listing) {
    const path = canonicalPath || '';
    return {
      pageTitle: 'Listing Unavailable | COCOCE',
      pageDesc: 'This item is currently not available on COCOCE.',
      canonicalHref: `${baseUrl}${path}`,
      pageLocale: 'en_RW',
      pageType: 'website',
      pageImage: ogImageOverride || '',
      pageImageWidth: DEFAULT_OG_WIDTH,
      pageImageHeight: DEFAULT_OG_HEIGHT,
      pageImageAlt: 'COCOCE',
      robots: 'noindex,follow',
      keywords: '',
      og: {
        type: 'website',
        site_name: 'COCOCE',
        locale: 'en_RW',
        title: 'Listing Unavailable | COCOCE',
        description: 'This item is currently not available on COCOCE.',
        url: `${baseUrl}${path}`,
        image: ogImageOverride || '',
        image_width: DEFAULT_OG_WIDTH,
        image_height: DEFAULT_OG_HEIGHT,
        image_alt: 'COCOCE',
      },
      twitter: {
        card: 'summary_large_image',
        site: '@cococe_rw',
        title: 'Listing Unavailable | COCOCE',
        description: 'This item is currently not available on COCOCE.',
        image: ogImageOverride || '',
        image_alt: 'COCOCE',
      },
      jsonLd: null,
      breadcrumbJsonLd: null,
      hreflangAlternates: [],
    };
  }

  /* ---- Normalize ---- */
  const variant = listing.variants?.[0] ?? {};
  const currency = listing.base_currency ?? {};
  const price = formatPrice(variant.current_price, currency);
  const isActive = ['active', 'available'].includes(
    variant.status || listing.status
  );

  const primaryMedia = listing.product_media?.[0];
  const ogImage =
    ogImageOverride || resolveMediaUrl(primaryMedia, mediaBaseUrl);

  const ogWidth = ogImageOverride
    ? DEFAULT_OG_WIDTH
    : primaryMedia?.width || DEFAULT_OG_WIDTH;
  const ogHeight = ogImageOverride
    ? DEFAULT_OG_HEIGHT
    : primaryMedia?.height || DEFAULT_OG_HEIGHT;

  const baseTitle = listing.product_title || listing.title || 'Product';
  const productPath =
    canonicalPath || `/products/${listing.product_id || listing.id}`;
  const canonicalHref = `${baseUrl}${productPath}`;

  /* ---- Title (target <=70 chars) ---- */
  const brandCat = [listing.brand, listing.category].filter(Boolean).join(' ');
  const pageTitle = truncate(
    `${baseTitle}${brandCat ? ` | ${brandCat}` : ''} — COCOCE`,
    70
  );

  /* ---- Description (target <=160 chars) ---- */
  const plainDesc = stripHtml(
    listing.description || listing.product_description || ''
  );
  const descParts = [];
  descParts.push(
    price
      ? `Buy ${baseTitle} at ${price} in Rwanda.`
      : `Buy ${baseTitle} in Rwanda.`
  );
  if (plainDesc) descParts.push(truncate(plainDesc, 90));
  if (listing.vendor_name) descParts.push(`Verified vendor ${listing.vendor_name}.`);
  const pageDesc = truncate(descParts.join(' '), 160);

  /* ---- Images for JSON-LD ---- */
  const images = (listing.product_media || [])
    .map((m) => resolveMediaUrl(m, mediaBaseUrl))
    .filter(Boolean);

  /* ---- Product JSON-LD ---- */
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: baseTitle,
    description: truncate(plainDesc, 300),
    sku: variant.sku || undefined,
    brand: listing.brand ? { '@type': 'Brand', name: listing.brand } : undefined,
    category: listing.category || undefined,
    image: images.length ? images : ogImage ? [ogImage] : undefined,
    offers: {
      '@type': 'Offer',
      url: canonicalHref,
      priceCurrency: currency.code,
      price: variant.current_price ?? undefined,
      availability: isActive
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      seller: listing.vendor_name
        ? { '@type': 'Organization', name: listing.vendor_name }
        : undefined,
      priceValidUntil: variant.regular_price_ends_at || undefined,
    },
    // aggregateRating intentionally omitted until genuine reviews exist.
  };

  /* ---- Breadcrumb JSON-LD ---- */
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(listing, {
    baseUrl,
    canonicalPath: productPath,
    categoryUrl,
    familyUrl,
  });

  /* ---- hreflang ---- */
  const hreflangAlternates = buildHreflangAlternates(listing, {
    baseUrl,
    canonicalPath: productPath,
    locales,
    mode: hreflangMode,
  });

  /* ---- Keywords ---- */
  const keywords = [
    baseTitle,
    listing.brand,
    listing.category,
    listing.family,
    brandCat ? `${brandCat} Rwanda` : null,
    'buy online Kigali',
  ]
    .filter(Boolean)
    .join(', ');

  /* ---- Assemble ---- */
  return {
    // Flat fields (existing partial)
    pageTitle,
    pageDesc,
    canonicalHref,
    pageLocale: 'en_RW',
    pageType: 'product',
    pageImage: ogImage,
    pageImageWidth: ogWidth,
    pageImageHeight: ogHeight,
    pageImageAlt: baseTitle,
    robots: isActive ? 'index,follow' : 'noindex,follow',
    keywords,

    // Open Graph
    og: {
      type: 'product',
      site_name: 'COCOCE',
      locale: 'en_RW',
      title: pageTitle,
      description: pageDesc,
      url: canonicalHref,
      image: ogImage,
      image_width: ogWidth,
      image_height: ogHeight,
      image_alt: baseTitle,
      'product:price:amount': variant.current_price ?? undefined,
      'product:price:currency': currency.code,
      'product:availability': isActive ? 'in stock' : 'out of stock',
      'product:brand': listing.brand,
      'product:condition': 'new',
    },

    twitter: {
      card: 'summary_large_image',
      site: '@cococe_rw',
      title: pageTitle,
      description: pageDesc,
      image: ogImage,
      image_alt: baseTitle,
    },

    // Structured data
    jsonLd,
    breadcrumbJsonLd,

    // i18n
    hreflangAlternates,
  };
}

module.exports = {
  buildListingHeadPayload,
  buildHreflangAlternates,
  buildBreadcrumbJsonLd,
  stripHtml,
  truncate,
  formatPrice,
  resolveMediaUrl,
};