const UAParser = require('ua-parser-js');

const crypto = require('crypto');

const { encryptCookieData, decryptCookieData } = require('./authTokens')

/**
 * 
 * @param {*} req Client request
 * @returns true if request accept html otherwise false
 */
function acceptsHtml(req) {
  const acceptsHtml = req.accepts(['html', 'json']) === 'html';
  const isAjax = req.xhr || req.get('X-Requested-With') === 'XMLHttpRequest';

  return acceptsHtml && !isAjax;
}

function sameNetwork(ip1, ip2) {
  if (!ip1 || !ip2) return false;
  return ip1.split(".").slice(0, 3).join(".") === ip2.split(".").slice(0, 3).join(".");
}

function normalizeUA(userAgent) {
  if (!userAgent) return "UnknownClient";
  const parser = new UAParser(userAgent);
  const b = parser.getBrowser();
  const os = parser.getOS();
  return `${b.name || "UnknownBrowser"} ${b.major || "0"} | ${os.name || "UnknownOS"} ${os.version || "0"}`;
}

function deny401(req, res, { message = "Please login to continue", details, originalUrl = req.originalUrl } = {}) {
  if (acceptsHtml(req)) {
    return res.status(401).render("auth", { originalUrl, message, details });
  }
  return res.status(401).json(
    {
      authenticated: false,
      originalUrl: originalUrl || req.originalUrl,
      redirectTo: originalUrl || '/',
      success: false,
      loginRequired: true,
      message
    }
  );
}

function deny403(req, res, { message = "Access denied", details, originalUrl = req.originalUrl } = {}) {

  if (acceptsHtml(req)) {
    return res.status(403).render("auth", { originalUrl, message, details });
  }

  return res.status(403).json({ authenticated: false, originalUrl, success: false, message });
}

function deny500(req, res, { message = "Internal Server Error", details, originalUrl = req.originalUrl } = {}) {

  if (acceptsHtml(req)) {
    return res.status(500).render("auth", { originalUrl, message, details });
  }

  return res.status(403).json({ authenticated: false, originalUrl, success: false, message });
}

function success200(req, res, { originalUrl, username, message } = {}) {
  if (acceptsHtml(req)) {
    return res.redirect(req.originalUrl || '/')
  }
  return res.json({ authenticated: true, username, message });
}

function clearAuthentication(res) {

  const cookieOptions = {
    httpOnly: true,
    domain: process.env.DOMAIN,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "Lax",
  };

  res.cookie('uac_t', '', { maxAge: 0, path: '/' });
  res.cookie('c_t', '', { maxAge: 0, path: '/' });
  res.cookie('p_auth', '', { maxAge: 0, path: '/' });

  res.clearCookie("uac_t", cookieOptions);
  res.clearCookie("c_t", cookieOptions);
  res.clearCookie("p_auth");

}

function clearAuthRedirect(res) {

  const cookieOptions = {
    httpOnly: true,
    domain: process.env.DOMAIN,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "Lax",
  };

  res.cookie('r', '', { maxAge: 0, path: '/' });

  res.clearCookie("r", cookieOptions);
  res.clearCookie("r");

}

function isSameOrigin(req) {
  const source = req.get('origin') || req.get('referer');

  if (!source) return true;

  try {
    const sourceOrigin = new URL(source).origin;
    const targetOrigin = new URL(`${req.protocol}://${req.get('host')}`).origin;

    return sourceOrigin === targetOrigin;
  } catch {
    return false;
  }
}

function safeRedirectPath(path, fallback = '/') {
  if (
    typeof path !== 'string' ||
    !path.startsWith('/') ||
    path.startsWith('//') ||
    path.includes('://')
  ) {
    return fallback;
  }
  return path;
}

function formatError(name, status = 500, error, message, res) {
  console.log(`${name} `, error);
  res.status(status).json({
    success: false,
    message
  })
}

/**
 * 
 * @returns identical random string
 */
function randomUId() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

  const bytes = crypto.randomBytes(11);
  let result = '';

  for (let i = 0; i < 11; i++) {
    // Map each byte to one of the 64 characters
    result += chars[bytes[i] % 64];
  }

  return result;
}

const SECRET_KEY = process.env.QR_SECRET;
const ALGORITHM = 'aes-256-ctr';
const IV_LENGTH = 16;

const keyBuffer = Buffer.from(SECRET_KEY, 'hex');

// Safety check: ensure the key is exactly 32 bytes (256 bits)
if (keyBuffer.length !== 32) {
  throw new Error('QR_SECRET must be exactly 64 hexadecimal characters (32 bytes)');
}

function encrypt(text) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, keyBuffer, iv);
  const encrypted = Buffer.concat([cipher.update(text), cipher.final()]);
  return iv.toString('hex') + ':' + encrypted.toString('hex');
}

function decrypt(hash) {
  const [ivHex, encryptedHex] = hash.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const encryptedText = Buffer.from(encryptedHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, keyBuffer, iv);
  const decrypted = Buffer.concat([decipher.update(encryptedText), decipher.final()]);
  return decrypted.toString();
}

function attachRequestSearchQueries(searchKey, req, res) {
  const key = searchKey?.trim();

  if (!key) return;

  const cookieName = 'recent_searches';

  let searches = decryptCookieData(
    req.cookies?.[cookieName]
  );

  if (!Array.isArray(searches)) {
    searches = [];
  }

  searches = searches.filter(
    item =>
      typeof item === 'string' &&
      item.toLowerCase() !== key.toLowerCase()
  );

  searches.unshift(key);

  searches = searches.slice(0, 10);

  res.cookie(
    cookieName,
    encryptCookieData(searches),
    {
      maxAge: 30 * 24 * 60 * 60 * 1000,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      domain: process.env.DOMAIN,
      path: '/'
    }
  );
}

/**
 * Returns the customer's recent search queries.
 *
 * @param {import('express').Request} req
 * @returns {string[]} Array of search queries
 */
function getCustomerLatestSearches(req) {
  const cookieName = 'recent_searches';

  const searches = decryptCookieData(
    req.cookies?.[cookieName]
  );

  return Array.isArray(searches) ? searches : [];
}

module.exports = {
  acceptsHtml,
  sameNetwork,
  normalizeUA,
  clearAuthentication,
  clearAuthRedirect,
  safeRedirectPath,
  success200,
  deny401,
  deny403,
  deny500,
  isSameOrigin,
  formatError,
  randomUId,
  encrypt,
  decrypt,

  getCustomerLatestSearches,
  attachRequestSearchQueries,
}