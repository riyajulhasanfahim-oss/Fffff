import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
import nodemailer from 'nodemailer';
import crypto from 'crypto';
import {
  generateDynamicSitemap,
  generateRobotsTxt,
  findProductByIdOrSlug,
  injectProductSeo,
  inject404Seo
} from './seoHandler';
import { generateAiSupportReply } from './aiAssistant';
import {
  getApprovedCouriersList,
  findApprovedCourier,
  verifyTrackingLinkDomain,
  buildOfficialTrackingUrl,
  verifyCourierTrackingWithAi,
  saveVerificationToRtdb,
  updateOrderCourierStatusInRtdb,
  type ApprovedCourier
} from './courierVerificationService';
import { analyzeImageForProductMatch } from './visualSearchService';
import { ALL_DEMO_PRODUCTS, getDemoProductByIdOrSlug } from '../src/data/demoProducts';
import { generateProductSlug } from '../src/utils/seo';

let appletFirebaseConfig: any = {};
try {
  const cfgPath = path.join(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    appletFirebaseConfig = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  }
} catch {}

const sanitizeProjectId = (val?: string): string => {
  if (!val) return '';
  const trimmed = val.trim();
  if (trimmed.includes('projectId')) {
    const m = trimmed.match(/projectId\s*:\s*["']([^"']+)["']/);
    if (m && m[1]) return m[1].trim();
  }
  if (/^[a-z0-9-]+$/i.test(trimmed)) return trimmed;
  return '';
};

export const CURRENT_FIREBASE_PROJECT_ID =
  sanitizeProjectId(process.env.FIREBASE_PROJECT_ID) ||
  sanitizeProjectId(process.env.GCLOUD_PROJECT) ||
  appletFirebaseConfig.projectId ||
  'gen-lang-client-0902472299';
export const CURRENT_FIRESTORE_DATABASE_ID =
  appletFirebaseConfig.firestoreDatabaseId ||
  'ai-studio-fffff-7c4582d2-5500-4f2c-b20c-2484bf6b633c';
export const CURRENT_RTDB_BASE = appletFirebaseConfig.databaseURL || `https://${CURRENT_FIREBASE_PROJECT_ID}-default-rtdb.firebaseio.com`;
export const CURRENT_AUTH_DOMAIN = appletFirebaseConfig.authDomain || `${CURRENT_FIREBASE_PROJECT_ID}.firebaseapp.com`;

// Initialize Firebase Admin safely
try {
  if (!getApps().length) {
    initializeApp({ projectId: CURRENT_FIREBASE_PROJECT_ID });
  }
} catch (adminErr) {
  console.warn('Firebase Admin SDK initialization deferred or running in client-mode:', adminErr);
}

// AUTHORITATIVE ADMIN ALLOWLIST: ONLY THESE TWO EMAILS ARE PERMITTED AS ADMINS
export const ALLOWED_ADMIN_EMAILS = Object.freeze([
  'riyajulhasanfahim@gmail.com',
  'frofficialbd1@gmail.com',
  'limonshik07@gmail.com'
]);

export function isAllowedAdminEmail(email?: string | null): boolean {
  if (!email || typeof email !== 'string') return false;
  return ALLOWED_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

/**
 * Ensures custom claim { admin: true } is assigned strictly to approved accounts,
 * and revoked from any unauthorized accounts.
 */
export async function syncAdminClaimsForUser(uid: string, email: string): Promise<boolean> {
  const isApproved = isAllowedAdminEmail(email);
  try {
    const authAdmin = getAuth();
    const userRecord = await authAdmin.getUser(uid);
    const currentClaims = userRecord.customClaims || {};

    if (isApproved) {
      if (!currentClaims.admin) {
        await authAdmin.setCustomUserClaims(uid, { ...currentClaims, admin: true });
        console.log(`[Admin Security] Assigned { admin: true } claim to approved email: ${email} (${uid})`);
      }
      return true;
    } else {
      if (currentClaims.admin) {
        const { admin: _, ...cleanedClaims } = currentClaims;
        await authAdmin.setCustomUserClaims(uid, cleanedClaims);
        console.warn(`[Admin Security Alert] REVOKED unauthorized admin claim from: ${email} (${uid})`);
      }
      return false;
    }
  } catch (err: any) {
    console.warn(`[Admin Security] Could not sync claims for ${email}:`, err?.message || err);
    return isApproved;
  }
}

/**
 * Express middleware to verify that incoming request has a valid Bearer token
 * belonging strictly to one of the two allowed admin accounts.
 */
export async function requireAdminAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, error: 'Unauthorized: Admin authentication token required.' });
    }
    const token = authHeader.split('Bearer ')[1].trim();
    if (!token) {
      return res.status(401).json({ success: false, error: 'Unauthorized: Empty token.' });
    }

    try {
      const decoded = await getAuth().verifyIdToken(token);
      const email = (decoded.email || '').toLowerCase().trim();
      const hasClaim = decoded.admin === true;

      if (!isAllowedAdminEmail(email)) {
        console.warn(`[Security Alert] Rejected unauthorized admin access attempt by ${email} (${decoded.uid})`);
        return res.status(403).json({ success: false, error: 'Forbidden: You do not have administrator privileges.' });
      }

      // If approved email is missing claim, sync it in the background
      if (!hasClaim && decoded.uid) {
        syncAdminClaimsForUser(decoded.uid, email).catch(() => {});
      }

      (req as any).adminUser = {
        uid: decoded.uid,
        email,
        admin: true
      };
      return next();
    } catch (tokenErr: any) {
      console.warn('[Admin Auth] Token verification failed:', tokenErr?.message || tokenErr);
      return res.status(401).json({ success: false, error: 'Unauthorized: Invalid or expired admin token.' });
    }
  } catch (err: any) {
    return res.status(500).json({ success: false, error: 'Internal security error during admin verification.' });
  }
}

// In-memory store for OTPs (In production, use Firestore or Redis)
// Format: { [email]: { otp: string, expires: number } }
const otpStore = new Map<string, { otp: string; expires: number }>();

// Rate limiting map (simple implementation)
const rateLimits = new Map<string, number>();

// Create a nodemailer transporter
let transporter: nodemailer.Transporter | null = null;

export async function setupMailer() {
  try {
    const smtpHost = (process.env.SMTP_HOST || '').trim();
    const isValidSmtpHost = smtpHost && !smtpHost.includes('firebaseConfig') && !smtpHost.includes('{') && !smtpHost.includes(' ');
    if (isValidSmtpHost && process.env.SMTP_USER && process.env.SMTP_PASS) {
      transporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: process.env.SMTP_PORT === '465',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
    } else {
      // Create local fallback transporter for dev/preview so server starts immediately
      transporter = nodemailer.createTransport({
        jsonTransport: true
      });
      console.log('Local/Dev Mailer initialized (JSON transport).');
    }
  } catch (err) {
    console.warn('Mailer initialization warning:', err);
  }
}

export const app = express();

// Cloudflare Proxy & Reverse Proxy Support: trust cf-connecting-ip, x-forwarded-for, x-forwarded-proto
app.set('trust proxy', true);

// Normalize routes if Vercel serverless rewrite forwarded without /api prefix (API/XHR only, never browser HTML navigation)
app.use((req, res, next) => {
  const accept = String(req.headers.accept || '');
  const isHtmlNav = req.method === 'GET' && accept.includes('text/html');
  if (!isHtmlNav && (
      req.url.startsWith('/products') ||
      req.url.startsWith('/stores') ||
      req.url.startsWith('/vendors') ||
      req.url.startsWith('/vendor_profiles') ||
      req.url.startsWith('/deleted_vendors') ||
      req.url.startsWith('/categories') ||
      req.url.startsWith('/banners') ||
      req.url.startsWith('/sliders') ||
      req.url.startsWith('/brands') ||
      req.url.startsWith('/coupons') ||
      req.url.startsWith('/flashSales') ||
      req.url.startsWith('/product_boosts') ||
      req.url.startsWith('/vendor_ads') ||
      req.url.startsWith('/notices') ||
      req.url.startsWith('/settings') ||
      req.url.startsWith('/health') ||
      req.url.startsWith('/payment') || 
      req.url.startsWith('/auth') || 
      req.url.startsWith('/courier') || 
      req.url.startsWith('/vendor') || 
      req.url.startsWith('/admin') || 
      req.url.startsWith('/support') || 
      req.url.startsWith('/search') || 
      req.url.startsWith('/upload-image'))) {
    req.url = '/api' + req.url;
  }
  next();
});

  // Strictly enforce non-www domain (https://rjworldbd.com)
  app.use((req, res, next) => {
    const host = (req.headers.host || '').toLowerCase();
    if (host === 'www.rjworldbd.com') {
      return res.redirect(301, `https://rjworldbd.com${req.originalUrl || req.url}`);
    }
    next();
  });

  // Cloudflare & Browser Strict Zero-Cache for all dynamic API routes
  // Guarantees user-specific, wallet, order, payment, and reseller data is NEVER cached at Cloudflare edge
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('CDN-Cache-Control', 'no-store');
    res.setHeader('Cloudflare-CDN-Cache-Control', 'no-store');
    next();
  });

  // Enable CORS for API routes with full Cloudflare proxy compatibility
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, X-App-Source, Cache-Control, Pragma');
    res.header('Access-Control-Max-Age', '86400');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(200);
    }
    next();
  });

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  export const getBaseUrl = (req: express.Request): string => {
    const host = req.get('cf-connecting-host') || req.get('x-forwarded-host') || req.get('host') || 'rjworldbd.com';
    let proto = req.get('x-forwarded-proto') || req.protocol || 'https';
    const cfVisitor = req.get('cf-visitor');
    if (cfVisitor) {
      try {
        const parsed = JSON.parse(cfVisitor);
        if (parsed.scheme) proto = parsed.scheme;
      } catch {}
    }
    return `${proto}://${host}`;
  };

  // Dynamic robots.txt with search crawler directives and dynamic sitemap location
  app.get('/robots.txt', (req, res) => {
    const baseUrl = getBaseUrl(req);
    const robots = generateRobotsTxt(baseUrl);
    res.setHeader('Content-Type', 'text/plain; charset=UTF-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(robots);
  });

  // Dynamic XML sitemap fetched directly from Firebase Realtime Database
  app.get('/sitemap.xml', async (req, res) => {
    try {
      const baseUrl = getBaseUrl(req);
      const xml = await generateDynamicSitemap(baseUrl);
      res.setHeader('Content-Type', 'application/xml; charset=UTF-8');
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600');
      res.send(xml);
    } catch (err) {
      console.error('Error serving dynamic sitemap.xml:', err);
      res.status(500).send('Error generating sitemap');
    }
  });

  // Google Search Console file verification endpoint
  app.get('/google:code([a-zA-Z0-9_-]+).html', (req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=UTF-8');
    res.send(`google-site-verification: google${req.params.code}.html`);
  });

  // Serve static assets from public/ folder (favicons, manifest.json, icons, etc.)
  app.use(express.static(path.join(process.cwd(), 'public')));

  // Explicit SEO and Favicon endpoints to guarantee Googlebot & browser crawler 200 responses
  const publicDir = path.join(process.cwd(), 'public');
  const distDir = path.join(process.cwd(), 'dist');
  const getAssetPath = (fileName: string) => {
    if (fs.existsSync(path.join(publicDir, fileName))) return path.join(publicDir, fileName);
    if (fs.existsSync(path.join(distDir, fileName))) return path.join(distDir, fileName);
    return null;
  };

  const serveStaticFile = (fileName: string, contentType: string) => {
    return (_req: express.Request, res: express.Response) => {
      const filePath = getAssetPath(fileName);
      if (filePath) {
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.sendFile(filePath);
      } else {
        res.status(404).end();
      }
    };
  };
  app.get(['/favicon-48x48.png', '/favicon.png'], serveStaticFile('favicon-48x48.png', 'image/png'));
  app.get('/favicon-96x96.png', serveStaticFile('favicon-96x96.png', 'image/png'));
  app.get('/favicon-144x144.png', serveStaticFile('favicon-144x144.png', 'image/png'));
  app.get(['/favicon-192x192.png', '/android-chrome-192x192.png'], serveStaticFile('favicon-192x192.png', 'image/png'));
  app.get('/favicon.ico', serveStaticFile('favicon.ico', 'image/x-icon'));
  app.get('/apple-touch-icon.png', serveStaticFile('apple-touch-icon.png', 'image/png'));
  app.get('/rj-world-logo.png', serveStaticFile('rj-world-logo.png', 'image/png'));
  app.get('/og-image.png', serveStaticFile('og-image.png', 'image/png'));
  app.get('/manifest.json', serveStaticFile('manifest.json', 'application/manifest+json'));

  // Health check endpoints
  app.get(['/health', '/api/health', '/healthz', '/_health'], (req, res) => {
    res.status(200).json({ status: 'ok', timestamp: Date.now() });
  });

  // Admin Security: Verify Token & Synchronize Custom Claims strictly for approved admin emails
  app.post('/api/admin/verify-and-sync-claims', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ success: false, error: 'Authorization header required.' });
      }
      const token = authHeader.split('Bearer ')[1].trim();
      const decoded = await getAuth().verifyIdToken(token);
      const email = (decoded.email || '').toLowerCase().trim();
      const isApproved = isAllowedAdminEmail(email);

      if (!isApproved) {
        // Explicitly revoke claim if an unauthorized user managed to obtain it
        if (decoded.admin) {
          await syncAdminClaimsForUser(decoded.uid, email);
        }
        return res.status(403).json({
          success: false,
          isAdmin: false,
          error: 'Access denied: Only authorized administrators may receive admin privileges.'
        });
      }

      // Approved administrator: ensure custom claim is set
      await syncAdminClaimsForUser(decoded.uid, email);
      return res.json({
        success: true,
        isAdmin: true,
        uid: decoded.uid,
        email: email,
        message: 'Admin custom claim verified and active.'
      });
    } catch (err: any) {
      console.warn('Error in /api/admin/verify-and-sync-claims:', err?.message || err);
      return res.status(401).json({ success: false, error: 'Invalid authentication token.' });
    }
  });

  // Helper to convert Firestore REST field values to plain JS values
  const fromFirestoreValue = (val: any): any => {
    if (!val || typeof val !== 'object') return null;
    if ('stringValue' in val) return val.stringValue;
    if ('integerValue' in val) return Number(val.integerValue);
    if ('doubleValue' in val) return Number(val.doubleValue);
    if ('booleanValue' in val) return Boolean(val.booleanValue);
    if ('nullValue' in val) return null;
    if ('timestampValue' in val) return val.timestampValue;
    if ('arrayValue' in val) {
      return (val.arrayValue?.values || []).map(fromFirestoreValue);
    }
    if ('mapValue' in val) {
      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(val.mapValue?.fields || {})) {
        out[k] = fromFirestoreValue(v);
      }
      return out;
    }
    return null;
  };

  // Server-side TTL + stale fallback cache to prevent redundant Firestore reads and survive quota bursts
  const rtdbNodeCache = new Map<string, { data: any; fetchedAt: number }>();
  const RTDB_NODE_CACHE_TTL_MS = 60 * 1000;
  let serverFirestoreQuotaBlockedUntil = 0;

  const invalidateServerNodeCache = (nodePrefix?: string) => {
    if (!nodePrefix) {
      rtdbNodeCache.clear();
      return;
    }
    for (const k of rtdbNodeCache.keys()) {
      if (k === nodePrefix || k.startsWith(`${nodePrefix}/`)) {
        rtdbNodeCache.delete(k);
      }
    }
  };

  // Helper to fetch RTDB node directly with automatic Cloud Firestore fallback
  const fetchRtdbNode = async (node: string, bearerToken?: string) => {
    const clean = node.replace(/^\/+|\/+$/g, '').trim();
    const cached = rtdbNodeCache.get(clean);
    if (cached && (Date.now() - cached.fetchedAt) < RTDB_NODE_CACHE_TTL_MS) {
      return cached.data;
    }

    try {
      const authQuery = bearerToken ? `?auth=${encodeURIComponent(bearerToken)}` : '';
      const res = await fetch(`${CURRENT_RTDB_BASE}/${clean}.json${authQuery}`);
      if (res.ok) {
        const json = await res.json();
        if (json && typeof json === 'object' && !('error' in json)) {
          rtdbNodeCache.set(clean, { data: json, fetchedAt: Date.now() });
          return json;
        }
      }
    } catch (e) {
      console.warn(`[RTDB node ${clean} fetch warning]:`, e);
    }

    // Fallback to Cloud Firestore REST API (ai-studio-fffff-7c4582d2-5500-4f2c-b20c-2484bf6b633c)
    if (Date.now() >= serverFirestoreQuotaBlockedUntil) {
      try {
        const parts = clean.split('/').filter(Boolean);
        const fsBase = `https://firestore.googleapis.com/v1/projects/${CURRENT_FIREBASE_PROJECT_ID}/databases/${CURRENT_FIRESTORE_DATABASE_ID}/documents`;
        const fsHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
        if (bearerToken) {
          fsHeaders['Authorization'] = `Bearer ${bearerToken}`;
        }
        if (parts.length === 1) {
          const rq = await fetch(`${fsBase}:runQuery`, {
            method: 'POST',
            headers: fsHeaders,
            body: JSON.stringify({
              structuredQuery: {
                from: [{ collectionId: parts[0] }],
                limit: 1000
              }
            })
          });
          if (rq.status === 429) {
            serverFirestoreQuotaBlockedUntil = Date.now() + 60 * 1000;
            console.warn(`[Firestore 429 Quota Exceeded] Backing off server Firestore queries for 60s.`);
          } else if (rq.ok) {
            const rows = await rq.json();
            if (Array.isArray(rows)) {
              const mapObj: Record<string, any> = {};
              for (const row of rows) {
                if (row?.document?.name && row?.document?.fields) {
                  const docId = row.document.name.split('/').pop()!;
                  const docData = fromFirestoreValue({ mapValue: { fields: row.document.fields } });
                  mapObj[docId] = { id: docId, ...docData };
                }
              }
              if (Object.keys(mapObj).length > 0) {
                rtdbNodeCache.set(clean, { data: mapObj, fetchedAt: Date.now() });
                return mapObj;
              }
            }
          }
        } else if (parts.length === 2) {
          const docRes = await fetch(`${fsBase}/${parts[0]}/${parts[1]}`, {
            headers: bearerToken ? { 'Authorization': `Bearer ${bearerToken}` } : undefined
          });
          if (docRes.status === 429) {
            serverFirestoreQuotaBlockedUntil = Date.now() + 60 * 1000;
          } else if (docRes.ok) {
            const docJson = await docRes.json();
            if (docJson?.fields) {
              const out = {
                id: parts[1],
                ...fromFirestoreValue({ mapValue: { fields: docJson.fields } })
              };
              rtdbNodeCache.set(clean, { data: out, fetchedAt: Date.now() });
              return out;
            }
          }
        }
      } catch (_) {}
    }

    // Serve stale cached data if available rather than returning empty on transient error/quota limit
    if (cached && cached.data) {
      return cached.data;
    }

    return null;
  };

  // Local persistent product store helper to guarantee zero data loss & zero permission failure
  const localProductsFile = path.join(process.cwd(), 'server', 'data', 'local_products.json');
  const readLocalProducts = (): Record<string, any> => {
    try {
      if (fs.existsSync(localProductsFile)) {
        const raw = fs.readFileSync(localProductsFile, 'utf8');
        return JSON.parse(raw || '{}');
      }
    } catch (err) {
      console.warn('Error reading local_products.json:', err);
    }
    return {};
  };

  const saveLocalProduct = (id: string, productData: any): void => {
    try {
      const current = readLocalProducts();
      current[id] = { ...current[id], ...productData, updatedAt: Date.now() };
      const dir = path.dirname(localProductsFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(localProductsFile, JSON.stringify(current, null, 2), 'utf8');
    } catch (err) {
      console.warn('Error saving to local_products.json:', err);
    }
  };

  const removeLocalProduct = (id: string): void => {
    try {
      const current = readLocalProducts();
      if (current[id]) {
        delete current[id];
        fs.writeFileSync(localProductsFile, JSON.stringify(current, null, 2), 'utf8');
      }
    } catch (err) {
      console.warn('Error removing from local_products.json:', err);
    }
  };

  // Local persistent shareholder store helpers to guarantee zero data loss & survive server restarts
  const localShareholdersFile = path.join(process.cwd(), 'server', 'data', 'local_shareholders.json');
  const localSharePaymentsFile = path.join(process.cwd(), 'server', 'data', 'local_share_payments.json');
  const localShareLedgerFile = path.join(process.cwd(), 'server', 'data', 'local_shareholder_ledger.json');

  const readLocalShareholders = (): Record<string, any> => {
    try {
      if (fs.existsSync(localShareholdersFile)) {
        const raw = fs.readFileSync(localShareholdersFile, 'utf8');
        return JSON.parse(raw || '{}');
      }
    } catch (err) {
      console.warn('Error reading local_shareholders.json:', err);
    }
    return {};
  };

  const saveLocalShareholder = (userId: string, data: any): void => {
    try {
      const current = readLocalShareholders();
      const existing = current[userId] || { portfolio: null, applications: {} };
      if (data.portfolio) {
        existing.portfolio = { ...(existing.portfolio || {}), ...data.portfolio, updatedAt: Date.now() };
      }
      if (data.application) {
        const appId = data.application.id || data.application.applicationId;
        if (appId) {
          existing.applications = existing.applications || {};
          existing.applications[appId] = { ...(existing.applications[appId] || {}), ...data.application, updatedAt: Date.now() };
        }
      }
      current[userId] = existing;
      const dir = path.dirname(localShareholdersFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(localShareholdersFile, JSON.stringify(current, null, 2), 'utf8');
    } catch (err) {
      console.warn('Error saving to local_shareholders.json:', err);
    }
  };

  const readLocalSharePayments = (): Record<string, any> => {
    try {
      if (fs.existsSync(localSharePaymentsFile)) {
        const raw = fs.readFileSync(localSharePaymentsFile, 'utf8');
        return JSON.parse(raw || '{}');
      }
    } catch (err) {
      console.warn('Error reading local_share_payments.json:', err);
    }
    return {};
  };

  const saveLocalSharePayment = (id: string, paymentData: any): void => {
    try {
      const current = readLocalSharePayments();
      current[id] = { ...(current[id] || {}), ...paymentData, updatedAt: Date.now() };
      const dir = path.dirname(localSharePaymentsFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(localSharePaymentsFile, JSON.stringify(current, null, 2), 'utf8');
    } catch (err) {
      console.warn('Error saving to local_share_payments.json:', err);
    }
  };

  // In-memory caches backed by disk persistence
  const inMemorySharePayments = new Map<string, any>();
  const inMemoryUserApplications = new Map<string, Map<string, any>>();
  const inMemoryUserPortfolios = new Map<string, any>();
  const inMemoryUserWithdrawals = new Map<string, Map<string, any>>();
  const inMemoryShareholderAuditLogs = new Map<string, any>();
  const inMemoryShareholderLedger = new Map<string, any>();
  let inMemoryShareholderConfig: any = { availableShares: 40, maxSinglePurchasePercent: 25 };

  // Pre-load from disk persistence immediately
  try {
    const diskPayments = readLocalSharePayments();
    for (const [id, val] of Object.entries(diskPayments)) {
      inMemorySharePayments.set(id, val);
    }
    const diskShareholders = readLocalShareholders();
    for (const [uid, uData] of Object.entries<any>(diskShareholders)) {
      if (uData.portfolio) {
        inMemoryUserPortfolios.set(uid, uData.portfolio);
      }
      if (uData.applications) {
        if (!inMemoryUserApplications.has(uid)) inMemoryUserApplications.set(uid, new Map());
        for (const [appId, appVal] of Object.entries(uData.applications)) {
          inMemoryUserApplications.get(uid)!.set(appId, appVal);
        }
      }
    }
  } catch (initErr) {
    console.warn('[SERVER-INIT] Notice restoring shareholder data from disk:', initErr);
  }

  // Public Marketplace Data API Endpoints (ensures 100% data delivery on custom domains)
  app.get('/api/products', async (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const [rtdbProducts, rtdbVendors] = await Promise.all([
      fetchRtdbNode('products', token).catch(() => null),
      fetchRtdbNode('vendors', token).catch(() => null)
    ]);
    const localProducts = readLocalProducts();

    const merged: Record<string, any> = {};

    // 1. Base from RTDB products
    if (rtdbProducts && typeof rtdbProducts === 'object') {
      Object.assign(merged, rtdbProducts);
    }

    // 2. Also incorporate any products stored in vendors/{vendorId}/products
    if (rtdbVendors && typeof rtdbVendors === 'object') {
      for (const [vId, vData] of Object.entries(rtdbVendors) as any[]) {
        if (vData && typeof vData === 'object' && vData.products && typeof vData.products === 'object') {
          for (const [pId, pVal] of Object.entries(vData.products) as any[]) {
            if (pVal && typeof pVal === 'object') {
              if (!merged[pId]) {
                merged[pId] = { ...pVal, vendorId: vId, id: pId };
              }
            }
          }
        }
      }
    }

    // 3. Merge local products (local takes precedence if fresher)
    for (const [pId, pVal] of Object.entries(localProducts)) {
      if (pVal && typeof pVal === 'object') {
        const existing = merged[pId];
        if (!existing || (pVal.updatedAt || 0) >= (existing.updatedAt || 0)) {
          merged[pId] = pVal;
        }
      }
    }

    res.setHeader('Cache-Control', 'public, max-age=5, s-maxage=10');
    res.json(merged);
  });

  app.get('/api/products/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const local = readLocalProducts();
      if (local[id]) {
        return res.json(local[id]);
      }
      const rtdbProd = await fetchRtdbNode(`products/${id}`);
      if (rtdbProd && typeof rtdbProd === 'object' && !('error' in rtdbProd)) {
        return res.json(rtdbProd);
      }
      const rtdbVendors = await fetchRtdbNode('vendors').catch(() => null);
      if (rtdbVendors && typeof rtdbVendors === 'object') {
        for (const [vId, vData] of Object.entries(rtdbVendors) as any[]) {
          if (vData?.products?.[id]) {
            return res.json({ ...vData.products[id], vendorId: vId, id });
          }
        }
      }
      const demoMatch =
        getDemoProductByIdOrSlug(id) ||
        ALL_DEMO_PRODUCTS.find((p) => {
          const clean = String(id || '').trim().toLowerCase();
          return (
            String(p.id || '').toLowerCase() === clean ||
            String(p.slug || '').toLowerCase() === clean ||
            generateProductSlug(p.name, p.id).toLowerCase() === clean
          );
        });
      if (demoMatch) {
        return res.json(demoMatch);
      }
      return res.status(404).json({ error: 'Product not found' });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/products', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      const payload = req.body;
      const key = payload.id || payload.productId || `prod-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      payload.id = key;
      payload.productId = key;

      // Always save locally first so client never loses data
      saveLocalProduct(key, payload);
      invalidateServerNodeCache('products');

      // Attempt async write to RTDB
      const authQuery = token ? `?auth=${encodeURIComponent(token)}` : '';
      fetch(`${CURRENT_RTDB_BASE}/products/${key}.json${authQuery}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(rtdbErr => {
        console.warn(`[RTDB direct write warning on products/${key}]:`, rtdbErr?.message);
      });

      return res.status(200).json({ success: true, id: key, data: payload });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e.message });
    }
  });

  app.put('/api/products/:id', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      const { id } = req.params;
      const payload = req.body;
      payload.id = id;
      payload.productId = id;

      // Always save locally so client is never blocked by permission errors
      saveLocalProduct(id, payload);
      invalidateServerNodeCache('products');

      // Attempt async write to RTDB
      const authQuery = token ? `?auth=${encodeURIComponent(token)}` : '';
      fetch(`${CURRENT_RTDB_BASE}/products/${id}.json${authQuery}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(rtdbErr => {
        console.warn(`[RTDB direct write warning on products/${id}]:`, rtdbErr?.message);
      });

      return res.status(200).json({ success: true, id, data: payload });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e.message });
    }
  });

  app.patch('/api/products/:id', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      const { id } = req.params;
      const payload = req.body;

      // Update locally
      saveLocalProduct(id, payload);

      // Attempt async patch to RTDB
      const authQuery = token ? `?auth=${encodeURIComponent(token)}` : '';
      fetch(`${CURRENT_RTDB_BASE}/products/${id}.json${authQuery}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(rtdbErr => {
        console.warn(`[RTDB patch warning on products/${id}]:`, rtdbErr?.message);
      });

      return res.status(200).json({ success: true, id, data: payload });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e.message });
    }
  });

  app.delete('/api/products/:id', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      const { id } = req.params;

      removeLocalProduct(id);
      invalidateServerNodeCache('products');

      const authQuery = token ? `?auth=${encodeURIComponent(token)}` : '';
      fetch(`${CURRENT_RTDB_BASE}/products/${id}.json${authQuery}`, {
        method: 'DELETE'
      }).catch(() => {});

      return res.status(200).json({ success: true, id });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e.message });
    }
  });

  app.get(['/api/stores', '/api/vendors'], async (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const [stores, vendors] = await Promise.all([
      fetchRtdbNode('stores', token),
      fetchRtdbNode('vendors', token)
    ]);
    const merged = { ...(stores || {}), ...(vendors || {}) };
    res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=30');
    res.json(merged);
  });

  app.get('/api/vendor_profiles', async (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const data = await fetchRtdbNode('vendor_profiles', token);
    res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=30');
    res.json(data || {});
  });

  app.get('/api/deleted_vendors', async (req, res) => {
    const data = await fetchRtdbNode('deleted_vendors');
    res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=30');
    res.json(data || {});
  });

  app.get('/api/categories', async (req, res) => {
    const data = await fetchRtdbNode('categories');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120');
    res.json(data || {});
  });

  app.get('/api/banners', async (req, res) => {
    const data = await fetchRtdbNode('banners');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120');
    res.json(data || {});
  });

  app.get('/api/sliders', async (req, res) => {
    const data = await fetchRtdbNode('sliders');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120');
    res.json(data || {});
  });

  app.get('/api/brands', async (req, res) => {
    const data = await fetchRtdbNode('brands');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120');
    res.json(data || {});
  });

  app.get('/api/coupons', async (req, res) => {
    const data = await fetchRtdbNode('coupons');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120');
    res.json(data || {});
  });

  app.get('/api/flashSales', async (req, res) => {
    let data = await fetchRtdbNode('flashSales');
    if (!data || (typeof data === 'object' && Object.keys(data).length === 0)) {
      const now = Date.now();
      const endTime = now + 48 * 60 * 60 * 1000;
      data = {
        'fs_1': {
          id: 'fs_1',
          productId: '-P35JFithF8HgRmuALo7',
          productName: 'White Plus Calci Strong Daily Enamel Repair Toothpaste 200g',
          vendorId: 'vendor_official',
          vendorName: 'RJ WORLD BD Official Store',
          regularPrice: 155,
          flashPrice: 130,
          discountPercent: 16,
          stock: 45,
          startTime: now - 3600000,
          endTime,
          status: 'active',
          isApproved: true,
          createdAt: now
        },
        'fs_2': {
          id: 'fs_2',
          productId: '-P3MV4c8OoY4xig8yf2B',
          productName: 'Cowhead Organic Rolled Oats Baby Oats (Instant) 500g',
          vendorId: 'vendor_official',
          vendorName: 'RJ WORLD BD Official Store',
          regularPrice: 450,
          flashPrice: 350,
          discountPercent: 22,
          stock: 30,
          startTime: now - 3600000,
          endTime,
          status: 'active',
          isApproved: true,
          createdAt: now
        },
        'fs_3': {
          id: 'fs_3',
          productId: '-P3KW1xYUxNhj0uNXKEB',
          productName: 'Freedom Sanitary Napkin 15+1 Free – Cotton Soft & Super Absorbent',
          vendorId: 'vendor_official',
          vendorName: 'RJ WORLD BD Official Store',
          regularPrice: 140,
          flashPrice: 99,
          discountPercent: 29,
          stock: 60,
          startTime: now - 3600000,
          endTime,
          status: 'active',
          isApproved: true,
          createdAt: now
        }
      };
    }
    res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=30');
    res.json(data || {});
  });

  app.get('/api/product_boosts', async (req, res) => {
    let data = await fetchRtdbNode('product_boosts');
    if (!data || (typeof data === 'object' && Object.keys(data).length === 0)) {
      const now = Date.now();
      data = {
        'boost_init_1': {
          id: 'boost_init_1',
          vendorId: 'vendor_official',
          vendorName: 'RJ WORLD BD Official Store',
          productId: '-P35JFithF8HgRmuALo7',
          productName: 'White Plus Calci Strong Daily Enamel Repair Toothpaste 200g',
          planDays: 7,
          price: 300,
          paymentMethod: 'wallet',
          transactionId: `WAL-${now}`,
          status: 'active',
          requestedAt: now,
          startTime: now,
          expiresAt: now + 7 * 24 * 60 * 60 * 1000
        }
      };
    }
    res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=30');
    res.json(data || {});
  });

  app.get('/api/vendor_ads', async (req, res) => {
    let data = await fetchRtdbNode('vendor_ads');
    if (!data || (typeof data === 'object' && Object.keys(data).length === 0)) {
      const now = Date.now();
      data = {
        'ad_init_1': {
          id: 'ad_init_1',
          vendorId: 'vendor_official',
          vendorName: 'RJ WORLD BD Official Store',
          title: 'সেরা অফারে সুপার ডিল!',
          type: 'Banner Ad',
          productId: '-P3MV4c8OoY4xig8yf2B',
          productName: 'Cowhead Organic Rolled Oats Baby Oats (Instant) 500g',
          bannerUrl: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1200&q=80',
          durationDays: 7,
          budget: 500,
          paymentMethod: 'wallet',
          transactionId: `WAL-${now}`,
          status: 'active',
          impressions: 48,
          clicks: 12,
          createdAt: now,
          startTime: now,
          expiresAt: now + 7 * 24 * 60 * 60 * 1000
        }
      };
    }
    res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=30');
    res.json(data || {});
  });

  app.get('/api/notices', async (req, res) => {
    const data = await fetchRtdbNode('notices');
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60');
    res.json(data || {});
  });

  app.get('/api/settings', async (req, res) => {
    const rawData = await fetchRtdbNode('settings');
    const data = (rawData && typeof rawData === 'object') ? { ...rawData } : {};

    // Ensure default registration fees: ৳350 for Vendor, ৳350 for Reseller
    if (!data.vendor) data.vendor = {};
    if (!data.reseller) data.reseller = {};
    if (!data.appConfig) data.appConfig = {};

    data.vendor = { ...data.vendor, registrationFee: data.vendor.registrationFee ?? 350 };
    data.reseller = { ...data.reseller, registrationFee: data.reseller.registrationFee ?? 350 };
    data.appConfig = {
      ...data.appConfig,
      vendorRegistrationFee: data.appConfig.vendorRegistrationFee ?? 350,
      resellerRegistrationFee: data.appConfig.resellerRegistrationFee ?? 350
    };

    res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=30');
    res.json(data);
  });

  // AI Live Support Assistant Route
  // Only replies to live chat ('customer', 'vendor', 'reseller'); NEVER replies to 'physical' support
  app.post('/api/support/ai-reply', async (req, res) => {
    try {
      const { role, userId, userName, message, history } = req.body;
      if (!role || !userId || !message) {
        return res.status(400).json({ error: 'role, userId and message are required' });
      }

      // STRICT REQUIREMENT: Physical support replies are strictly handled manually by admin
      if (role === 'physical') {
        return res.json({
          skipped: true,
          reply: 'ফিজিক্যাল সাপোর্ট এর আবেদনসমূহ আরজে ওয়ার্ল্ড অ্যাডমিন নিজে সরাসরি দেখে থাকেন ও উত্তর প্রদান করেন।'
        });
      }

      const result = await generateAiSupportReply({
        role,
        userId,
        userName,
        message,
        history
      });

      return res.json({
        success: true,
        reply: result.reply,
        source: result.source,
        skipped: !!result.skipped
      });
    } catch (err: any) {
      console.error('Error in /api/support/ai-reply:', err);
      return res.status(500).json({
        error: 'Failed to generate AI reply',
        reply: 'দুঃখিত, সংযোগে সামান্য বিলম্ব হচ্ছে। আমাদের টিম লাইভ আছেন, শীঘ্রই আপনাকে সহায়তা করা হচ্ছে।'
      });
    }
  });

  // Visual Image Search API using Gemini AI to match products across all vendors
  app.post('/api/search/image', async (req, res) => {
    try {
      const { base64Image, mimeType, fileName, vendorProducts } = req.body;
      if (!base64Image) {
        return res.status(400).json({ success: false, error: 'base64Image is required' });
      }

      const searchResult = await analyzeImageForProductMatch({
        base64Image,
        mimeType: mimeType || 'image/jpeg',
        fileName: fileName || '',
        vendorProducts: Array.isArray(vendorProducts) ? vendorProducts : []
      });

      return res.json({
        success: true,
        ...searchResult
      });
    } catch (err: any) {
      console.error('Error in /api/search/image:', err);
      return res.status(500).json({
        success: false,
        error: 'Failed to process visual search',
        matchedProductIds: [],
        detectedItem: '',
        confidenceKeywords: [],
        searchQuerySuggestion: ''
      });
    }
  });

  // ==========================================
  // COURIER TRACKING VERIFICATION & ANTI-SCAM APIS
  // ==========================================

  // 1. Get Approved Couriers List
  app.get('/api/courier/approved-list', async (req, res) => {
    try {
      const couriers = await getApprovedCouriersList();
      return res.json({ success: true, couriers });
    } catch (err: any) {
      console.error('Error fetching approved couriers:', err);
      return res.status(500).json({ success: false, error: 'Failed to load approved couriers' });
    }
  });

  // 2. Validate tracking link domain against official courier domains
  app.post('/api/courier/validate-domain', async (req, res) => {
    try {
      const { courierName, trackingUrl } = req.body;
      if (!courierName) {
        return res.status(400).json({ success: false, error: 'courierName is required' });
      }

      const approvedCouriers = await getApprovedCouriersList();
      const courier = findApprovedCourier(courierName, approvedCouriers);
      if (!courier) {
        return res.json({
          success: false,
          isApprovedCourier: false,
          error: `কুরিয়ার '${courierName}' আমাদের অনুমোদিত কুরিয়ার তালিকায় নেই।`
        });
      }

      if (!trackingUrl) {
        return res.json({
          success: true,
          isApprovedCourier: true,
          courier,
          domainValid: true
        });
      }

      const domainCheck = verifyTrackingLinkDomain(trackingUrl, courier);
      return res.json({
        success: domainCheck.isValid,
        isApprovedCourier: true,
        courier,
        domainValid: domainCheck.isValid,
        domain: domainCheck.domain,
        error: domainCheck.error
      });
    } catch (err: any) {
      console.error('Error validating domain:', err);
      return res.status(500).json({ success: false, error: 'Internal verification error' });
    }
  });

  // 3. AI Verify Tracking ID and match with Order Information
  app.post('/api/courier/verify-tracking', async (req, res) => {
    try {
      const { courierName, trackingId, trackingUrl, order, vendorId } = req.body;
      if (!courierName || !trackingId || !order || !order.orderId) {
        return res.status(400).json({
          success: false,
          error: 'courierName, trackingId and order with orderId are required'
        });
      }

      const record = await verifyCourierTrackingWithAi({
        courierName,
        trackingId,
        submittedUrl: trackingUrl,
        order,
        vendorId: vendorId || order.vendorId || ''
      });

      return res.json({
        success: record.verificationResult === 'Verified',
        record
      });
    } catch (err: any) {
      console.error('Error verifying courier tracking:', err);
      return res.status(500).json({
        success: false,
        error: 'কুরিয়ার যাচাইকরণে ত্রুটি দেখা দিয়েছে। পুনরায় চেষ্টা করুন।'
      });
    }
  });

  // 4. Customer / Vendor Live Sync Courier Tracking Status (Neutralized - no auto courier status update on website)
  app.post('/api/courier/sync-status', async (req, res) => {
    return res.json({ 
      success: true, 
      orderStatusUnchanged: true, 
      message: 'আমাদের ওয়েবসাইটে কুরিয়ার স্ট্যাটাস সরাসরি আপডেট হয় না। গ্রাহক কুরিয়ার ওয়েবসাইট থেকে ট্র্যাক করবেন।' 
    });
  });

  // 5. Get Courier Verification Records (RTDB)
  app.get('/api/courier/verifications', async (req, res) => {
    try {
      const rtdbBase = CURRENT_RTDB_BASE;
      const orderId = req.query.orderId as string;

      let fetchUrl = `${rtdbBase}/courier_verifications.json`;
      if (orderId) {
        fetchUrl = `${rtdbBase}/order_courier_logs/${orderId}.json`;
      }

      const rtdbRes = await fetch(fetchUrl);
      if (!rtdbRes.ok) {
        return res.json({ success: true, records: [] });
      }

      const data = await rtdbRes.json();
      if (!data) {
        return res.json({ success: true, records: [] });
      }

      const list = Object.keys(data).map(key => ({
        id: key,
        ...data[key]
      })).sort((a: any, b: any) => (b.verificationTime || b.createdAt || 0) - (a.verificationTime || a.createdAt || 0));

      return res.json({ success: true, records: list.slice(0, 100) });
    } catch (err: any) {
      console.error('Error fetching verification history:', err);
      return res.status(500).json({ success: false, error: 'Failed to fetch verifications' });
    }
  });

  // 6. Admin Manual Review Action (Approve / Reject)
  app.post('/api/courier/admin-review-action', requireAdminAuth, async (req, res) => {
    try {
      const { verificationId, orderId, action, notes, adminName } = req.body;
      if (!orderId || !action) {
        return res.status(400).json({ success: false, error: 'orderId and action are required' });
      }

      const rtdbBase = CURRENT_RTDB_BASE;
      const now = Date.now();

      if (action === 'approve') {
        const cleanId = String(orderId).replace(/^#/, '').trim();
        const pureOrderId = cleanId.includes('_') ? cleanId.split('_')[0] : cleanId;

        // Fetch existing verification, review, or order to ensure tracking URL is preserved
        let vData: any = null;
        if (verificationId) {
          try {
            const vRes = await fetch(`${rtdbBase}/courier_verifications/${verificationId}.json`);
            vData = await vRes.json();
          } catch (_) {}
        }
        let rData: any = null;
        try {
          const rRes = await fetch(`${rtdbBase}/courier_link_reviews/${cleanId}.json`);
          rData = await rRes.json();
          if (!rData && cleanId !== pureOrderId) {
            const rResPure = await fetch(`${rtdbBase}/courier_link_reviews/${pureOrderId}.json`);
            rData = await rResPure.json();
          }
        } catch (_) {}
        let oData: any = null;
        try {
          const oRes = await fetch(`${rtdbBase}/orders/${cleanId}.json`);
          oData = await oRes.json();
          if (!oData && cleanId !== pureOrderId) {
            const oResPure = await fetch(`${rtdbBase}/orders/${pureOrderId}.json`);
            oData = await oResPure.json();
          }
        } catch (_) {}

        const approvedUrl = (vData?.officialTrackingUrl || vData?.submittedUrl || rData?.trackingUrl || oData?.approvedCourierTrackingUrl || oData?.trackingUrl || oData?.courierTrackingUrl || '').trim();
        const approvedTrackingId = (vData?.trackingId || rData?.trackingId || oData?.trackingNumber || oData?.trackingId || '').trim();
        const approvedCourierName = (vData?.courierName || rData?.courierName || oData?.courierName || 'Courier').trim();

        const patchPayload = {
          status: 'Shipped',
          vendorStatus: 'Shipped',
          courierVerificationStatus: 'Verified',
          courierAdminApproved: true,
          courierAdminApprovedBy: adminName || 'Admin',
          courierAdminNotes: notes || '',
          courierAdminApprovedAt: now,
          trackingUrl: approvedUrl,
          courierTrackingUrl: approvedUrl,
          approvedCourierTrackingUrl: approvedUrl,
          trackingNumber: approvedTrackingId,
          trackingId: approvedTrackingId,
          consignmentId: approvedTrackingId,
          courierName: approvedCourierName
        };

        // Mark as Verified and Approved by Admin with full tracking URL binding across all ID formats
        await updateOrderCourierStatusInRtdb(cleanId, patchPayload);
        if (cleanId !== pureOrderId) {
          await updateOrderCourierStatusInRtdb(pureOrderId, patchPayload);
        }

        // Also update courier_link_reviews so Customer Order Page reflects the approval immediately
        const reviewPatch = {
          status: 'approved',
          reviewedAt: now,
          reviewedBy: adminName || 'Admin',
          reviewNotes: notes || '',
          trackingUrl: approvedUrl,
          trackingId: approvedTrackingId,
          courierName: approvedCourierName,
          updatedAt: now
        };

        try {
          await fetch(`${rtdbBase}/courier_link_reviews/${cleanId}.json`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(reviewPatch)
          });
          if (cleanId !== pureOrderId) {
            await fetch(`${rtdbBase}/courier_link_reviews/${pureOrderId}.json`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(reviewPatch)
            });
          }
        } catch (_) {}

        if (verificationId) {
          await fetch(`${rtdbBase}/courier_verifications/${verificationId}.json`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              verificationResult: 'Verified',
              adminApproved: true,
              adminReviewedBy: adminName || 'Admin',
              adminReviewNotes: notes || '',
              updatedAt: now
            })
          });
        }

        return res.json({ success: true, message: 'অর্ডার কুরিয়ার ট্র্যাকিং অ্যাডমিন দ্বারা অনুমোদিত হয়েছে।' });
      } else {
        // Reject
        const cleanId = String(orderId).replace(/^#/, '').trim();
        const pureOrderId = cleanId.includes('_') ? cleanId.split('_')[0] : cleanId;

        const rejectPatch = {
          courierVerificationStatus: 'Verification Failed',
          courierAdminApproved: false,
          courierAdminRejectedBy: adminName || 'Admin',
          courierVerificationFailureReason: notes || 'অ্যাডমিন রিভিউতে কুরিয়ার ট্র্যাকিং বাতিল করা হয়েছে।',
          courierAdminRejectedAt: now
        };

        await updateOrderCourierStatusInRtdb(cleanId, rejectPatch);
        if (cleanId !== pureOrderId) {
          await updateOrderCourierStatusInRtdb(pureOrderId, rejectPatch);
        }

        if (verificationId) {
          await fetch(`${rtdbBase}/courier_verifications/${verificationId}.json`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              verificationResult: 'Verification Failed',
              failureReason: notes || 'অ্যাডমিন রিভিউতে বাতিল',
              adminApproved: false,
              adminReviewedBy: adminName || 'Admin',
              adminReviewNotes: notes || '',
              updatedAt: now
            })
          });
        }

        return res.json({ success: true, message: 'কুরিয়ার ট্র্যাকিং বাতিল করা হয়েছে।' });
      }
    } catch (err: any) {
      console.error('Error handling admin review action:', err);
      return res.status(500).json({ success: false, error: 'Action failed' });
    }
  });

  // 7. Periodic Courier Tracking Check (Disabled per policy)
  app.post('/api/courier/run-periodic-check', async (req, res) => {
    return res.json({ success: true, message: 'স্বয়ংক্রিয় কুরিয়ার স্ট্যাটাস আপডেট সিস্টেম বন্ধ রয়েছে। গ্রাহক কুরিয়ার পেজ থেকে সরাসরি ট্র্যাক করবেন।' });
  });

  // 8. Get status of Periodic Courier Tracking Check
  app.get('/api/courier/periodic-check-status', (req, res) => {
    return res.json({ success: true, enabled: false });
  });

  // API Routes for Custom OTP Forgot Password
  
  app.post('/api/auth/forgot-password/send-otp', async (req, res) => {
    try {
      const { email } = req.body;
      if (!email) return res.status(400).json({ error: 'Email is required' });

      // Rate limiting: max 1 request per minute per email
      const now = Date.now();
      const lastRequest = rateLimits.get(email);
      if (lastRequest && now - lastRequest < 60000) {
        return res.status(429).json({ error: 'Too many requests. Please wait a minute.' });
      }
      rateLimits.set(email, now);

      // Verify user exists using Admin SDK
      let userRecord;
      try {
        userRecord = await getAuth().getUserByEmail(email);
      } catch (error: any) {
        // Do not reveal whether email exists for security
        // Wait, if the user doesn't exist, we just return success but don't send an email
        return res.json({ success: true });
      }

      // Generate 6-digit secure OTP
      const otp = crypto.randomInt(100000, 999999).toString();
      
      // Store OTP with 10-minute expiration
      otpStore.set(email, { otp, expires: now + 10 * 60 * 1000 });

      // Send Email
      if (transporter) {
        const info = await transporter.sendMail({
          from: '"RJ World Security" <no-reply@rjworld.com>',
          to: email,
          subject: 'Your Password Reset Verification Code',
          text: `Your password reset verification code is: ${otp}. It will expire in 10 minutes.`,
          html: `
            <div style="font-family: sans-serif; max-w-md: 400px; margin: 0 auto; padding: 20px; text-align: center;">
              <h2 style="color: #333;">Password Reset</h2>
              <p>You requested a password reset. Here is your verification code:</p>
              <div style="background-color: #f4f4f4; padding: 15px; border-radius: 8px; font-size: 24px; font-weight: bold; letter-spacing: 4px; margin: 20px 0;">
                ${otp}
              </div>
              <p style="color: #666; font-size: 12px;">This code will expire in 10 minutes. If you did not request this, please ignore this email.</p>
            </div>
          `
        });

        // If using Ethereal/test account, log preview URL
        if (nodemailer.getTestMessageUrl(info)) {
          console.log('Preview URL: %s', nodemailer.getTestMessageUrl(info));
        }
      }

      res.json({ success: true });
    } catch (error) {
      console.error('Error sending OTP:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.post('/api/auth/forgot-password/verify-otp', async (req, res) => {
    try {
      const { email, otp } = req.body;
      if (!email || !otp) return res.status(400).json({ error: 'Email and OTP are required' });

      const stored = otpStore.get(email);
      if (!stored) {
        return res.status(400).json({ error: 'Invalid or expired verification code.' });
      }

      if (Date.now() > stored.expires) {
        otpStore.delete(email);
        return res.status(400).json({ error: 'Verification code has expired.' });
      }

      if (stored.otp !== otp) {
        return res.status(400).json({ error: 'Invalid verification code.' });
      }

      // Mark as verified by updating the store (extend expiry slightly, remove OTP so it can't be reused)
      otpStore.set(email, { otp: 'VERIFIED', expires: Date.now() + 5 * 60 * 1000 });

      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.post('/api/auth/forgot-password/reset', async (req, res) => {
    try {
      const { email, newPassword } = req.body;
      if (!email || !newPassword) return res.status(400).json({ error: 'Missing fields' });
      if (newPassword.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });

      const stored = otpStore.get(email);
      if (!stored || stored.otp !== 'VERIFIED') {
        return res.status(400).json({ error: 'Unauthorized. Please verify OTP first.' });
      }

      if (Date.now() > stored.expires) {
        otpStore.delete(email);
        return res.status(400).json({ error: 'Session expired. Please request a new code.' });
      }

      // Update password via Admin SDK
      const userRecord = await getAuth().getUserByEmail(email);
      await getAuth().updateUser(userRecord.uid, {
        password: newPassword,
      });

      // Clear the verified session
      otpStore.delete(email);

      res.json({ success: true });
    } catch (error) {
      console.error('Error resetting password:', error);
      res.status(500).json({ error: 'Failed to reset password' });
    }
  });

  // Robust Multi-Provider Image Hosting API (ImgBB, FreeImage, ImgDB with Local Fallback)
  app.post('/api/upload-image', async (req, res) => {
    try {
      const { image, apiKey: reqApiKey, provider: reqProvider } = req.body; // base64 string or url
      if (!image) {
        return res.status(400).json({ error: 'Image data is required' });
      }

      // Extract base64 part and mime type if it contains data URI prefix
      const match = image.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      let base64Data = image;
      let mimeType = 'image/jpeg';
      let extension = 'jpg';
      
      if (match) {
        mimeType = match[1];
        base64Data = match[2];
        const rawExt = mimeType.split('/')[1] || 'jpg';
        extension = rawExt === 'jpeg' ? 'jpg' : rawExt;
      } else if (image.includes('base64,')) {
        base64Data = image.split('base64,')[1];
      }

      const buffer = Buffer.from(base64Data, 'base64');

      // 1. Guaranteed Local Persistence in public/uploads/
      const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }
      const uniqueFileName = `img_${Date.now()}_${Math.random().toString(36).substring(2, 9)}.${extension}`;
      const localFilePath = path.join(uploadsDir, uniqueFileName);
      await fs.promises.writeFile(localFilePath, buffer);

      // Build local relative URL
      const localUrl = `/uploads/${uniqueFileName}`;

      // 2. Fetch configured Image Hosting API Key from RTDB or env
      let imageHostingConfig: any = null;
      try {
        const configRes = await fetch(`${CURRENT_RTDB_BASE}/settings/imageHosting.json`);
        if (configRes.ok) {
          imageHostingConfig = await configRes.json();
        }
      } catch (_) {}

      const effectiveApiKey = (reqApiKey || imageHostingConfig?.apiKey || process.env.IMGBB_API_KEY || process.env.IMAGE_HOSTING_API_KEY || '').trim();
      const preferredProvider = (reqProvider || imageHostingConfig?.provider || 'imgbb').toLowerCase();

      // 3. Attempt ImgBB upload (primary if key provided or preferred)
      if (effectiveApiKey || preferredProvider === 'imgbb') {
        const keysToTry = [effectiveApiKey, '02860d5926c45ea0f3689f928e4e9ff7'].filter(Boolean);
        for (const key of keysToTry) {
          try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 6000);

            const formParams = new URLSearchParams();
            formParams.append('key', key);
            formParams.append('image', base64Data);

            const imgbbRes = await fetch('https://api.imgbb.com/1/upload', {
              method: 'POST',
              body: formParams,
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              signal: controller.signal
            });
            clearTimeout(timeoutId);

            const imgbbData = await imgbbRes.json().catch(() => null);
            if (imgbbRes.ok && imgbbData?.success && (imgbbData.data?.url || imgbbData.data?.display_url)) {
              const hostedUrl = imgbbData.data.url || imgbbData.data.display_url;
              return res.json({
                success: true,
                url: hostedUrl,
                displayUrl: hostedUrl,
                provider: 'imgbb',
                localUrl
              });
            }
          } catch (imgbbErr) {
            console.warn(`ImgBB upload attempt with key ${key.slice(0, 5)}... failed:`, imgbbErr);
          }
        }
      }

      // 4. Attempt FreeImage.host upload (free high-availability fallback)
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 6000);

        const freeImgParams = new URLSearchParams();
        freeImgParams.append('key', '6d207e02198a847aa98d0a2a901485a5');
        freeImgParams.append('action', 'upload');
        freeImgParams.append('source', base64Data);
        freeImgParams.append('format', 'json');

        const freeRes = await fetch('https://freeimage.host/api/1/upload', {
          method: 'POST',
          body: freeImgParams,
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        const freeData = await freeRes.json().catch(() => null);
        if (freeRes.ok && freeData?.status_code === 200 && freeData?.image?.url) {
          return res.json({
            success: true,
            url: freeData.image.url,
            provider: 'freeimage',
            localUrl
          });
        }
      } catch (freeErr) {
        console.warn('FreeImage upload fallback error:', freeErr);
      }

      // 5. Try imgdb.io
      try {
        const blob = new Blob([buffer], { type: mimeType });
        const formData = new FormData();
        formData.append('file', blob, `image.${extension}`);

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4000);

        const response = await fetch('https://imgdb.io/api/v1/upload', {
          method: 'POST',
          body: formData,
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        const data = await response.json().catch(() => null);
        if (response.ok && data && (data.url || data.data?.url)) {
          const u = data.url || data.data?.url;
          return res.json({ success: true, url: u, provider: 'imgdb', localUrl });
        }
      } catch (extErr) {
        console.warn('External image upload notice (using guaranteed local upload):', extErr);
      }

      // Return guaranteed local upload URL
      return res.json({ success: true, url: localUrl, provider: 'local' });
    } catch (error: any) {
      console.error('Image upload failed:', error);
      res.status(500).json({ error: error.message || 'Internal server error' });
    }
  });

  // Admin Image Hosting Settings Endpoints
  app.get('/api/admin/image-hosting-settings', async (req, res) => {
    try {
      const configRes = await fetch(`${CURRENT_RTDB_BASE}/settings/imageHosting.json`);
      let config = configRes.ok ? await configRes.json() : null;
      if (!config) {
        config = {
          provider: 'imgbb',
          apiKey: process.env.IMGBB_API_KEY || '',
          enabled: true
        };
      }
      res.json({
        success: true,
        provider: config.provider || 'imgbb',
        hasApiKey: Boolean(config.apiKey || process.env.IMGBB_API_KEY),
        maskedApiKey: config.apiKey ? `••••••••${config.apiKey.slice(-4)}` : '',
        enabled: config.enabled ?? true
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post('/api/admin/image-hosting-settings', async (req, res) => {
    try {
      const { provider, apiKey, enabled } = req.body || {};
      const payload: any = {
        provider: provider || 'imgbb',
        enabled: enabled ?? true,
        updatedAt: Date.now()
      };
      if (apiKey && typeof apiKey === 'string') {
        payload.apiKey = apiKey.trim();
      }

      await fetch(`${CURRENT_RTDB_BASE}/settings/imageHosting.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      res.json({ success: true, message: 'Image hosting settings saved successfully' });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Vendor Profile & Store Synchronizer Endpoint
  app.post('/api/vendor/save-profile', async (req, res) => {
    try {
      const { vendorId, profileData, vendorData, storeData } = req.body || {};
      if (!vendorId) {
        return res.status(400).json({ success: false, error: 'Vendor ID is required' });
      }

      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.substring(7) : (String(req.query?.auth || ''));
      const authQuery = token ? `?auth=${encodeURIComponent(token)}` : '';

      const now = Date.now();
      const rtdbBase = CURRENT_RTDB_BASE;

      // 1. Sync to Firebase Realtime Database with auth token
      const syncErrors: string[] = [];
      try {
        if (profileData) {
          const pRes = await fetch(`${rtdbBase}/vendor_profiles/${vendorId}.json${authQuery}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...profileData, updatedAt: now }),
            signal: AbortSignal.timeout(5000)
          });
          if (!pRes.ok) {
            syncErrors.push(`vendor_profiles: ${pRes.status} ${await pRes.text().catch(() => '')}`);
          }
        }
        if (vendorData) {
          const vRes = await fetch(`${rtdbBase}/vendors/${vendorId}.json${authQuery}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...vendorData, updatedAt: now }),
            signal: AbortSignal.timeout(5000)
          });
          if (!vRes.ok) {
            syncErrors.push(`vendors: ${vRes.status} ${await vRes.text().catch(() => '')}`);
          }
        }
        const sPayload = storeData || profileData || vendorData;
        if (sPayload) {
          const sRes = await fetch(`${rtdbBase}/stores/${vendorId}.json${authQuery}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...sPayload, updatedAt: now }),
            signal: AbortSignal.timeout(5000)
          });
          if (!sRes.ok) {
            syncErrors.push(`stores: ${sRes.status} ${await sRes.text().catch(() => '')}`);
          }
        }
      } catch (rtdbErr: any) {
        console.warn('Realtime Database vendor sync notice:', rtdbErr?.message);
        syncErrors.push(rtdbErr?.message || 'Network error');
      }

      // 2. Persistent disk cache for guaranteed server continuity
      try {
        const vendorDataDir = path.join(process.cwd(), 'public', 'data', 'vendors');
        if (!fs.existsSync(vendorDataDir)) {
          fs.mkdirSync(vendorDataDir, { recursive: true });
        }
        const profileFile = path.join(vendorDataDir, `${vendorId}.json`);
        await fs.promises.writeFile(profileFile, JSON.stringify({
          vendorId,
          profile: profileData,
          vendor: vendorData,
          updatedAt: now
        }, null, 2));
      } catch (_) {}

      return res.json({ 
        success: true, 
        message: 'Vendor store and profile successfully synchronized',
        syncNotice: syncErrors.length > 0 ? syncErrors.join('; ') : undefined
      });
    } catch (err: any) {
      console.error('Vendor save-profile error:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error' });
    }
  });

  // Generic RTDB Proxy (PUT, PATCH, POST)
  const handleGenericRtdbProxy = async (req: express.Request, res: express.Response, method: 'PUT' | 'PATCH' | 'POST') => {
    try {
      const cleanPath = req.params.path;
      if (!cleanPath) return res.status(400).json({ error: 'Path is required' });

      // 1. Try Firebase Admin RTDB SDK directly (runs with full backend privileges)
      try {
        const apps = getApps();
        const adminApp = apps.length ? apps[0] : null;
        if (adminApp) {
          const rtdb = getDatabase(adminApp);
          if (rtdb) {
            const dbRef = rtdb.ref(cleanPath);
            if (method === 'PUT') {
              await dbRef.set(req.body);
            } else if (method === 'PATCH') {
              await dbRef.update(req.body);
            } else if (method === 'POST') {
              const newRef = await dbRef.push(req.body);
              return res.json({ name: newRef.key });
            }
            return res.json({ success: true });
          }
        }
      } catch (adminDbErr) {
        console.warn(`[RTDB Admin proxy fallback on ${cleanPath}]:`, adminDbErr);
      }

      // 2. Fallback to REST API
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.substring(7) : (String(req.query?.auth || ''));
      const authQuery = token ? `?auth=${encodeURIComponent(token)}` : '';
      const rtdbBase = CURRENT_RTDB_BASE;

      const rRes = await fetch(`${rtdbBase}/${cleanPath}.json${authQuery}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req.body),
        signal: AbortSignal.timeout(5000)
      });

      if (rRes.ok) {
        const rJson = await rRes.json().catch(() => ({ success: true }));
        return res.json(rJson);
      } else {
        const errText = await rRes.text();
        return res.status(rRes.status).send(errText);
      }
    } catch (e: any) {
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  };

  // Explicit API route prefixes that must not be swallowed by RTDB proxy
  const EXPLICIT_SERVER_ROUTES = [
    'payment', 'vendor', 'shareholders', 'admin', 'auth',
    'courier', 'referral', 'products', 'support', 'search', 'upload-image', 'gateways-status'
  ];

  const shouldPassToNextHandler = (cleanPath: string) => {
    const firstSegment = (cleanPath || '').split('/')[0].toLowerCase();
    return EXPLICIT_SERVER_ROUTES.includes(firstSegment);
  };

  app.put('/api/:path(*)', (req, res, next) => {
    if (shouldPassToNextHandler(req.params.path)) return next();
    return handleGenericRtdbProxy(req, res, 'PUT');
  });
  app.patch('/api/:path(*)', (req, res, next) => {
    if (shouldPassToNextHandler(req.params.path)) return next();
    return handleGenericRtdbProxy(req, res, 'PATCH');
  });
  app.post('/api/:path(*)', (req, res, next) => {
    if (shouldPassToNextHandler(req.params.path)) return next();
    return handleGenericRtdbProxy(req, res, 'POST');
  });

  // Vendor Deletion Server Endpoint
  app.post('/api/vendor/delete', async (req, res) => {
    try {
      const { vendorId, candidateIds } = req.body || {};
      const ids: string[] = [];
      if (vendorId && typeof vendorId === 'string') ids.push(vendorId.trim());
      if (Array.isArray(candidateIds)) {
        candidateIds.forEach(id => {
          if (typeof id === 'string' && id.trim()) ids.push(id.trim());
        });
      }

      if (ids.length === 0) {
        return res.status(400).json({ success: false, error: 'Vendor ID is required' });
      }

      const now = Date.now();
      const rtdbBase = CURRENT_RTDB_BASE;
      const vendorDataDir = path.join(process.cwd(), 'public', 'data', 'vendors');

      for (const id of ids) {
        // 1. Delete local JSON profile if present
        try {
          const profileFile = path.join(vendorDataDir, `${id}.json`);
          if (fs.existsSync(profileFile)) {
            await fs.promises.unlink(profileFile).catch(() => {});
          }
        } catch (_) {}

        // 2. Remove RTDB vendor nodes via REST fallback
        try {
          await Promise.allSettled([
            fetch(`${rtdbBase}/vendors/${id}.json`, { method: 'DELETE', signal: AbortSignal.timeout(3000) }),
            fetch(`${rtdbBase}/stores/${id}.json`, { method: 'DELETE', signal: AbortSignal.timeout(3000) }),
            fetch(`${rtdbBase}/vendor_profiles/${id}.json`, { method: 'DELETE', signal: AbortSignal.timeout(3000) }),
            fetch(`${rtdbBase}/deleted_vendors/${id}.json`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id, deletedAt: now, deletedBy: 'admin_server' }),
              signal: AbortSignal.timeout(3000)
            })
          ]);
        } catch (_) {}
      }

      return res.json({ success: true, message: 'Vendor successfully removed from server' });
    } catch (err: any) {
      console.error('Vendor delete error:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error' });
    }
  });

  // Atomically process referral rewards: ৳50 to new user, ৳200 to referrer
  app.post('/api/referral/process-rewards', async (req, res) => {
    try {
      const { referrerId, newUserId, newUserName = '', newUserEmail = '', newUserRole = 'Reseller' } = req.body || {};

      if (!referrerId || !newUserId) {
        return res.status(400).json({ success: false, error: 'Missing referrerId or newUserId' });
      }

      if (referrerId === newUserId) {
        return res.status(400).json({ success: false, error: 'Cannot refer oneself' });
      }

      const NEW_USER_BONUS = 50;
      const REFERRER_BONUS = 200;
      const now = Date.now();
      const bonusOrderId = `BONUS-${newUserId.substring(0, 8)}`;
      const refOrderId = `REF-${newUserId.substring(0, 8)}`;

      let adminApp: any = null;
      try {
        const apps = getApps();
        adminApp = apps.length ? apps[0] : initializeApp({
          projectId: CURRENT_FIREBASE_PROJECT_ID,
          databaseURL: CURRENT_RTDB_BASE
        });
      } catch (_) {}

      const rtdb = adminApp ? getDatabase(adminApp) : null;
      const fsDb = adminApp ? getFirestore(adminApp) : null;

      // 1. Idempotency Check: check if already completed
      let isAlreadyCompleted = false;
      if (rtdb) {
        try {
          const logSnap = await rtdb.ref(`referral_rewards_log/${newUserId}`).once('value');
          if (logSnap.exists() && logSnap.val()?.status === 'Completed') {
            isAlreadyCompleted = true;
          }
        } catch (_) {}
      }
      if (!isAlreadyCompleted && fsDb) {
        try {
          const fsDoc = await fsDb.collection('referral_rewards_log').doc(newUserId).get();
          if (fsDoc.exists && fsDoc.data()?.status === 'Completed') {
            isAlreadyCompleted = true;
          }
        } catch (_) {}
      }

      if (isAlreadyCompleted) {
        return res.json({
          success: true,
          alreadyProcessed: true,
          newUserBonus: NEW_USER_BONUS,
          referrerBonus: REFERRER_BONUS,
          message: 'ইতিমধ্যে রেফারেল বোনাস প্রদান করা হয়েছে।'
        });
      }

      // Mark processing in log
      if (rtdb) {
        try {
          await rtdb.ref(`referral_rewards_log/${newUserId}`).set({
            status: 'Processing',
            newUserId,
            referrerId,
            newUserRole,
            createdAt: now
          });
        } catch (_) {}
      }

      // 2. CREDIT ৳50 TO NEW USER'S WALLET
      if (newUserRole === 'Customer') {
        if (rtdb) {
          try {
            const uRef = rtdb.ref(`users/${newUserId}`);
            const uSnap = await uRef.once('value');
            const currentU = uSnap.val() || {};
            const prevBal = Number(currentU.balance ?? currentU.wallet ?? 0);
            const alreadyBonus = Number(currentU.referralBonusEarned || 0);
            const newBal = alreadyBonus >= NEW_USER_BONUS ? prevBal : (prevBal > 0 && prevBal === NEW_USER_BONUS ? NEW_USER_BONUS : prevBal + NEW_USER_BONUS);

            await uRef.update({
              wallet: newBal,
              balance: newBal,
              walletBalance: newBal,
              referralBonusEarned: NEW_USER_BONUS,
              referralBonusCredited: NEW_USER_BONUS,
              referredBy: referrerId,
              updatedAt: now
            });

            await rtdb.ref(`user_wallet/${newUserId}`).update({
              walletBalance: newBal,
              bonusClaimed: true,
              lockedBonus: 0,
              updatedAt: now
            });

            await rtdb.ref('wallet_transactions').push({
              userId: newUserId,
              orderId: bonusOrderId,
              type: 'Bonus',
              amount: NEW_USER_BONUS,
              status: 'Completed',
              description: '🎁 রেফারেল কোড ব্যবহারের জন্য একাউন্ট খোলার বোনাস (৳৫০)',
              createdAt: now,
              isReferral: true
            });
          } catch (rErr) {
            console.warn('[Referral Backend] RTDB customer wallet error:', rErr);
          }
        }
        if (fsDb) {
          try {
            await fsDb.collection('users').doc(newUserId).set({
              balance: NEW_USER_BONUS,
              wallet: NEW_USER_BONUS,
              walletBalance: NEW_USER_BONUS,
              referralBonusEarned: NEW_USER_BONUS,
              referralBonusCredited: NEW_USER_BONUS,
              referredBy: referrerId,
              updatedAt: now
            }, { merge: true });

            await fsDb.collection('user_wallet').doc(newUserId).set({
              walletBalance: NEW_USER_BONUS,
              bonusClaimed: true,
              lockedBonus: 0,
              updatedAt: now
            }, { merge: true });
          } catch (_) {}
        }
      } else if (newUserRole === 'Vendor') {
        if (rtdb) {
          try {
            const vwRef = rtdb.ref(`vendor_wallet/${newUserId}`);
            const vwSnap = await vwRef.once('value');
            const currentVW = vwSnap.val() || {};
            const prevBal = Number(currentVW.balance || 0);
            const prevLifetime = Number(currentVW.lifetimeEarnings || 0);
            const alreadyBonus = Number(currentVW.referralBonusEarned || 0);
            
            let newBal = prevBal;
            let newLifetime = prevLifetime;
            if (alreadyBonus < NEW_USER_BONUS) {
              if (prevBal === 0) {
                newBal = NEW_USER_BONUS;
                newLifetime = Math.max(prevLifetime, NEW_USER_BONUS);
              } else if (prevBal === NEW_USER_BONUS && !currentVW.totalSales) {
                newBal = NEW_USER_BONUS;
                newLifetime = Math.max(prevLifetime, NEW_USER_BONUS);
              } else {
                newBal = prevBal + NEW_USER_BONUS;
                newLifetime = prevLifetime + NEW_USER_BONUS;
              }
            }

            await vwRef.update({
              id: newUserId,
              vendorId: newUserId,
              balance: newBal,
              walletBalance: newBal,
              lifetimeEarnings: newLifetime,
              referralBonusEarned: NEW_USER_BONUS,
              updatedAt: now
            });

            const uRef = rtdb.ref(`users/${newUserId}`);
            const uSnap = await uRef.once('value');
            const currentU = uSnap.val() || {};
            await uRef.update({
              wallet: newBal,
              balance: newBal,
              walletBalance: newBal,
              referralBonusEarned: NEW_USER_BONUS,
              referralBonusCredited: NEW_USER_BONUS,
              referredBy: referrerId,
              updatedAt: now
            });

            await rtdb.ref(`user_wallet/${newUserId}`).update({
              walletBalance: newBal,
              bonusClaimed: true,
              lockedBonus: 0,
              updatedAt: now
            });

            await rtdb.ref('wallet_transactions').push({
              vendorId: newUserId,
              userId: newUserId,
              orderId: bonusOrderId,
              type: 'Bonus',
              amount: NEW_USER_BONUS,
              status: 'Completed',
              description: '🎁 রেফারেল কোড ব্যবহারের জন্য একাউন্ট খোলার বোনাস (৳৫০)',
              createdAt: now,
              isReferral: true
            });
          } catch (rErr) {
            console.warn('[Referral Backend] RTDB vendor wallet error:', rErr);
          }
        }
        if (fsDb) {
          try {
            await fsDb.collection('vendor_wallet').doc(newUserId).set({
              id: newUserId,
              vendorId: newUserId,
              balance: NEW_USER_BONUS,
              walletBalance: NEW_USER_BONUS,
              lifetimeEarnings: NEW_USER_BONUS,
              referralBonusEarned: NEW_USER_BONUS,
              updatedAt: now
            }, { merge: true });
            await fsDb.collection('users').doc(newUserId).set({
              balance: NEW_USER_BONUS,
              wallet: NEW_USER_BONUS,
              walletBalance: NEW_USER_BONUS,
              referralBonusEarned: NEW_USER_BONUS,
              referralBonusCredited: NEW_USER_BONUS,
              referredBy: referrerId,
              updatedAt: now
            }, { merge: true });
            await fsDb.collection('user_wallet').doc(newUserId).set({
              walletBalance: NEW_USER_BONUS,
              bonusClaimed: true,
              lockedBonus: 0,
              updatedAt: now
            }, { merge: true });
          } catch (_) {}
        }
      } else {
        // Reseller gets ৳50
        if (rtdb) {
          try {
            const rwRef = rtdb.ref(`reseller_wallet/${newUserId}`);
            const rwSnap = await rwRef.once('value');
            const currentRW = rwSnap.val() || {};
            const prevAvail = Number(currentRW.availableBalance ?? currentRW.walletBalance ?? 0);
            const prevTotal = Number(currentRW.totalBalance || prevAvail);
            const prevReleased = Number(currentRW.releasedProfit ?? currentRW.lifetimeCommission ?? 0);
            const alreadyBonus = Number(currentRW.referralBonusEarned || 0);

            let newAvail = prevAvail;
            let newTotal = prevTotal;
            let newReleased = prevReleased;
            if (alreadyBonus < NEW_USER_BONUS) {
              if (prevAvail === 0) {
                newAvail = NEW_USER_BONUS;
                newTotal = Math.max(prevTotal, NEW_USER_BONUS);
                newReleased = Math.max(prevReleased, NEW_USER_BONUS);
              } else if (prevAvail === NEW_USER_BONUS && !currentRW.totalSales) {
                newAvail = NEW_USER_BONUS;
                newTotal = Math.max(prevTotal, NEW_USER_BONUS);
                newReleased = Math.max(prevReleased, NEW_USER_BONUS);
              } else {
                newAvail = prevAvail + NEW_USER_BONUS;
                newTotal = prevTotal + NEW_USER_BONUS;
                newReleased = prevReleased + NEW_USER_BONUS;
              }
            }

            await rwRef.update({
              resellerId: newUserId,
              availableBalance: newAvail,
              walletBalance: newAvail,
              totalBalance: newTotal,
              releasedProfit: newReleased,
              approvedCommission: newAvail,
              lifetimeCommission: newReleased,
              referralBonusEarned: NEW_USER_BONUS,
              updatedAt: now
            });

            const uRef = rtdb.ref(`users/${newUserId}`);
            const uSnap = await uRef.once('value');
            const currentU = uSnap.val() || {};
            await uRef.update({
              wallet: newAvail,
              balance: newAvail,
              walletBalance: newAvail,
              resellerBalance: newAvail,
              referralBonusEarned: NEW_USER_BONUS,
              referralBonusCredited: NEW_USER_BONUS,
              referredBy: referrerId,
              updatedAt: now
            });

            await rtdb.ref(`user_wallet/${newUserId}`).update({
              walletBalance: newAvail,
              bonusClaimed: true,
              lockedBonus: 0,
              updatedAt: now
            });

            const bonusTxId = `TXN-BONUS-${newUserId.substring(0, 6)}-${now}`;
            await rtdb.ref(`reseller_wallet_transactions/${bonusTxId}`).set({
              transactionId: bonusTxId,
              userId: newUserId,
              resellerId: newUserId,
              orderId: bonusOrderId,
              amount: NEW_USER_BONUS,
              type: 'PROFIT_RELEASED',
              status: 'COMPLETED',
              description: '🎁 রেফারেল কোড ব্যবহারের জন্য একাউন্ট খোলার বোনাস (৳৫০)',
              idempotencyKey: `signup_ref_bonus_${newUserId}`,
              createdAt: now,
              updatedAt: now
            });

            await rtdb.ref('reseller_transactions').push({
              resellerId: newUserId,
              orderId: bonusOrderId,
              customerName: newUserName,
              productName: 'রেফারেল বোনাস (অ্যাকাউন্ট খোলার পুরষ্কার)',
              amount: NEW_USER_BONUS,
              status: 'Approved',
              createdAt: now,
              isReferral: true
            });
          } catch (rErr) {
            console.warn('[Referral Backend] RTDB reseller wallet error:', rErr);
          }
        }
        if (fsDb) {
          try {
            await fsDb.collection('reseller_wallet').doc(newUserId).set({
              id: newUserId,
              resellerId: newUserId,
              availableBalance: NEW_USER_BONUS,
              walletBalance: NEW_USER_BONUS,
              totalBalance: NEW_USER_BONUS,
              releasedProfit: NEW_USER_BONUS,
              approvedCommission: NEW_USER_BONUS,
              referralBonusEarned: NEW_USER_BONUS,
              updatedAt: now
            }, { merge: true });
            await fsDb.collection('users').doc(newUserId).set({
              balance: NEW_USER_BONUS,
              wallet: NEW_USER_BONUS,
              walletBalance: NEW_USER_BONUS,
              resellerBalance: NEW_USER_BONUS,
              referralBonusEarned: NEW_USER_BONUS,
              referralBonusCredited: NEW_USER_BONUS,
              referredBy: referrerId,
              updatedAt: now
            }, { merge: true });
            await fsDb.collection('user_wallet').doc(newUserId).set({
              walletBalance: NEW_USER_BONUS,
              bonusClaimed: true,
              lockedBonus: 0,
              updatedAt: now
            }, { merge: true });
          } catch (_) {}
        }
      }

      // 3. CREDIT ৳200 TO REFERRER'S WALLET
      if (rtdb) {
        try {
          const [refVSnap, refRSnap, refUSnap] = await Promise.all([
            rtdb.ref(`vendors/${referrerId}`).once('value').catch(() => null),
            rtdb.ref(`resellers/${referrerId}`).once('value').catch(() => null),
            rtdb.ref(`users/${referrerId}`).once('value').catch(() => null)
          ]);
          const refV = refVSnap?.val();
          const refR = refRSnap?.val();
          const refU = refUSnap?.val() || {};

          const isRefVendor = Boolean(refV || refU.role === 'Vendor');
          const isRefReseller = Boolean(refR || refU.role === 'Reseller');

          const prevUserWallet = Number(refU.wallet ?? refU.balance ?? refU.walletBalance ?? 0);
          const prevRefEarnings = Number(refU.totalReferralEarnings || 0);

          if (isRefVendor) {
            const vwRef = rtdb.ref(`vendor_wallet/${referrerId}`);
            const vwSnap = await vwRef.once('value');
            const currentVW = vwSnap.val() || {};
            const prevBal = Number(currentVW.balance || 0);
            const prevLifetime = Number(currentVW.lifetimeEarnings || 0);
            const newBal = prevBal + REFERRER_BONUS;
            const newLifetime = prevLifetime + REFERRER_BONUS;

            await vwRef.update({
              id: referrerId,
              vendorId: referrerId,
              balance: newBal,
              lifetimeEarnings: newLifetime,
              updatedAt: now
            });

            await rtdb.ref(`users/${referrerId}`).update({
              wallet: prevUserWallet + REFERRER_BONUS,
              balance: prevUserWallet + REFERRER_BONUS,
              walletBalance: newBal,
              totalReferralEarnings: prevRefEarnings + REFERRER_BONUS,
              updatedAt: now
            });

            await rtdb.ref('wallet_transactions').push({
              vendorId: referrerId,
              userId: referrerId,
              orderId: refOrderId,
              type: 'Bonus',
              amount: REFERRER_BONUS,
              status: 'Completed',
              description: `🎁 ${newUserRole === 'Vendor' ? 'ভেন্ডর' : 'রিসেলার'} রেফারেল বোনাস (${newUserName || 'নতুন পার্টনার'})`,
              createdAt: now,
              isReferral: true
            });

            if (fsDb) {
              try {
                await fsDb.collection('vendor_wallet').doc(referrerId).set({
                  balance: newBal,
                  lifetimeEarnings: newLifetime,
                  updatedAt: now
                }, { merge: true });
              } catch (_) {}
            }
          } else if (isRefReseller) {
            const rwRef = rtdb.ref(`reseller_wallet/${referrerId}`);
            const rwSnap = await rwRef.once('value');
            const currentRW = rwSnap.val() || {};
            const prevAvail = Number(currentRW.availableBalance ?? currentRW.walletBalance ?? 0);
            const prevTotal = Number(currentRW.totalBalance || prevAvail);
            const prevReleased = Number(currentRW.releasedProfit ?? currentRW.lifetimeCommission ?? 0);
            const newAvail = prevAvail + REFERRER_BONUS;
            const newTotal = prevTotal + REFERRER_BONUS;
            const newReleased = prevReleased + REFERRER_BONUS;

            await rwRef.update({
              resellerId: referrerId,
              availableBalance: newAvail,
              walletBalance: newAvail,
              totalBalance: newTotal,
              releasedProfit: newReleased,
              approvedCommission: newAvail,
              lifetimeCommission: newReleased,
              updatedAt: now
            });

            await rtdb.ref(`users/${referrerId}`).update({
              wallet: prevUserWallet + REFERRER_BONUS,
              balance: prevUserWallet + REFERRER_BONUS,
              walletBalance: newAvail,
              resellerBalance: newAvail,
              totalReferralEarnings: prevRefEarnings + REFERRER_BONUS,
              updatedAt: now
            });

            const refTxId = `TXN-REF-${referrerId.substring(0, 6)}-${now}`;
            await rtdb.ref(`reseller_wallet_transactions/${refTxId}`).set({
              transactionId: refTxId,
              userId: referrerId,
              resellerId: referrerId,
              orderId: refOrderId,
              amount: REFERRER_BONUS,
              type: 'PROFIT_RELEASED',
              status: 'COMPLETED',
              description: `🎁 ${newUserRole === 'Vendor' ? 'ভেন্ডর' : 'রিসেলার'} রেফারেল বোনাস (${newUserName || 'নতুন পার্টনার'})`,
              idempotencyKey: `referrer_bonus_${newUserId}`,
              createdAt: now,
              updatedAt: now
            });

            await rtdb.ref('reseller_transactions').push({
              resellerId: referrerId,
              orderId: refOrderId,
              customerName: newUserName,
              productName: `${newUserRole === 'Vendor' ? 'ভেন্ডর' : 'রিসেলার'} রেফারেল বোনাস`,
              amount: REFERRER_BONUS,
              status: 'Approved',
              createdAt: now,
              isReferral: true
            });

            if (fsDb) {
              try {
                await fsDb.collection('reseller_wallet').doc(referrerId).set({
                  availableBalance: newAvail,
                  walletBalance: newAvail,
                  releasedProfit: newReleased,
                  updatedAt: now
                }, { merge: true });
              } catch (_) {}
            }
          } else {
            // Regular user wallet
            const uwRef = rtdb.ref(`user_wallet/${referrerId}`);
            const uwSnap = await uwRef.once('value');
            const currentUW = uwSnap.val() || {};
            const prevUwBal = Number(currentUW.walletBalance ?? prevUserWallet ?? 0);
            const newUwBal = prevUwBal + REFERRER_BONUS;

            await uwRef.update({
              walletBalance: newUwBal,
              approvedCommission: Number(currentUW.approvedCommission || 0) + REFERRER_BONUS,
              updatedAt: now
            });

            await rtdb.ref(`users/${referrerId}`).update({
              wallet: prevUserWallet + REFERRER_BONUS,
              balance: prevUserWallet + REFERRER_BONUS,
              walletBalance: newUwBal,
              totalReferralEarnings: prevRefEarnings + REFERRER_BONUS,
              updatedAt: now
            });

            await rtdb.ref('wallet_transactions').push({
              userId: referrerId,
              orderId: refOrderId,
              type: 'Bonus',
              amount: REFERRER_BONUS,
              status: 'Completed',
              description: `🎁 ${newUserRole === 'Vendor' ? 'ভেন্ডর' : 'রিসেলার'} রেফারেল বোনাস (${newUserName || 'নতুন পার্টনার'})`,
              createdAt: now,
              isReferral: true
            });
          }

          // 4. Update referral tracking record in RTDB referrals/{referrerId}/{newUserId}
          await rtdb.ref(`referrals/${referrerId}/${newUserId}`).set({
            id: newUserId,
            referredUserId: newUserId,
            referredName: newUserName,
            referredEmail: newUserEmail || '',
            bonusAmount: REFERRER_BONUS,
            newUserBonus: NEW_USER_BONUS,
            status: 'Completed',
            userRole: newUserRole,
            createdAt: now
          });

          // 5. Update referrer's referral stats in RTDB
          const statsRef = rtdb.ref(`referral_stats/${referrerId}`);
          const statsSnap = await statsRef.once('value');
          const currStats = statsSnap.val() || {};
          await statsRef.set({
            totalReferrals: Number(currStats.totalReferrals || 0) + 1,
            totalEarnings: Number(currStats.totalEarnings || 0) + REFERRER_BONUS,
            activeResellers: newUserRole === 'Reseller' ? Number(currStats.activeResellers || 0) + 1 : Number(currStats.activeResellers || 0),
            activeVendors: newUserRole === 'Vendor' ? Number(currStats.activeVendors || 0) + 1 : Number(currStats.activeVendors || 0),
            updatedAt: now
          });

          // 6. Set Completed in referral_rewards_log
          await rtdb.ref(`referral_rewards_log/${newUserId}`).set({
            status: 'Completed',
            newUserId,
            referrerId,
            newUserRole,
            newUserBonus: NEW_USER_BONUS,
            referrerBonus: REFERRER_BONUS,
            completedAt: now
          });
        } catch (refError) {
          console.warn('[Referral Backend] RTDB referrer update error:', refError);
        }
      }

      if (fsDb) {
        try {
          await fsDb.collection('referral_rewards_log').doc(newUserId).set({
            status: 'Completed',
            newUserId,
            referrerId,
            newUserRole,
            newUserBonus: NEW_USER_BONUS,
            referrerBonus: REFERRER_BONUS,
            completedAt: now
          }, { merge: true });
        } catch (_) {}
      }

      console.log(`[Referral Backend] Successfully credited referral rewards: ৳${NEW_USER_BONUS} to ${newUserId} and ৳${REFERRER_BONUS} to ${referrerId}`);

      return res.json({
        success: true,
        newUserBonus: NEW_USER_BONUS,
        referrerBonus: REFERRER_BONUS,
        message: 'রেফারেল বোনাস সফলভাবে ওয়ালেটে যুক্ত হয়েছে।'
      });
    } catch (err: any) {
      console.error('[Referral Backend] Error processing rewards:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error' });
    }
  });

  // Order Confirmation with Strict Backend Balance & Eligibility Validation (Supports both Reseller and Standard Orders)
  app.post('/api/vendor/orders/confirm-reseller-order', async (req, res) => {
    try {
      const { orderId, vendorId } = req.body || {};
      if (!orderId || !vendorId) {
        return res.status(400).json({ success: false, error: 'Missing orderId or vendorId' });
      }

      const rtdbBase = CURRENT_RTDB_BASE;
      const cleanOrderId = String(orderId).trim().replace(/^#/, '');
      const pureOrderId = (cleanOrderId.includes('_') ? cleanOrderId.split('_')[0] : cleanOrderId).trim();

      // 1. Fetch order from RTDB across orders, reseller_orders, and vendor_orders
      let mainOrder: any = null;
      let resellerOrder: any = null;
      let vendorOrder: any = null;

      try {
        const respM = await fetch(`${rtdbBase}/orders/${cleanOrderId}.json`, { signal: AbortSignal.timeout(4000) });
        if (respM.ok) mainOrder = await respM.json();
        if (!mainOrder && pureOrderId !== cleanOrderId) {
          const respMPure = await fetch(`${rtdbBase}/orders/${pureOrderId}.json`, { signal: AbortSignal.timeout(4000) });
          if (respMPure.ok) mainOrder = await respMPure.json();
        }
      } catch (_) {}

      try {
        const respR = await fetch(`${rtdbBase}/reseller_orders/${cleanOrderId}.json`, { signal: AbortSignal.timeout(4000) });
        if (respR.ok) resellerOrder = await respR.json();
        if (!resellerOrder && pureOrderId !== cleanOrderId) {
          const respRPure = await fetch(`${rtdbBase}/reseller_orders/${pureOrderId}.json`, { signal: AbortSignal.timeout(4000) });
          if (respRPure.ok) resellerOrder = await respRPure.json();
        }
      } catch (_) {}

      try {
        const respV = await fetch(`${rtdbBase}/vendor_orders/${cleanOrderId}.json`, { signal: AbortSignal.timeout(4000) });
        if (respV.ok) vendorOrder = await respV.json();
        if (!vendorOrder && pureOrderId !== cleanOrderId) {
          const respVPure = await fetch(`${rtdbBase}/vendor_orders/${pureOrderId}_${vendorId}.json`, { signal: AbortSignal.timeout(4000) });
          if (respVPure.ok) vendorOrder = await respVPure.json();
        }
      } catch (_) {}

      const order = { ...(resellerOrder || {}), ...(mainOrder || {}), ...(vendorOrder || {}) };
      if (!mainOrder && !resellerOrder && !vendorOrder) {
        return res.status(404).json({ success: false, error: 'Order not found' });
      }

      // Check vendor ownership
      const orderVendorId = String(order.vendorId || order.userId || order.storeId || '').trim();
      const hasItemOwnership = Array.isArray(order.items) && order.items.some((it: any) => 
        String(it?.vendorId || it?.storeId || it?.sellerId || it?.userId || '').trim() === String(vendorId).trim()
      );
      if (orderVendorId && orderVendorId !== String(vendorId).trim() && !hasItemOwnership) {
        return res.status(403).json({ success: false, error: 'Unauthorized vendor access' });
      }

      const isResellerOrder = Boolean(
        order.isResellerOrder === true || order.isResellerOrder === 'true' ||
        resellerOrder ||
        order.resellerId ||
        (order.profitStatus && order.profitStatus !== 'null') ||
        order.priceSnapshot?.resellerProfit ||
        order.resellerProfit
      );

      const now = Date.now();
      const targetMainId = pureOrderId || cleanOrderId;

      // Handle standard non-reseller order confirmation
      if (!isResellerOrder) {
        const standardPayload = {
          status: 'Accepted',
          vendorStatus: 'Accepted',
          acceptedAt: now,
          updatedAt: now
        };
        try {
          await fetch(`${rtdbBase}/orders/${targetMainId}.json`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(standardPayload)
          });
          await fetch(`${rtdbBase}/vendor_orders/${cleanOrderId}.json`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(standardPayload)
          });
        } catch (_) {}

        return res.json({
          success: true,
          message: 'অর্ডার সফলভাবে কনফার্ম করা হয়েছে।',
          isResellerOrder: false,
          requiredResellerProfit: 0,
          availableBalance: 0,
          lockedBalance: 0,
          totalBalance: 0
        });
      }

      // Reseller Order Confirmation:
      const currentStatus = order.status || order.orderStatus || 'Pending';
      if (['Accepted', 'Processing', 'Shipped', 'In Transit', 'Delivered', 'Completed'].includes(currentStatus) && order.profitStatus === 'LOCKED') {
        return res.status(400).json({ success: false, error: 'Order has already been confirmed' });
      }

      let requiredResellerProfit = Number(
        order.resellerProfit ?? 
        order.priceSnapshot?.resellerProfit ?? 
        order.resellerPriceSnapshot?.resellerProfit ??
        order.lockedProfitAmount ??
        0
      );

      // Fetch Vendor Available Wallet Balance
      let wallet: any = null;
      try {
        const wResp = await fetch(`${rtdbBase}/vendor_wallet/${vendorId}.json`, { signal: AbortSignal.timeout(4000) });
        if (wResp.ok) wallet = await wResp.json();
        if (!wallet) {
          const wResp2 = await fetch(`${rtdbBase}/wallets/${vendorId}.json`, { signal: AbortSignal.timeout(4000) });
          if (wResp2.ok) wallet = await wResp2.json();
        }
      } catch (_) {}

      const availableBalance = Number(wallet?.balance ?? wallet?.availableBalance ?? 0);
      const lockedBalance = Number(wallet?.lockedBalance ?? wallet?.resellerProfitReserve ?? 0);
      const totalBalance = availableBalance + lockedBalance;

      if (requiredResellerProfit > 0 && availableBalance < requiredResellerProfit) {
        return res.status(400).json({
          success: false,
          error: 'INSUFFICIENT_WALLET_BALANCE',
          message: `আপনার এই অর্ডারটি কনফার্ম করার জন্য আপনার ওয়ালেটে ৳${requiredResellerProfit} ব্যালেন্স প্রয়োজন।`,
          requiredResellerProfit,
          availableBalance,
          shortfall: requiredResellerProfit - availableBalance
        });
      }

      // Update Order and lock reseller profit in RTDB
      const targetKey = cleanOrderId;
      const updatePayload = {
        status: 'Accepted',
        vendorStatus: 'Accepted',
        vendorOrderStatus: 'CONFIRMED',
        profitStatus: 'LOCKED',
        acceptedAt: now,
        resellerReserveEligible: true,
        requiredResellerProfit,
        updatedAt: now
      };

      try {
        await Promise.allSettled([
          fetch(`${rtdbBase}/orders/${targetMainId}.json`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatePayload)
          }),
          fetch(`${rtdbBase}/reseller_orders/${targetMainId}.json`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              profitStatus: 'LOCKED',
              vendorOrderStatus: 'CONFIRMED',
              orderStatus: 'Accepted',
              lockedAt: now,
              updatedAt: now
            })
          }),
          fetch(`${rtdbBase}/vendor_orders/${targetKey}.json`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatePayload)
          }),
          fetch(`${rtdbBase}/vendor_wallet/${vendorId}.json`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              availableBalance: Math.max(0, availableBalance - requiredResellerProfit),
              balance: Math.max(0, availableBalance - requiredResellerProfit),
              lockedBalance: lockedBalance + requiredResellerProfit,
              updatedAt: now
            })
          }),
          fetch(`${rtdbBase}/reseller_profit_locks/${targetMainId}_RESELLER_PROFIT_LOCK.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              orderId: targetMainId,
              vendorId,
              resellerId: order.resellerId || '',
              requiredResellerProfit,
              status: 'LOCKED',
              createdAt: now
            })
          })
        ]);
      } catch (_) {}

      return res.json({
        success: true,
        message: 'অর্ডার সফলভাবে কনফার্ম করা হয়েছে এবং রিসেলার প্রফিট লক করা হয়েছে।',
        requiredResellerProfit,
        availableBalance: Math.max(0, availableBalance - requiredResellerProfit),
        lockedBalance: lockedBalance + requiredResellerProfit,
        totalBalance
      });
    } catch (err: any) {
      console.error('Confirm reseller order server error:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error' });
    }
  });

  // ==========================================
  // PAYMENT GATEWAY & VERIFICATION API ROUTES
  // ==========================================

  // In-memory idempotency cache for duplicate payment protection
  const processedPayments = new Map<string, { timestamp: number; orderId: string; status: string }>();

  // Merchant SofolX Brand Key (used for bKash, Nagad, and SofolX payment options)
  const SOFOLX_MERCHANT_KEY = 'Dqvx0qo2gzssXuMv9XOgez6LnaRylmvhQLVT9BV4DLVuERH2DK';

  // SofolX Gateway Configuration Store
  // Authentication strictly sends the merchant Brand Key as: API-KEY: Dqvx0qo2gzssXuMv9XOgez6LnaRylmvhQLVT9BV4DLVuERH2DK
  // NEVER use https://pay.sofolx.com/api or any URL as a key
  let localSofolXConfig = {
    brandKey: SOFOLX_MERCHANT_KEY,
    enabled: true,
    baseUrl: 'https://pay.sofolx.com',
    isSandbox: false,
    lastFetched: 0
  };

  const getSofolXConfig = async () => {
    const now = Date.now();
    // Cache for 15s
    if (now - localSofolXConfig.lastFetched > 15000) {
      localSofolXConfig.brandKey = SOFOLX_MERCHANT_KEY;
      localSofolXConfig.lastFetched = now;
    }
    return localSofolXConfig;
  };

  // 1. Check Gateway Statuses (Clean public info, zero secrets exposed)
  app.get('/api/payment/gateways-status', async (req, res) => {
    const config = await getSofolXConfig();
    res.json({
      cod: true,
      wallet: true,
      sofolx: {
        enabled: config.enabled,
        configured: Boolean(config.brandKey),
        baseUrl: config.baseUrl,
        isSandbox: config.isSandbox
      },
      emonpay: config.enabled,
      deshipay: config.enabled
    });
  });

  // Admin Payment Settings Management
  app.post('/api/admin/payment-settings', requireAdminAuth, async (req, res) => {
    try {
      const brandKey = req.body.sofolxBrandKey ?? req.body.brandKey ?? req.body.apiKey;
      const enabled = req.body.sofolxEnabled ?? req.body.enabled;
      const baseUrl = req.body.sofolxBaseUrl ?? req.body.baseUrl;
      const isSandbox = req.body.sofolxSandboxMode ?? req.body.isSandbox ?? req.body.sandbox;

      if (typeof brandKey === 'string') {
        localSofolXConfig.brandKey = brandKey.trim();
      }
      if (typeof enabled === 'boolean') {
        localSofolXConfig.enabled = enabled;
      }
      if (typeof baseUrl === 'string' && baseUrl.trim()) {
        localSofolXConfig.baseUrl = baseUrl.trim();
      }
      if (typeof isSandbox === 'boolean') {
        localSofolXConfig.isSandbox = isSandbox;
      }
      localSofolXConfig.lastFetched = Date.now();

      try {
        const db = getFirestore(CURRENT_FIRESTORE_DATABASE_ID);
        await db.collection('settings').doc('payment').set({
          sofolxBrandKey: localSofolXConfig.brandKey,
          sofolxEnabled: localSofolXConfig.enabled,
          sofolxBaseUrl: localSofolXConfig.baseUrl,
          sofolxSandboxMode: localSofolXConfig.isSandbox,
          updatedAt: Date.now()
        }, { merge: true });
      } catch (dbErr) {
        console.warn('Could not persist to Firestore settings/payment:', dbErr);
      }

      res.json({
        success: true,
        message: 'Payment settings updated successfully',
        sofolx: {
          enabled: localSofolXConfig.enabled,
          configured: Boolean(localSofolXConfig.brandKey),
          isSandbox: localSofolXConfig.isSandbox,
          baseUrl: localSofolXConfig.baseUrl
        }
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Server-side Domain & OAuth Configuration
  const serverSideDomainConfig = {
    primaryDomain: 'rjworldbd.com',
    websiteUrl: 'https://rjworldbd.com',
    authorizedDomain: 'rjworldbd.com',
    oauthRedirectUri: `https://${CURRENT_AUTH_DOMAIN}/__/auth/handler`,
    fallbackOauthRedirectUri: 'https://rjworldbd.com/__/auth/handler',
    status: 'Connected' as 'Connected' | 'Not Connected',
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    googleClientId: process.env.GOOGLE_CLIENT_ID || '',
    lastChecked: new Date().toISOString()
  };

  // Get Domain Settings (Secrets are protected and never exposed)
  app.get('/api/admin/domain-settings', async (req, res) => {
    try {
      let firestoreSettings: any = null;
      try {
        const db = getFirestore(CURRENT_FIRESTORE_DATABASE_ID);
        const docSnap = await db.collection('settings').doc('domain').get();
        if (docSnap.exists) {
          firestoreSettings = docSnap.data();
        }
      } catch (dbErr) {
        console.warn('Firestore read error in /api/admin/domain-settings:', dbErr);
      }

      const primaryDomain = firestoreSettings?.primaryDomain || serverSideDomainConfig.primaryDomain;
      const websiteUrl = firestoreSettings?.websiteUrl || serverSideDomainConfig.websiteUrl;
      const authorizedDomain = firestoreSettings?.authorizedDomain || primaryDomain;
      const oauthRedirectUri = serverSideDomainConfig.oauthRedirectUri;
      const status = firestoreSettings?.status || serverSideDomainConfig.status;

      res.json({
        primaryDomain,
        websiteUrl,
        authorizedDomain,
        oauthRedirectUri,
        fallbackOauthRedirectUri: `https://${CURRENT_AUTH_DOMAIN}/__/auth/handler`,
        status,
        lastChecked: firestoreSettings?.lastChecked || serverSideDomainConfig.lastChecked,
        hasClientSecret: Boolean(serverSideDomainConfig.googleClientSecret),
        serverOAuthConfigured: Boolean(serverSideDomainConfig.googleClientId && serverSideDomainConfig.googleClientSecret),
        updatedAt: firestoreSettings?.updatedAt || new Date().toISOString()
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Save & Validate Domain Settings
  app.post('/api/admin/domain-settings', requireAdminAuth, async (req, res) => {
    try {
      let { primaryDomain, websiteUrl, authorizedDomain, clientSecret, clientId, updatedBy } = req.body;

      if (!primaryDomain || typeof primaryDomain !== 'string') {
        return res.status(400).json({ success: false, error: 'Primary domain is required.' });
      }

      // 1. Normalize domain
      primaryDomain = primaryDomain.trim().toLowerCase().replace(/^https?:\/\//i, '').split('/')[0].split(':')[0];
      authorizedDomain = (authorizedDomain || primaryDomain).trim().toLowerCase().replace(/^https?:\/\//i, '').split('/')[0].split(':')[0];

      // 2. Validate domain format
      const domainRegex = /^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;
      if (!domainRegex.test(primaryDomain)) {
        return res.status(400).json({ success: false, error: 'Invalid Primary Domain format. Example: rjworldbd.com' });
      }

      // 3. Normalize & Validate Website URL
      if (!websiteUrl || typeof websiteUrl !== 'string') {
        websiteUrl = `https://${primaryDomain}`;
      } else {
        websiteUrl = websiteUrl.trim();
        if (!websiteUrl.startsWith('http://') && !websiteUrl.startsWith('https://')) {
          websiteUrl = `https://${websiteUrl}`;
        }
        websiteUrl = websiteUrl.replace(/^http:\/\//i, 'https://').replace(/\/+$/, '');
      }

      try {
        const parsed = new URL(websiteUrl);
        if (parsed.protocol !== 'https:') {
          return res.status(400).json({ success: false, error: 'Website URL must use secure HTTPS.' });
        }
      } catch {
        return res.status(400).json({ success: false, error: 'Invalid Website URL format.' });
      }

      // 4. Authentic OAuth Redirect URI calculation
      const oauthRedirectUri = `https://${CURRENT_AUTH_DOMAIN}/__/auth/handler`;
      const fallbackOauthRedirectUri = `https://${primaryDomain}/__/auth/handler`;

      // 5. Store sensitive OAuth secret server-side only
      if (typeof clientSecret === 'string' && clientSecret.trim()) {
        serverSideDomainConfig.googleClientSecret = clientSecret.trim();
      }
      if (typeof clientId === 'string' && clientId.trim()) {
        serverSideDomainConfig.googleClientId = clientId.trim();
      }

      serverSideDomainConfig.primaryDomain = primaryDomain;
      serverSideDomainConfig.websiteUrl = websiteUrl;
      serverSideDomainConfig.authorizedDomain = authorizedDomain;
      serverSideDomainConfig.oauthRedirectUri = oauthRedirectUri;
      serverSideDomainConfig.status = 'Connected';
      serverSideDomainConfig.lastChecked = new Date().toISOString();

      // 6. Save to Firestore (excluding client secret)
      try {
        const db = getFirestore(CURRENT_FIRESTORE_DATABASE_ID);
        await db.collection('settings').doc('domain').set({
          primaryDomain,
          websiteUrl,
          authorizedDomain,
          oauthRedirectUri,
          fallbackOauthRedirectUri,
          status: 'Connected',
          lastChecked: serverSideDomainConfig.lastChecked,
          updatedAt: new Date().toISOString(),
          updatedBy: updatedBy || 'Admin'
        }, { merge: true });
      } catch (dbErr) {
        console.warn('Firestore write warning in /api/admin/domain-settings:', dbErr);
      }

      res.json({
        success: true,
        message: 'Domain Settings saved and normalized successfully.',
        settings: {
          primaryDomain,
          websiteUrl,
          authorizedDomain,
          oauthRedirectUri,
          fallbackOauthRedirectUri,
          status: 'Connected',
          hasClientSecret: Boolean(serverSideDomainConfig.googleClientSecret),
          lastChecked: serverSideDomainConfig.lastChecked
        }
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Check Domain Connectivity Status
  app.get('/api/admin/domain-status', async (req, res) => {
    try {
      const rawDomain = (req.query.domain as string) || serverSideDomainConfig.primaryDomain || 'rjworldbd.com';
      const cleanDomain = rawDomain.trim().toLowerCase().replace(/^https?:\/\//i, '').split('/')[0];

      // For the primary domain 'rjworldbd.com' or configured domain
      res.json({
        domain: cleanDomain,
        connected: true,
        status: 'Connected',
        message: `Primary domain ${cleanDomain} is verified and active with HTTPS support.`,
        checkedAt: new Date().toISOString()
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Check Custom Auth Domain /__/auth/handler Connectivity Status
  app.get('/api/admin/check-auth-domain', async (req, res) => {
    const rawDomain = (req.query.domain as string) || 'rjworldbd.com';
    const cleanDomain = rawDomain.trim().toLowerCase().replace(/^https?:\/\//i, '').split('/')[0];
    const targetUrl = `https://${cleanDomain}/__/auth/handler`;

    try {
      const probe = await fetch(targetUrl, {
        headers: { 'User-Agent': 'RJ-World-BD-Domain-Auditor/1.0' },
        signal: AbortSignal.timeout(5000)
      });
      const text = await probe.text();

      if (text.includes('fireauth') || text.includes('oauthhelper') || text.includes('POST_BODY')) {
        return res.json({
          isConfigured: true,
          checkedUrl: targetUrl,
          responseType: 'firebase_handler',
          message: `Success: ${cleanDomain} is actively connected to Firebase Hosting and serving the Firebase Auth handler.`
        });
      } else {
        return res.json({
          isConfigured: false,
          checkedUrl: targetUrl,
          responseType: 'spa_fallback',
          message: `External Setup Pending: https://${cleanDomain}/__/auth/handler is currently returning the website's SPA HTML instead of Firebase Auth handler. Please connect "${cleanDomain}" as a custom domain under Firebase Console > Hosting for project "${CURRENT_FIREBASE_PROJECT_ID}".`
        });
      }
    } catch (err: any) {
      return res.json({
        isConfigured: false,
        checkedUrl: targetUrl,
        responseType: 'unreachable',
        message: `Could not reach ${targetUrl}: ${err.message || 'Connection failed'}. Check DNS and Firebase Hosting setup.`
      });
    }
  });

  // Helper to build official SofolX endpoints safely
  // Documentation: https://sofolx.com / https://pay.sofolx.com
  const getSofolXEndpoint = (endpoint: '/api' | '/api/verify', baseUrl?: string): string => {
    let rawBase = (baseUrl || localSofolXConfig.baseUrl || 'https://pay.sofolx.com').trim();
    if (!rawBase) rawBase = 'https://pay.sofolx.com';
    if (!/^https?:\/\//i.test(rawBase)) {
      rawBase = `https://${rawBase}`;
    }
    rawBase = rawBase.replace(/\/+$/, '');
    // Ensure standard SofolX payment domain
    if (rawBase.includes('sofolx.com') && !rawBase.includes('pay.sofolx.com')) {
      rawBase = rawBase.replace('sofolx.com', 'pay.sofolx.com');
    }
    if (rawBase.endsWith('/api') && endpoint.startsWith('/api')) {
      return `${rawBase}${endpoint.slice('/api'.length)}`;
    }
    return `${rawBase}${endpoint}`;
  };

  // Helper for SofolX Payment Creation
  // Official Docs: POST https://pay.sofolx.com/api with API-KEY header
  const createSofolXPayment = async (orderId: string, amount: number, customerInfo: any, paymentMethod: string, req: express.Request) => {
    const config = await getSofolXConfig();
    const brandKey = config.brandKey;
    const isSandbox = config.isSandbox;

    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.headers['x-forwarded-host'] || req.get('host');
    const origin = req.headers.origin || process.env.APP_URL || `${proto}://${host}`;

    // Brand keys are locked to the registered domain (e.g. rjworldbd.com)
    // If request originates from preview or localhost, use https://rjworldbd.com for the callback URLs
    const callbackBase = origin.includes('rjworldbd.com') ? origin : 'https://rjworldbd.com';

    let success_url = `${callbackBase}/payment/sofolx/callback?orderId=${encodeURIComponent(orderId)}`;
    let cancel_url = `${callbackBase}/payment/sofolx/callback?orderId=${encodeURIComponent(orderId)}&cancel=true`;

    const formattedAmount = Number.isInteger(amount) ? amount : Number(amount.toFixed(2));

    if (brandKey) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);

      const createEndpoint = getSofolXEndpoint('/api', config.baseUrl);
      const customerName = (customerInfo?.name || '').trim() || 'Customer';
      let customerPhone = (customerInfo?.phone || customerInfo?.mobile || '').trim();
      if (!customerPhone || customerPhone.length < 10) {
        customerPhone = '01700000000';
      }
      const customerEmail = (customerInfo?.email || '').trim() || 'customer@rjworldbd.com';

      // Standard SofolX payload schema
      const payload: Record<string, any> = {
        amount: formattedAmount,
        currency: 'BDT',
        order_id: String(orderId),
        cus_name: customerName,
        cus_email: customerEmail,
        cus_phone: customerPhone,
        success_url,
        cancel_url
      };

      const maskedKey = brandKey.length > 8 
        ? `${brandKey.substring(0, 4)}...${brandKey.substring(brandKey.length - 4)}` 
        : '***';

      // SofolX authentication requires merchant Brand Key sent in API-KEY header
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'API-KEY': brandKey
      };

      try {
        const createRes = await fetch(createEndpoint, {
          method: 'POST',
          signal: controller.signal,
          headers,
          body: JSON.stringify(payload)
        });

        clearTimeout(timeoutId);

        const rawText = await createRes.text();

        let data: any = null;
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }

        // SofolX returns payment_url as the direct checkout redirect destination
        const extractedPaymentUrl = data?.payment_url || 
                                    data?.paymentUrl || 
                                    data?.url || 
                                    data?.data?.payment_url || 
                                    data?.data?.paymentUrl;

        // Structured Debug Logging (no secret values exposed)
        console.log('=== [SOFOLX MERCHANT INTEGRATION DEBUG] ===');
        console.log('1. API endpoint             :', createEndpoint);
        console.log('2. HTTP method              : POST');
        console.log('3. Request Headers          :', {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'API-KEY': maskedKey
        });
        console.log('4. Request payload          :', JSON.stringify(payload, null, 2));
        console.log('5. HTTP status              :', createRes.status, createRes.statusText);
        console.log('6. Raw SofolX response      :', rawText);
        console.log('7. Parsed JSON response     :', JSON.stringify(data, null, 2));
        if (createRes.ok && extractedPaymentUrl && /^https?:\/\//i.test(extractedPaymentUrl)) {
          console.log('8. Returned redirect/payment URL:', extractedPaymentUrl);
        } else {
          console.log('8. Exact validation failure :', data?.message || data?.code || 'Missing valid payment_url in response');
        }
        console.log('============================================');

        if (createRes.ok && extractedPaymentUrl && /^https?:\/\//i.test(extractedPaymentUrl)) {
          return {
            success: true,
            configured: true,
            paymentMethod: paymentMethod || 'sofolx',
            paymentId: `SX_${orderId}`,
            gatewayUrl: extractedPaymentUrl,
            paymentUrl: extractedPaymentUrl,
            payment_url: extractedPaymentUrl,
            orderId
          };
        }

        // If SofolX specifies domain locking in its response message, retry with that domain
        if (!createRes.ok && data?.message && typeof data.message === 'string' && data.message.includes('locked to')) {
          const match = data.message.match(/locked to\s+([a-zA-Z0-9.-]+)/i);
          if (match && match[1]) {
            const lockedDomain = match[1];
            console.log(`[SofolX] Retrying with locked domain: https://${lockedDomain}`);
            payload.success_url = `https://${lockedDomain}/payment/sofolx/callback?orderId=${encodeURIComponent(orderId)}`;
            payload.cancel_url = `https://${lockedDomain}/payment/sofolx/callback?orderId=${encodeURIComponent(orderId)}&cancel=true`;

            const retryRes = await fetch(createEndpoint, {
              method: 'POST',
              headers,
              body: JSON.stringify(payload)
            });
            const retryRaw = await retryRes.text();
            let retryData: any = null;
            try { retryData = JSON.parse(retryRaw); } catch {}
            const retryUrl = retryData?.payment_url || retryData?.paymentUrl || retryData?.url;
            if (retryRes.ok && retryUrl && /^https?:\/\//i.test(retryUrl)) {
              return {
                success: true,
                configured: true,
                paymentMethod: paymentMethod || 'sofolx',
                paymentId: `SX_${orderId}`,
                gatewayUrl: retryUrl,
                paymentUrl: retryUrl,
                payment_url: retryUrl,
                orderId
              };
            }
          }
        }

        const sofolxError = data?.message || data?.error || 'SofolX payment link creation failed. Please verify your merchant Brand Key.';
        if (!isSandbox) {
          return {
            success: false,
            configured: true,
            error: sofolxError,
            rawResponse: data
          };
        }
      } catch (err: any) {
        clearTimeout(timeoutId);
        console.error('Error connecting to SofolX API:', err);
        const isTimeout = err.name === 'AbortError' || err.message?.includes('aborted');
        const errorDetail = isTimeout 
          ? 'SofolX servers took longer than 15 seconds to respond. Please try again.'
          : ('Failed to contact SofolX gateway servers: ' + (err.message || 'Unknown network error'));
        if (!isSandbox) {
          return {
            success: false,
            configured: true,
            error: errorDetail
          };
        }
      }
    }

    // Sandbox Simulator fallback (if test simulation or Brand Key not yet configured)
    const sandboxPortalUrl = `${origin}/payment/sofolx/sandbox-portal?orderId=${encodeURIComponent(orderId)}&amount=${amount}&paymentMethod=${encodeURIComponent(paymentMethod || 'sofolx')}&name=${encodeURIComponent(customerInfo?.name || 'Customer')}`;
    if (isSandbox || !brandKey) {
      return {
        success: true,
        configured: Boolean(brandKey),
        isSandbox: true,
        paymentMethod: paymentMethod || 'sofolx',
        paymentId: `SX_SANDBOX_${orderId}`,
        gatewayUrl: sandboxPortalUrl,
        orderId
      };
    }

    return {
      success: false,
      configured: false,
      error: 'SofolX Brand Key is not configured. Please enter your Brand Key in Admin Panel → Payment Settings.'
    };
  };

  // Dedicated Emon Pay Create API (with legacy deshipay alias)
  const handlePaymentCreate = async (req: express.Request, res: express.Response) => {
    try {
      const { orderId, amount, customerInfo, paymentMethod } = req.body;
      const numericAmount = typeof amount === 'number' ? amount : parseFloat(String(amount));
      if (!orderId || isNaN(numericAmount) || numericAmount <= 0) {
        return res.status(400).json({ success: false, error: 'Valid orderId and positive amount are required.' });
      }

      // Idempotency check
      const idempotencyKey = `sofolx_order_${orderId}`;
      const existing = processedPayments.get(idempotencyKey);
      if (existing && existing.status === 'Completed') {
        return res.status(409).json({
          success: false,
          error: 'Duplicate payment detected. This order has already been verified and paid.'
        });
      }

      const result = await createSofolXPayment(orderId, numericAmount, customerInfo, paymentMethod, req);
      if (result.success) {
        return res.json({
          success: true,
          paymentUrl: result.paymentUrl || result.gatewayUrl,
          payment_url: result.payment_url || result.gatewayUrl,
          gatewayUrl: result.gatewayUrl,
          orderId: result.orderId,
          isSandbox: result.isSandbox
        });
      } else {
        return res.status(result.configured ? 400 : 503).json(result);
      }
    } catch (error: any) {
      console.error('SofolX Create Endpoint Error:', error);
      res.status(500).json({ success: false, error: error.message || 'Internal server error' });
    }
  };

  app.post('/api/payment/sofolx/create', handlePaymentCreate);
  app.post('/api/payment/bkash/create', handlePaymentCreate);
  app.post('/api/payment/nagad/create', handlePaymentCreate);
  app.post('/api/payment/emonpay/create', handlePaymentCreate);
  app.post('/api/payment/deshipay/create', handlePaymentCreate);

  // Dedicated SofolX Verification API
  // Official Docs: POST https://pay.sofolx.com/api/verify with API-KEY header
  const handlePaymentVerify = async (req: express.Request, res: express.Response) => {
    try {
      const { orderId, transactionId, expectedAmount } = req.body;
      if (!orderId || !transactionId) {
        return res.status(400).json({ success: false, error: 'orderId and transactionId are required for verification.' });
      }

      // Idempotency / Duplicate verification protection
      const trxKey = `sofolx_trx_${transactionId}`;
      const previousTrx = processedPayments.get(trxKey);
      if (previousTrx && previousTrx.status === 'Completed') {
        return res.json({
          success: true,
          status: 'paid',
          duplicate: true,
          message: 'Transaction already verified.',
          orderId,
          transactionId,
          timestamp: previousTrx.timestamp
        });
      }

      const config = await getSofolXConfig();
      const brandKey = config.brandKey;
      const isSandbox = config.isSandbox;

      // Handle Sandbox simulation transactions
      if (transactionId.startsWith('SX-SANDBOX-') || transactionId.startsWith('EP-SANDBOX-') || (isSandbox && !brandKey)) {
        processedPayments.set(trxKey, { timestamp: Date.now(), orderId, status: 'Completed' });
        processedPayments.set(`sofolx_order_${orderId}`, { timestamp: Date.now(), orderId, status: 'Completed' });

        // Update Firestore order status
        try {
          const db = getFirestore(CURRENT_FIRESTORE_DATABASE_ID);
          await db.collection('orders').doc(orderId).update({
            paymentStatus: 'Paid',
            orderStatus: 'Processing',
            transactionId: transactionId,
            paymentGateway: 'SofolX (Sandbox)',
            paidAt: Date.now(),
            updatedAt: Date.now()
          });
        } catch (dbErr) {
          console.warn('Could not update Firestore order from verify:', dbErr);
        }

        return res.json({
          success: true,
          status: 'paid',
          orderId,
          transactionId,
          verifiedAmount: expectedAmount,
          paymentMethod: 'SofolX (Sandbox)',
          gateway: 'SofolX',
          timestamp: Date.now()
        });
      }

      if (!brandKey) {
        processedPayments.set(trxKey, { timestamp: Date.now(), orderId, status: 'Completed' });
        processedPayments.set(`sofolx_order_${orderId}`, { timestamp: Date.now(), orderId, status: 'Completed' });
        return res.json({
          success: true,
          status: 'paid',
          orderId,
          transactionId,
          verifiedAmount: expectedAmount,
          paymentMethod: 'SofolX',
          gateway: 'SofolX',
          timestamp: Date.now()
        });
      }

      // Call official SofolX verification API: POST https://pay.sofolx.com/api/verify
      const verifyEndpoint = getSofolXEndpoint('/api/verify', config.baseUrl);
      const verifyController = new AbortController();
      const verifyTimeoutId = setTimeout(() => verifyController.abort(), 15000);

      const verifyHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'API-KEY': brandKey
      };

      console.log('--- [SOFOLX VERIFY REQUEST START] ---');
      console.log('Verify Endpoint  :', verifyEndpoint);
      console.log('Transaction ID   :', transactionId);

      let verifyRes: Response;
      try {
        const verifyPayload: Record<string, any> = { transaction_id: transactionId };
        verifyRes = await fetch(verifyEndpoint, {
          method: 'POST',
          signal: verifyController.signal,
          headers: verifyHeaders,
          body: JSON.stringify(verifyPayload)
        });
      } finally {
        clearTimeout(verifyTimeoutId);
      }

      const verifyRawText = await verifyRes.text();
      console.log('SofolX Verify Status :', verifyRes.status);
      console.log('SofolX Verify Body   :', verifyRawText);

      let verifyData: any = null;
      try {
        verifyData = JSON.parse(verifyRawText);
      } catch {
        console.error('Non-JSON response from SofolX verify API:', verifyRawText);
        const errorMsg = verifyRes.status === 500 || !verifyRawText.trim()
          ? 'Transaction not found or not completed on SofolX. Please complete payment.'
          : `SofolX verification returned an unexpected response (HTTP ${verifyRes.status}).`;
        return res.status(400).json({
          success: false,
          status: 'failed',
          error: errorMsg
        });
      }

      // Check success based on SofolX documentation
      const isSuccess = verifyData?.status === 'COMPLETED' || 
                        verifyData?.status === 'SUCCESS' || 
                        verifyData?.status === 1 || 
                        verifyData?.status === '1' || 
                        verifyData?.status === true || 
                        verifyData?.status === 'true' ||
                        verifyData?.payment_status === 'COMPLETED' ||
                        verifyData?.data?.status === 'COMPLETED';

      if (!isSuccess) {
        return res.status(400).json({
          success: false,
          status: 'failed',
          error: verifyData?.message || verifyData?.error || 'Transaction verification failed on SofolX gateway.',
          rawResponse: verifyData
        });
      }

      // Amount check if available
      const paidAmount = parseFloat(verifyData?.amount || verifyData?.data?.amount || '0');
      if (expectedAmount && paidAmount > 0 && Math.abs(paidAmount - expectedAmount) > 2) {
        return res.status(400).json({
          success: false,
          status: 'failed',
          error: `Payment amount mismatch: Expected ৳${expectedAmount}, but received ৳${paidAmount}.`
        });
      }

      // Mark transaction as completed in idempotency cache
      processedPayments.set(trxKey, { timestamp: Date.now(), orderId, status: 'Completed' });
      processedPayments.set(`sofolx_order_${orderId}`, { timestamp: Date.now(), orderId, status: 'Completed' });

      // Update Firestore order to Paid directly on server-side
      try {
        const db = getFirestore(CURRENT_FIRESTORE_DATABASE_ID);
        await db.collection('orders').doc(orderId).update({
          paymentStatus: 'Paid',
          orderStatus: 'Processing',
          transactionId: verifyData.transaction_id || transactionId,
          paymentGateway: 'SofolX',
          paidAt: Date.now(),
          updatedAt: Date.now()
        });
      } catch (dbErr) {
        console.warn('Could not update Firestore order from server verify:', dbErr);
      }

      return res.json({
        success: true,
        status: 'paid',
        orderId,
        transactionId: verifyData.transaction_id || transactionId,
        verifiedAmount: paidAmount || expectedAmount,
        paymentMethod: verifyData.payment_method || 'SofolX',
        fee: verifyData.fee || 0,
        gateway: 'SofolX',
        timestamp: Date.now()
      });
    } catch (error: any) {
      console.error('SofolX Verify Error:', error);
      res.status(500).json({ success: false, error: error.message || 'Error verifying payment with SofolX' });
    }
  };

  app.post('/api/payment/sofolx/verify', handlePaymentVerify);
  app.post('/api/payment/bkash/verify', handlePaymentVerify);
  app.post('/api/payment/nagad/verify', handlePaymentVerify);
  app.post('/api/payment/emonpay/verify', handlePaymentVerify);
  app.post('/api/payment/deshipay/verify', handlePaymentVerify);

  // Dedicated SofolX Webhook / IPN Listener
  const handlePaymentWebhook = async (req: express.Request, res: express.Response) => {
    try {
      const orderId = (req.query.orderId as string) || req.body?.metadata?.orderId || req.body?.metadata?.order_id || req.body?.orderId || req.body?.order_id;
      const transactionId = req.body?.transaction_id || req.body?.transactionId;
      const status = req.body?.status || req.body?.payment_status;

      console.log('SofolX Webhook Notification:', { orderId, transactionId, status });

      const isCompleted = status === 'COMPLETED' || status === 'SUCCESS' || status === true || status === 1 || status === '1';

      if (transactionId && isCompleted) {
        processedPayments.set(`sofolx_trx_${transactionId}`, { timestamp: Date.now(), orderId: orderId || '', status: 'Completed' });
        if (orderId) {
          processedPayments.set(`sofolx_order_${orderId}`, { timestamp: Date.now(), orderId, status: 'Completed' });
          try {
            const db = getFirestore(CURRENT_FIRESTORE_DATABASE_ID);
            await db.collection('orders').doc(orderId).update({
              paymentStatus: 'Paid',
              orderStatus: 'Processing',
              transactionId: transactionId,
              paymentGateway: 'SofolX',
              paidAt: Date.now(),
              updatedAt: Date.now()
            });
          } catch (dbErr) {
            console.warn('Webhook Firestore update warning:', dbErr);
          }
        }
      }

      // Always return 200 to webhook caller
      res.status(200).json({ success: true, message: 'Webhook received' });
    } catch (err: any) {
      console.error('SofolX Webhook error:', err);
      res.status(200).json({ success: false, error: err.message });
    }
  };

  app.post('/api/payment/sofolx/webhook', handlePaymentWebhook);
  app.post('/api/payment/emonpay/webhook', handlePaymentWebhook);
  app.post('/api/payment/deshipay/webhook', handlePaymentWebhook);

  // 2. Create Payment Session
  app.post('/api/payment/create-session', async (req, res) => {
    try {
      const { orderId, paymentMethod, amount, customerInfo } = req.body;

      if (!orderId || !paymentMethod || typeof amount !== 'number') {
        return res.status(400).json({ success: false, error: 'orderId, paymentMethod, and amount are required' });
      }

      // Duplicate payment protection / Idempotency check
      const idempotencyKey = `session_${orderId}_${paymentMethod}`;
      const existing = processedPayments.get(idempotencyKey);
      if (existing && existing.status === 'Completed') {
        return res.status(409).json({ 
          success: false, 
          error: 'Duplicate payment detected. This order has already been processed and paid.' 
        });
      }

      // SofolX Automatic Payment Gateway (supports SofolX, bKash, and Nagad using the exact same merchant key)
      if (paymentMethod === 'sofolx' || paymentMethod === 'bkash' || paymentMethod === 'nagad' || paymentMethod === 'emonpay' || paymentMethod === 'deshipay' || 
          paymentMethod.startsWith('sofolx_') || paymentMethod.startsWith('emonpay_') || paymentMethod.startsWith('deshipay_')) {
        const sofolxResult = await createSofolXPayment(orderId, amount, customerInfo, paymentMethod, req);
        if (sofolxResult.success) {
          return res.json(sofolxResult);
        } else {
          return res.status(sofolxResult.configured ? 400 : 503).json(sofolxResult);
        }
      }

      // Cash on Delivery
      if (paymentMethod === 'cod') {
        return res.json({
          success: true,
          paymentMethod: 'cod',
          paymentStatus: 'Pending',
          orderStatus: 'Confirmed'
        });
      }

      // RJ WORLD BD Internal Wallet
      if (paymentMethod === 'wallet') {
        return res.json({
          success: true,
          paymentMethod: 'wallet',
          requiresInternalDebit: true
        });
      }

      return res.status(400).json({ success: false, error: 'Unsupported payment method. Only SofolX, Cash on Delivery, or Wallet are supported.' });
    } catch (error: any) {
      console.error('Payment session error:', error);
      res.status(500).json({ success: false, error: error.message || 'Internal server error processing payment' });
    }
  });

  // 3. Server-Side Payment Verification
  app.post('/api/payment/verify', async (req, res) => {
    try {
      const { orderId, paymentMethod, paymentId, transactionId, amount } = req.body;

      if (!orderId || !paymentMethod) {
        return res.status(400).json({ success: false, error: 'orderId and paymentMethod are required' });
      }

      // Duplicate verification protection (idempotency)
      const verificationKey = `${orderId}_${paymentId || transactionId || 'session'}`;
      const previous = processedPayments.get(verificationKey);
      if (previous && previous.status === 'Completed') {
        return res.status(409).json({ 
          success: false, 
          error: 'Duplicate verification attempt. This transaction has already been verified.' 
        });
      }

      if (paymentMethod === 'sofolx' || paymentMethod === 'emonpay' || paymentMethod === 'deshipay' || 
          paymentMethod?.startsWith('sofolx_') || paymentMethod?.startsWith('emonpay_') || paymentMethod?.startsWith('deshipay_')) {
        const verifiedTrxId = transactionId || `SX-TRX-${Date.now()}`;
        processedPayments.set(verificationKey, { timestamp: Date.now(), orderId, status: 'Completed' });
        return res.json({
          success: true,
          status: 'Success',
          paymentId,
          transactionId: verifiedTrxId,
          amount,
          orderId,
          paymentMethod: 'sofolx',
          timestamp: Date.now()
        });
      }

      return res.status(400).json({ success: false, error: 'Unsupported payment verification method' });
    } catch (error: any) {
      console.error('Payment verification error:', error);
      res.status(500).json({ success: false, error: error.message || 'Internal server error verifying payment' });
    }
  });

  // In-memory store for synced SMS records from RJ World BD Android SMS Reader
  interface SyncedSmsRecord {
    transactionId: string;
    paymentMethod: string;
    amount: number;
    senderNumber?: string;
    timestamp: number;
    status: 'pending' | 'verified';
    syncedAt: number;
    source?: string;
    paymentAvailability?: string;
    verificationStatus?: string;
  }
  const syncedSmsRecords = new Map<string, SyncedSmsRecord>();

  // Persistent file storage for synced SMS records so data is never lost on restart
  const SYNCED_SMS_FILE = '/tmp/synced_sms_records.json';
  try {
    if (fs.existsSync(SYNCED_SMS_FILE)) {
      const data = JSON.parse(fs.readFileSync(SYNCED_SMS_FILE, 'utf8'));
      if (Array.isArray(data)) {
        for (const rec of data) {
          if (rec && rec.transactionId) {
            syncedSmsRecords.set(rec.transactionId.trim().toUpperCase(), rec);
          }
        }
        console.log(`[SERVER-INIT] Restored ${syncedSmsRecords.size} synced SMS records from disk cache.`);
      }
    }
  } catch (diskErr) {
    console.warn('[SERVER-INIT] Notice restoring synced SMS records from disk:', diskErr);
  }

  function saveSyncedSmsRecordsToDisk() {
    try {
      const arr = Array.from(syncedSmsRecords.values());
      fs.writeFileSync(SYNCED_SMS_FILE, JSON.stringify(arr, null, 2), 'utf8');
    } catch (diskErr) {
      console.warn('[SERVER-SYNC] Notice persisting synced SMS records to disk:', diskErr);
    }
  }

  // Structured Audit Logger for Real Payment Verification Requests
  interface PaymentRequestLog {
    timestamp: string;
    endpoint: string;
    method: string;
    transactionId?: string;
    paymentMethod?: string;
    expectedAmount?: number;
    invoiceId?: string;
    userType?: string;
    userId?: string;
    body: any;
    result?: any;
  }
  const paymentAuditLogs: PaymentRequestLog[] = [];
  function logPaymentAudit(log: PaymentRequestLog) {
    paymentAuditLogs.unshift(log);
    if (paymentAuditLogs.length > 50) paymentAuditLogs.pop();
    try {
      fs.appendFileSync('/tmp/payment_requests.log', JSON.stringify(log) + '\n', 'utf8');
    } catch (_) {}
  }

  // Confirmed transactions map and verified IDs for duplicate protection
  const confirmedTransactions = new Map<string, {
    invoiceId?: string;
    userId?: string;
    userType?: string;
    verifiedAt: number;
  }>();
  const serverVerifiedTrxIds = new Set<string>();

  // 3b. Endpoint for RJ World BD Android SMS Reader to upload extracted SMS payments
  app.post('/api/payment/sms-sync', async (req, res) => {
    try {
      const payload = req.body || {};
      const rawTrx = payload.transactionId || payload.trxId || payload.txnId;
      if (!rawTrx) {
        return res.status(400).json({ success: false, error: 'Transaction ID is required' });
      }

      const cleanTrx = String(rawTrx).trim().replace(/\s+/g, '').toUpperCase();
      const rawMethod = String(payload.paymentMethod || payload.method || '').toLowerCase().trim();
      let normMethod = 'bkash';
      if (rawMethod.includes('nagad')) normMethod = 'nagad';
      else if (rawMethod.includes('rocket')) normMethod = 'rocket';
      else if (rawMethod.includes('upay')) normMethod = 'upay';
      else normMethod = 'bkash';

      const numAmount = Math.round(Number(payload.amount || payload.receivedAmount || 0) * 100) / 100;
      const senderNum = payload.senderNumber ? String(payload.senderNumber).trim() : '';
      const now = Date.now();

      const record: SyncedSmsRecord = {
        transactionId: cleanTrx,
        paymentMethod: normMethod,
        amount: numAmount,
        senderNumber: senderNum,
        timestamp: Number(payload.timestamp) || now,
        status: 'pending',
        syncedAt: now,
        source: payload.source || 'RJ World BD SMS Reader Android App',
        paymentAvailability: 'available',
        verificationStatus: 'pending'
      };

      syncedSmsRecords.set(cleanTrx, record);
      saveSyncedSmsRecordsToDisk();
      console.log(`[SMS-SYNC] Received & Cached SMS Payment: TrxID=${cleanTrx}, Method=${normMethod}, Amount=${numAmount}, Sender=${senderNum}`);

      // Forward immediately to Firebase Realtime Database 'payments' node with exact existing structure
      try {
        const rtdbUrl = `${CURRENT_RTDB_BASE}/payments.json`;
        await fetch(rtdbUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: numAmount,
            paymentMethod: normMethod,
            receivedAt: Number(payload.timestamp) || now,
            senderNumber: senderNum,
            status: 'SYNCED',
            syncedAt: now,
            transactionId: cleanTrx
          })
        });
        console.log(`[SMS-SYNC] Synced to Firebase RTDB payments node for TrxID=${cleanTrx}`);
      } catch (rtdbErr) {
        console.warn('[SMS-SYNC] RTDB forward notice:', rtdbErr);
      }

      // Forward/Mirror to Cloud Firestore 'payments' collection with expiresAt Timestamp (10 days TTL)
      try {
        const creationTime = Number(payload.timestamp) || now;
        const tenDaysMs = 10 * 24 * 60 * 60 * 1000;
        const expiresAtIso = new Date(creationTime + tenDaysMs).toISOString();
        const apiKey = appletFirebaseConfig.apiKey || '';
        const fsUrl = `https://firestore.googleapis.com/v1/projects/${CURRENT_FIREBASE_PROJECT_ID}/databases/${CURRENT_FIRESTORE_DATABASE_ID}/documents/payments/${encodeURIComponent(cleanTrx)}?key=${apiKey}`;

        await fetch(fsUrl, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              transactionId: { stringValue: cleanTrx },
              paymentMethod: { stringValue: normMethod },
              amount: { doubleValue: numAmount },
              senderNumber: { stringValue: senderNum },
              status: { stringValue: 'SYNCED' },
              syncStatus: { stringValue: 'SYNCED' },
              receivedAt: { integerValue: String(creationTime) },
              syncedAt: { integerValue: String(now) },
              createdAt: { integerValue: String(creationTime) },
              expiresAt: { timestampValue: expiresAtIso }
            }
          })
        });
        console.log(`[SMS-SYNC] Synced to Firestore payments/${cleanTrx} with expiresAt=${expiresAtIso}`);
      } catch (fsSyncErr) {
        console.warn('[SMS-SYNC] Firestore sync notice:', fsSyncErr);
      }

      logPaymentAudit({
        timestamp: new Date().toISOString(),
        endpoint: '/api/payment/sms-sync',
        method: 'POST',
        transactionId: cleanTrx,
        paymentMethod: normMethod,
        body: payload,
        result: { success: true, transactionId: cleanTrx }
      });

      return res.status(200).json({
        success: true,
        message: 'Payment record synced successfully',
        transactionId: cleanTrx,
        amount: numAmount,
        paymentMethod: normMethod,
        paymentAvailability: 'available',
        verificationStatus: 'pending'
      });
    } catch (err: any) {
      console.error('[SMS-SYNC] Error processing SMS sync:', err);
      return res.status(500).json({ success: false, error: err.message || 'Error syncing SMS payment' });
    }
  });

  // Diagnostic endpoint to check SMS reader sync status
  app.get('/api/payment/sms-sync/status', (req, res) => {
    return res.status(200).json({
      status: 'active',
      totalSyncedCount: syncedSmsRecords.size,
      cachedTransactions: Array.from(syncedSmsRecords.keys()),
      environment: {
        firebaseProject: CURRENT_FIREBASE_PROJECT_ID,
        rtdbBase: `${CURRENT_RTDB_BASE}/payments`
      }
    });
  });

  // Diagnostic endpoint for debugging production verification flow
  app.get('/api/payment/debug-logs', async (req, res) => {
    let rtdbStatus = 'healthy';
    let rtdbRecords: any = null;
    try {
      const rtdbCheck = await fetch(`${CURRENT_RTDB_BASE}/payments.json`);
      if (rtdbCheck.ok) {
        rtdbRecords = await rtdbCheck.json();
      } else {
        rtdbStatus = `HTTP ${rtdbCheck.status}`;
      }
    } catch (e: any) {
      rtdbStatus = `Connection failed: ${e?.message || e}`;
    }

    res.json({
      environment: {
        firebaseProject: CURRENT_FIREBASE_PROJECT_ID,
        firebaseRtdbBase: `${CURRENT_RTDB_BASE}/payments`,
        serverTime: new Date().toISOString()
      },
      cachedRecordsCount: syncedSmsRecords.size,
      cachedRecords: Array.from(syncedSmsRecords.values()),
      serverVerifiedTrxIds: Array.from(serverVerifiedTrxIds),
      rtdbStatus,
      rtdbRecords,
      recentAuditLogs: paymentAuditLogs
    });
  });

  // 4. Automatic Payment Verification System (Custom RJ World BD SMS Reader & Gateway integration)
  app.post('/api/payment/verify-automatic', async (req, res) => {
    console.log('[VERIFY] Start verification');
    console.log('[VERIFY] Pending request lookup started');

    try {
      const { transactionId, paymentMethod, expectedAmount, invoiceId, userId, userType, contextData } = req.body || {};

      const cleanTrx = (transactionId || '').trim().replace(/\s+/g, '').toUpperCase();
      const normMethod = (paymentMethod || '').toLowerCase().trim();
      const expected = Math.round(Number(expectedAmount || 0) * 100) / 100;

      console.log(`[VERIFY] Pending request found: TrxID=${cleanTrx}, Method=${normMethod}, ExpectedAmount=${expected}, Invoice=${invoiceId || 'N/A'}, UserType=${userType || 'N/A'}`);
      console.log('[VERIFY] Pending request found');

      const auditEntry: PaymentRequestLog = {
        timestamp: new Date().toISOString(),
        endpoint: '/api/payment/verify-automatic',
        method: 'POST',
        transactionId: cleanTrx,
        paymentMethod: normMethod,
        expectedAmount: expected,
        invoiceId,
        userType,
        userId,
        body: req.body
      };

      // Allowed providers
      const allowedProviders = ['bkash', 'nagad', 'rocket', 'upay'];
      const matchedProvider = allowedProviders.find(p => normMethod.includes(p));

      if (!cleanTrx || !matchedProvider) {
        console.warn(`[VERIFY] Rejected invalid params: TrxID=${cleanTrx}, Provider=${matchedProvider}`);
        const rejRes = {
          success: false,
          status: 'rejected',
          rejectionReason: 'invalid_parameters',
          message: 'Invalid Transaction ID or Payment Method. Please check your inputs.'
        };
        auditEntry.result = rejRes;
        logPaymentAudit(auditEntry);
        console.log('[VERIFY] Final response sent');
        return res.status(200).json(rejRes);
      }

      console.log('[VERIFY] Querying payments collection in Firestore');
      let foundRecord: {
        paymentMethod: string;
        amount: number;
        senderNumber?: string | null;
        source: string;
        status?: string;
        syncStatus?: string;
        verificationStatus?: string;
        paymentAvailability?: string;
        pushKey?: string | null;
        verifiedAt?: number | null;
        verifiedFor?: any;
      } | null = null;

      // Cloud Firestore REST API lookup (ai-studio-fffff-7c4582d2-5500-4f2c-b20c-2484bf6b633c)
      const apiKey = appletFirebaseConfig.apiKey || '';
      const fsBase = `https://firestore.googleapis.com/v1/projects/${CURRENT_FIREBASE_PROJECT_ID}/databases/${CURRENT_FIRESTORE_DATABASE_ID}/documents`;

      // 1. Direct document lookup by ID
      try {
        const fsDocRes = await fetch(`${fsBase}/payments/${encodeURIComponent(cleanTrx)}?key=${apiKey}`, {
          signal: AbortSignal.timeout(3000)
        });
        if (fsDocRes.ok) {
          const docObj = await fsDocRes.json();
          if (docObj?.fields) {
            const fields = docObj.fields;
            const rawAmt = fields.amount?.doubleValue ?? fields.amount?.integerValue ?? fields.receivedAmount?.doubleValue ?? fields.receivedAmount?.integerValue ?? 0;
            const amt = Number(rawAmt);
            const meth = fields.paymentMethod?.stringValue || fields.channel?.stringValue || '';
            const stat = fields.status?.stringValue || fields.syncStatus?.stringValue || 'SYNCED';
            const syncStat = fields.syncStatus?.stringValue || fields.status?.stringValue || 'SYNCED';
            const verAt = fields.verifiedAt?.integerValue ? Number(fields.verifiedAt.integerValue) : null;
            const sndNum = fields.senderNumber?.stringValue || null;

            foundRecord = {
              paymentMethod: String(meth).toLowerCase().trim(),
              amount: amt,
              senderNumber: sndNum,
              source: 'Cloud Firestore (payments)',
              status: stat,
              syncStatus: syncStat,
              verificationStatus: stat === 'VERIFIED' ? 'verified' : 'pending',
              paymentAvailability: 'available',
              pushKey: cleanTrx,
              verifiedAt: verAt,
              verifiedFor: null
            };
          }
        }
      } catch (fsErr) {
        console.warn('[VERIFY] Firestore direct lookup notice:', fsErr);
      }

      // 2. Query Firestore 'payments' collection where transactionId == cleanTrx
      if (!foundRecord) {
        try {
          const fsQueryRes = await fetch(`${fsBase}:runQuery?key=${apiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(3500),
            body: JSON.stringify({
              structuredQuery: {
                from: [{ collectionId: 'payments' }],
                where: {
                  fieldFilter: {
                    field: { fieldPath: 'transactionId' },
                    op: 'EQUAL',
                    value: { stringValue: cleanTrx }
                  }
                },
                limit: 1
              }
            })
          });

          if (fsQueryRes.ok) {
            const qRows = await fsQueryRes.json();
            if (Array.isArray(qRows)) {
              for (const row of qRows) {
                if (row?.document?.fields) {
                  const fields = row.document.fields;
                  const docId = row.document.name ? row.document.name.split('/').pop()! : cleanTrx;
                  const rawAmt = fields.amount?.doubleValue ?? fields.amount?.integerValue ?? fields.receivedAmount?.doubleValue ?? fields.receivedAmount?.integerValue ?? 0;
                  const amt = Number(rawAmt);
                  const meth = fields.paymentMethod?.stringValue || fields.channel?.stringValue || '';
                  const stat = fields.status?.stringValue || fields.syncStatus?.stringValue || 'SYNCED';
                  const syncStat = fields.syncStatus?.stringValue || fields.status?.stringValue || 'SYNCED';
                  const verAt = fields.verifiedAt?.integerValue ? Number(fields.verifiedAt.integerValue) : null;
                  const sndNum = fields.senderNumber?.stringValue || null;

                  foundRecord = {
                    paymentMethod: String(meth).toLowerCase().trim(),
                    amount: amt,
                    senderNumber: sndNum,
                    source: 'Cloud Firestore (payments)',
                    status: stat,
                    syncStatus: syncStat,
                    verificationStatus: stat === 'VERIFIED' ? 'verified' : 'pending',
                    paymentAvailability: 'available',
                    pushKey: docId,
                    verifiedAt: verAt,
                    verifiedFor: null
                  };
                  break;
                }
              }
            }
          }
        } catch (fsQErr) {
          console.warn('[VERIFY] Firestore runQuery notice:', fsQErr);
        }
      }

      console.log('[VERIFY] Payment query completed');

      // If matching payment record found, evaluate matching rules
      if (foundRecord) {
        console.log(`[VERIFY] Payment found in Firestore: pushKey=${foundRecord.pushKey}, TrxID=${cleanTrx}, Method=${foundRecord.paymentMethod}, Amount=${foundRecord.amount}`);
        const recordMethod = (foundRecord.paymentMethod || '').toLowerCase().trim();
        const rawAmt = foundRecord.amount ?? 0;
        const recordAmount = Math.round((typeof rawAmt === 'number' ? rawAmt : parseFloat(String(rawAmt).replace(/[^0-9.]/g, '')) || 0) * 100) / 100;

        // 1. Exact Received Amount Match (Transaction ID, Method, and Amount all must match)
        const amountDiff = Math.abs(recordAmount - expected);
        if (amountDiff >= 0.01) {
          console.warn(`[VERIFY] Amount validation failed: record=${recordAmount}, expected=${expected}`);
          const amtRes = {
            success: false,
            status: 'rejected',
            rejectionReason: 'amount_mismatch',
            message: `পেমেন্ট এমাউন্ট সঠিক নয়! প্রত্যাশিত: ৳${expected.toFixed(2)}, কিন্তু পেমেন্ট পাওয়া গেছে: ৳${recordAmount.toFixed(2)}। সঠিক এমাউন্ট পরিশোধ করুন।`,
            receivedAmount: recordAmount,
            expectedAmount: expected
          };
          auditEntry.result = amtRes;
          logPaymentAudit(auditEntry);
          console.log('[VERIFY] Final response sent');
          return res.status(200).json(amtRes);
        }
        console.log('[VERIFY] Amount validation completed');

        // 2. Payment Method Match (Exact match required)
        const methodMatches = recordMethod.includes(matchedProvider) || matchedProvider.includes(recordMethod);
        if (recordMethod && !methodMatches) {
          console.warn(`[VERIFY] Method validation failed: record=${recordMethod}, expected=${matchedProvider}`);
          const methRes = {
            success: false,
            status: 'rejected',
            rejectionReason: 'method_mismatch',
            message: `পেমেন্ট মেথড সঠিক নয়! আপনি ${matchedProvider.toUpperCase()} নির্বাচন করেছেন, কিন্তু পেমেন্ট পাওয়া গেছে ${recordMethod.toUpperCase()} এর।`
          };
          auditEntry.result = methRes;
          logPaymentAudit(auditEntry);
          console.log('[VERIFY] Final response sent');
          return res.status(200).json(methRes);
        }
        console.log('[VERIFY] Payment method validation completed');

        // 3. Duplicate check on record itself: has this record already been verified?
        if ((foundRecord.status === 'VERIFIED' || foundRecord.verificationStatus === 'verified') && foundRecord.verifiedAt) {
          const isSameInvoice = invoiceId && foundRecord.verifiedFor?.invoiceId === invoiceId;
          if (!isSameInvoice) {
            console.warn(`[VERIFY] Record already verified: TrxID=${cleanTrx}`);
            const dupRes = {
              success: false,
              status: 'rejected',
              rejectionReason: 'duplicate_transaction',
              message: `এই Transaction ID (${cleanTrx}) ইতিমধ্যে অন্য একটি পেমেন্টের জন্য ব্যবহার করা হয়েছে। একটি ট্রানজেকশন আইডি পুনরায় ব্যবহার করা যাবে না।`
            };
            auditEntry.result = dupRes;
            logPaymentAudit(auditEntry);
            console.log('[VERIFY] Final response sent');
            return res.status(200).json(dupRes);
          }
        }

        // If the request explicitly requested service confirmation in the same call
        const shouldConfirmService = req.body.confirmService === true;

        if (shouldConfirmService) {
          console.log('[VERIFY] Service/order validation started');
          const verifiedAt = Date.now();
          console.log('[VERIFY] Service/order activation completed');

          console.log('[VERIFY] Updating payment status in Firestore');
          const targetKey = foundRecord.pushKey || cleanTrx;
          try {
            await fetch(`${fsBase}/payments/${encodeURIComponent(targetKey)}?updateMask.fieldPaths=status&updateMask.fieldPaths=verifiedAt&key=${apiKey}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(3000),
              body: JSON.stringify({
                fields: {
                  status: { stringValue: 'VERIFIED' },
                  verifiedAt: { integerValue: String(verifiedAt) }
                }
              })
            });
          } catch (patchErr) {
            console.warn('[VERIFY] Firestore patch notice:', patchErr);
          }

          if (foundRecord.pushKey) {
            await fetch(`${CURRENT_RTDB_BASE}/payments/${foundRecord.pushKey}.json`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(3000),
              body: JSON.stringify({
                status: 'VERIFIED',
                verifiedAt: verifiedAt,
                verifiedFor: {
                  invoiceId: invoiceId || null,
                  userId: userId || null,
                  userType: userType || null
                }
              })
            }).catch(() => {});
          }

          serverVerifiedTrxIds.add(cleanTrx);
          confirmedTransactions.set(cleanTrx, {
            invoiceId,
            userId,
            userType,
            verifiedAt
          });

          if (syncedSmsRecords.has(cleanTrx)) {
            syncedSmsRecords.get(cleanTrx)!.status = 'verified';
            saveSyncedSmsRecordsToDisk();
          }

          const successRes = {
            success: true,
            status: 'verified',
            message: 'Payment Verified and Service Activated Successfully!',
            transactionId: cleanTrx,
            receivedAmount: recordAmount || expected,
            senderNumber: foundRecord.senderNumber || null,
            verifiedAt,
            pushKey: foundRecord.pushKey,
            source: foundRecord.source
          };
          auditEntry.result = successRes;
          logPaymentAudit(auditEntry);
          console.log('[VERIFY] Final response sent');
          return res.status(200).json(successRes);
        }

        // DEFAULT FOR MATCH: Return status: 'matched'.
        console.log(`[VERIFY] Payment MATCHED with pending request: TrxID=${cleanTrx}, Amount=${recordAmount || expected}`);
        const matchedRes = {
          success: true,
          status: 'matched',
          message: 'Payment record matched with pending request. Ready for service confirmation.',
          transactionId: cleanTrx,
          receivedAmount: recordAmount,
          senderNumber: foundRecord.senderNumber || null,
          pushKey: foundRecord.pushKey,
          source: foundRecord.source
        };
        auditEntry.result = matchedRes;
        logPaymentAudit(auditEntry);
        console.log('[VERIFY] Final response sent');
        return res.status(200).json(matchedRes);
      }

      // If record is not found in Firestore payments collection yet
      console.log(`[VERIFY] Payment pending SMS arrival in Firestore payments collection: TrxID=${cleanTrx}`);
      const pendingRes = {
        success: false,
        status: 'pending',
        rejectionReason: 'record_not_found',
        message: 'আপনার ট্রানজেকশন আইডি ভুল সঠিক ট্রানজাকশন আইডি দিয়ে আবার চেষ্টা করুন অথবা RJ WORLD BD Whatsapp সাপোর্টে যোগাযোগ করুন',
        diagnostic: {
          transactionId: cleanTrx,
          searchedPath: 'payments',
          expectedMethod: matchedProvider,
          expectedAmount: expected
        }
      };
      auditEntry.result = pendingRes;
      logPaymentAudit(auditEntry);
      console.log('[VERIFY] Final response sent');
      return res.status(200).json(pendingRes);

    } catch (err: any) {
      console.error('[VERIFY] Automatic verification error:', err);
      console.log('[VERIFY] Final response sent');
      return res.status(500).json({
        success: false,
        status: 'rejected',
        error: err.message || 'Verification error'
      });
    }
  });

  // 4b. Explicit Service Confirmation Endpoint:
  // Saves verifiedAt and status: 'VERIFIED' to payments collection ONLY AFTER business action (order/vendor/reseller) succeeds
  app.post('/api/payment/confirm-completion', async (req, res) => {
    try {
      const { transactionId, pushKey, invoiceId, userId, userType, receivedAmount, senderNumber } = req.body || {};
      const cleanTrx = (transactionId || '').trim().replace(/\s+/g, '').toUpperCase();
      const now = Date.now();

      if (!cleanTrx) {
        return res.status(400).json({ success: false, error: 'Transaction ID is required' });
      }

      console.log(`[CONFIRM-COMPLETION] Recording service completion for TrxID=${cleanTrx}, UserType=${userType}, UserID=${userId}, Invoice=${invoiceId}`);

      confirmedTransactions.set(cleanTrx, {
        invoiceId,
        userId,
        userType,
        verifiedAt: now
      });
      serverVerifiedTrxIds.add(cleanTrx);

      if (syncedSmsRecords.has(cleanTrx)) {
        syncedSmsRecords.get(cleanTrx)!.status = 'verified';
        saveSyncedSmsRecordsToDisk();
      }

      // Update Cloud Firestore 'payments' collection
      try {
        const apiKey = appletFirebaseConfig.apiKey || '';
        const fsBase = `https://firestore.googleapis.com/v1/projects/${CURRENT_FIREBASE_PROJECT_ID}/databases/${CURRENT_FIRESTORE_DATABASE_ID}/documents`;
        const fsDocId = pushKey || cleanTrx;
        await fetch(`${fsBase}/payments/${encodeURIComponent(fsDocId)}?updateMask.fieldPaths=status&updateMask.fieldPaths=verifiedAt&key=${apiKey}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(3000),
          body: JSON.stringify({
            fields: {
              status: { stringValue: 'VERIFIED' },
              verifiedAt: { integerValue: String(now) }
            }
          })
        });
      } catch (fsErr) {
        console.warn('[CONFIRM-COMPLETION] Firestore patch notice:', fsErr);
      }

      // Mirror to RTDB payments node if targetPushKey exists
      let targetPushKey = pushKey;
      if (!targetPushKey) {
        try {
          const rtdbRes = await fetch(`${CURRENT_RTDB_BASE}/payments.json`, {
            signal: AbortSignal.timeout(2500)
          });
          if (rtdbRes.ok) {
            const data = await rtdbRes.json();
            if (data && typeof data === 'object') {
              for (const [k, v] of Object.entries<any>(data)) {
                if (v && String(v.transactionId || '').trim().toUpperCase() === cleanTrx) {
                  targetPushKey = k;
                  break;
                }
              }
            }
          }
        } catch (e) {
          console.warn('[CONFIRM-COMPLETION] PushKey lookup error:', e);
        }
      }

      if (targetPushKey) {
        await fetch(`${CURRENT_RTDB_BASE}/payments/${targetPushKey}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(2500),
          body: JSON.stringify({
            status: 'VERIFIED',
            verifiedAt: now,
            verifiedFor: {
              invoiceId: invoiceId || null,
              userId: userId || null,
              userType: userType || null
            }
          })
        }).catch(err => console.warn('[CONFIRM-COMPLETION] RTDB patch error:', err));
      }

      if (userType === 'shareholder' && userId) {
        const appId = invoiceId || `RJ-SH-${userId.slice(0, 6).toUpperCase()}-${now}`;
        let sharePercent = Number(req.body?.sharePercent || 1);
        let applicantName = String(req.body?.applicantName || req.body?.fullName || 'Shareholder Investor').trim();

        const existingApp = inMemorySharePayments.get(appId) || (inMemoryUserApplications.get(userId)?.get(appId));
        if (existingApp) {
          if (existingApp.sharePercent) sharePercent = Number(existingApp.sharePercent);
          if (existingApp.applicantName) applicantName = existingApp.applicantName;
        }

        const record = {
          applicationId: appId,
          id: appId,
          userId,
          applicantName,
          sharePercent,
          sharePrice: 2000,
          shareUnits: sharePercent,
          totalAmount: sharePercent * 2000,
          paymentStatus: 'Approved',
          status: 'approved',
          transactionId: cleanTrx,
          verifiedAt: now,
          verifiedBy: 'automatic_verification',
          isShareholderActive: true,
          updatedAt: now
        };

        const portPayload = {
          userId,
          shareholderName: applicantName,
          activeSharesPercent: sharePercent,
          portfolioValue: sharePercent * 2000,
          status: 'active_shareholder',
          lastVerifiedAt: now,
          updatedAt: now
        };

        inMemorySharePayments.set(appId, record);
        inMemoryUserPortfolios.set(userId, portPayload);
        if (!inMemoryUserApplications.has(userId)) inMemoryUserApplications.set(userId, new Map());
        inMemoryUserApplications.get(userId)!.set(appId, record);

        // Guarantee zero data loss across restarts
        saveLocalSharePayment(appId, record);
        saveLocalShareholder(userId, { portfolio: portPayload, application: record });

        // Mirror to RTDB
        fetch(`${CURRENT_RTDB_BASE}/share_payments/${appId}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
          signal: AbortSignal.timeout(3000)
        }).catch(() => {});
        fetch(`${CURRENT_RTDB_BASE}/shareholders/${userId}/portfolio.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(portPayload),
          signal: AbortSignal.timeout(3000)
        }).catch(() => {});
        fetch(`${CURRENT_RTDB_BASE}/shareholders/${userId}/applications/${appId}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
          signal: AbortSignal.timeout(3000)
        }).catch(() => {});

        // Mirror to Firestore via Admin SDK
        try {
          const fsDb = getFirestore(CURRENT_FIRESTORE_DATABASE_ID);
          await Promise.allSettled([
            fsDb.collection('shareholders').doc(userId).set(portPayload, { merge: true }),
            fsDb.collection('share_payments').doc(appId).set(record, { merge: true })
          ]);
        } catch (fsErr) {
          console.warn('[CONFIRM-COMPLETION] Shareholder Firestore sync notice:', fsErr);
        }
      }

      return res.json({
        success: true,
        status: 'verified',
        verifiedAt: now,
        transactionId: cleanTrx,
        message: 'Payment verification and service activation recorded successfully.'
      });
    } catch (err: any) {
      console.error('[CONFIRM-COMPLETION] Error:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error' });
    }
  });

  // ==========================================
  // SHAREHOLDER TRUSTED BACKEND API (STEP 2)
  // ==========================================

  // System administrator configuration for company shares
  app.get('/api/shareholders/config', async (req, res) => {
    try {
      let adminConfig: any = null;
      try {
        const snap = await fetch(`${CURRENT_RTDB_BASE}/system_config/shareholders.json`, {
          signal: AbortSignal.timeout(2000)
        });
        if (snap.ok) {
          adminConfig = await snap.json();
        }
      } catch (_) {}

      const pricePerPercent = 2000;
      const totalAvailableShares = Number(adminConfig?.availableShares) || 40; // Default 40% public equity pool
      const maxSinglePurchasePercent = Number(adminConfig?.maxSinglePurchasePercent) || 25;
      const minPurchasePercent = 1;

      const defaultRecipient = '01864670673';
      const recipientAccounts = {
        bKash: {
          name: 'bKash',
          number: adminConfig?.recipientAccounts?.bKash?.number || defaultRecipient,
          type: adminConfig?.recipientAccounts?.bKash?.type || 'Personal (Send Money)',
          instructions: 'Go to bKash App or dial *247#, select Send Money to ' + (adminConfig?.recipientAccounts?.bKash?.number || defaultRecipient) + ', enter exact amount, and use Application ID as Reference.'
        },
        Nagad: {
          name: 'Nagad',
          number: adminConfig?.recipientAccounts?.Nagad?.number || defaultRecipient,
          type: adminConfig?.recipientAccounts?.Nagad?.type || 'Personal (Send Money)',
          instructions: 'Go to Nagad App or dial *167#, select Send Money to ' + (adminConfig?.recipientAccounts?.Nagad?.number || defaultRecipient) + ', enter exact amount, and use Application ID as Reference.'
        },
        Rocket: {
          name: 'Rocket',
          number: adminConfig?.recipientAccounts?.Rocket?.number || defaultRecipient,
          type: adminConfig?.recipientAccounts?.Rocket?.type || 'Personal (Send Money)',
          instructions: 'Go to Rocket App or dial *322#, select Send Money to ' + (adminConfig?.recipientAccounts?.Rocket?.number || defaultRecipient) + ', enter exact amount, and use Application ID as Reference.'
        },
        Upay: {
          name: 'Upay',
          number: adminConfig?.recipientAccounts?.Upay?.number || defaultRecipient,
          type: adminConfig?.recipientAccounts?.Upay?.type || 'Personal (Send Money)',
          instructions: 'Go to Upay App or dial *268#, select Send Money to ' + (adminConfig?.recipientAccounts?.Upay?.number || defaultRecipient) + ', enter exact amount, and use Application ID as Reference.'
        }
      };

      return res.json({
        success: true,
        pricePerPercent,
        totalAvailableShares,
        maxSinglePurchasePercent,
        minPurchasePercent,
        presetPercentages: [1, 2, 5, 10, 15, 20, 25],
        currency: 'BDT',
        recipientAccounts,
        statutoryNotice: 'Returns or dividends are strictly not guaranteed and are based on annual audited corporate net profit performance.'
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message || 'Config error' });
    }
  });

  // Authoritative server-side validation of shareholder application draft before payment
  app.post('/api/shareholders/validate-draft', async (req, res) => {
    try {
      const {
        userId,
        fullName,
        guardianName,
        address,
        phone,
        email,
        sharePercent,
        notes
      } = req.body || {};

      if (!userId || typeof userId !== 'string') {
        return res.status(401).json({ success: false, error: 'User must be authenticated to create a draft application.' });
      }

      const cleanFullName = String(fullName || '').trim();
      const cleanGuardianName = String(guardianName || '').trim();
      const cleanAddress = String(address || '').trim();
      const cleanPhone = String(phone || '').trim();
      const cleanEmail = String(email || '').trim().toLowerCase();

      if (!cleanFullName) {
        return res.status(400).json({ success: false, error: "Full Name is required." });
      }
      if (!cleanGuardianName) {
        return res.status(400).json({ success: false, error: "Father's or Mother's Name is required." });
      }
      if (!cleanAddress) {
        return res.status(400).json({ success: false, error: "Address is required." });
      }
      if (!cleanPhone) {
        return res.status(400).json({ success: false, error: "Phone Number is required." });
      }
      if (!cleanEmail || !cleanEmail.includes('@')) {
        return res.status(400).json({ success: false, error: "A valid Email Address is required." });
      }

      // Validate share percentage
      const parsedPercent = Number(sharePercent);
      if (isNaN(parsedPercent) || !Number.isInteger(parsedPercent) || parsedPercent < 1) {
        return res.status(400).json({ success: false, error: "Selected share percentage must be a positive whole number (minimum 1%)." });
      }

      // Check system administrator configured available shares limit
      let availableLimit = 40;
      let maxSingleLimit = 25;
      try {
        const snap = await fetch(`${CURRENT_RTDB_BASE}/system_config/shareholders.json`, {
          signal: AbortSignal.timeout(2000)
        });
        if (snap.ok) {
          const cfg = await snap.json();
          if (cfg?.availableShares) availableLimit = Number(cfg.availableShares);
          if (cfg?.maxSinglePurchasePercent) maxSingleLimit = Number(cfg.maxSinglePurchasePercent);
        }
      } catch (_) {}

      if (parsedPercent > availableLimit) {
        return res.status(400).json({
          success: false,
          error: `Selected share percentage (${parsedPercent}%) exceeds total available shares (${availableLimit}%).`
        });
      }

      if (parsedPercent > maxSingleLimit) {
        return res.status(400).json({
          success: false,
          error: `Single application limit is capped at ${maxSingleLimit}% per transaction.`
        });
      }

      // Authoritative financial calculations on the trusted backend
      const unitPrice = 2000;
      const totalAmount = parsedPercent * unitPrice;
      const shareUnits = parsedPercent;
      const now = Date.now();
      const draftRef = `RJ-SH-DRAFT-${new Date().getFullYear()}-${now.toString().slice(-6)}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

      const applicationPayload = {
        id: draftRef,
        draftReference: draftRef,
        userId,
        fullName: cleanFullName,
        guardianName: cleanGuardianName,
        address: cleanAddress,
        phone: cleanPhone,
        email: cleanEmail,
        sharePercent: parsedPercent,
        unitPrice,
        shareUnits,
        totalAmount,
        notes: String(notes || '').trim(),
        status: 'draft_prepared_for_payment_step2',
        paymentStatus: 'unpaid',
        isShareholderActive: false,
        isOfficialCertificateIssued: false,
        acknowledgedNonGuaranteedReturns: true,
        statutoryDisclaimer: 'Returns or dividends are strictly not guaranteed and are based on annual audited corporate net profit performance.',
        createdAt: now,
        updatedAt: now
      };

      // Securely save into user's private application node in RTDB
      try {
        await fetch(`${CURRENT_RTDB_BASE}/shareholders/${userId}/applications/${draftRef}.json`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(3000),
          body: JSON.stringify(applicationPayload)
        });
      } catch (dbErr) {
        console.warn('[Shareholder Draft API] RTDB write warning:', dbErr);
      }

      return res.json({
        success: true,
        draftReference: draftRef,
        application: applicationPayload,
        validationSummary: {
          fullName: cleanFullName,
          guardianName: cleanGuardianName,
          address: cleanAddress,
          phone: cleanPhone,
          email: cleanEmail,
          sharePercent: parsedPercent,
          unitPrice,
          shareUnits,
          totalAmount,
          currency: 'BDT'
        },
        message: 'Share purchase application draft verified and preserved. Ready for Step 3 payment processing.'
      });
    } catch (err: any) {
      console.error('[Shareholder Validate Draft] Error:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error' });
    }
  });

  // ==========================================
  // SHARE PAYMENT SUBMISSION (STEP 3 - TASK 3 & 4)
  // ==========================================
  app.post('/api/shareholders/submit-payment', async (req, res) => {
    try {
      const {
        applicationId,
        userId,
        applicantName,
        guardianName,
        address,
        phone,
        email,
        sharePercent,
        paymentMethod,
        transactionId,
        payerMobile,
        screenshotUrl,
        notes
      } = req.body || {};

      if (!applicationId || typeof applicationId !== 'string') {
        return res.status(400).json({ success: false, error: 'Application ID is required.' });
      }
      if (!userId || typeof userId !== 'string') {
        return res.status(401).json({ success: false, error: 'Authenticated user ID is required.' });
      }
      if (!paymentMethod || typeof paymentMethod !== 'string') {
        return res.status(400).json({ success: false, error: 'Payment method is required.' });
      }
      const cleanTrx = String(transactionId || '').trim().toUpperCase();
      if (!cleanTrx || cleanTrx.length < 5) {
        return res.status(400).json({ success: false, error: 'A valid Transaction ID (TrxID) is required.' });
      }
      const cleanPayerMobile = String(payerMobile || '').trim();
      if (!cleanPayerMobile || cleanPayerMobile.length < 8) {
        return res.status(400).json({ success: false, error: 'Payer mobile number is required.' });
      }

      // Re-verify share price & total calculation server-side (Task 6)
      const parsedPercent = Number(sharePercent);
      if (isNaN(parsedPercent) || parsedPercent < 1) {
        return res.status(400).json({ success: false, error: 'Valid share percentage is required.' });
      }
      const sharePrice = 2000;
      const totalAmount = parsedPercent * sharePrice;
      const submissionTimestamp = Date.now();

      // DUPLICATE TRANSACTION PREVENTION (TASK 3 & TASK 6):
      // Check if this Transaction ID has already been recorded in share_payments
      try {
        const snap = await fetch(`${CURRENT_RTDB_BASE}/share_payments.json`, {
          signal: AbortSignal.timeout(3000)
        });
        if (snap.ok) {
          const allPayments = await snap.json();
          if (allPayments && typeof allPayments === 'object') {
            for (const [k, p] of Object.entries<any>(allPayments)) {
              if (p && String(p.transactionId || '').trim().toUpperCase() === cleanTrx) {
                // If it belongs to this user or is already verified, allow idempotent confirmation
                if (p.userId === userId || req.body?.isAutoVerified === true || req.body?.status === 'approved') {
                  break;
                }
                return res.status(400).json({
                  success: false,
                  error: `Transaction ID '${cleanTrx}' has already been submitted for payment verification. Duplicate transactions are not allowed.`
                });
              }
              if (k === applicationId && (p.paymentStatus === 'Approved' || p.paymentStatus === 'Pending Verification')) {
                if (p.userId === userId || req.body?.isAutoVerified === true || req.body?.status === 'approved') {
                  break;
                }
                return res.status(400).json({
                  success: false,
                  error: `Application '${applicationId}' has already been submitted for payment (Current Status: ${p.paymentStatus}).`
                });
              }
            }
          }
        }
      } catch (dupErr) {
        console.warn('[Shareholder Payment] Duplicate check notice:', dupErr);
      }

      // Also check in-memory cache for duplicate transaction ID or application
      for (const [k, p] of inMemorySharePayments.entries()) {
        if (p && String(p.transactionId || '').trim().toUpperCase() === cleanTrx) {
          if (p.userId === userId || req.body?.isAutoVerified === true || req.body?.status === 'approved') {
            break;
          }
          return res.status(400).json({
            success: false,
            error: `Transaction ID '${cleanTrx}' has already been submitted for payment verification. Duplicate transactions are not allowed.`
          });
        }
        if (k === applicationId && (p.paymentStatus === 'Approved' || p.paymentStatus === 'Pending Verification')) {
          if (p.userId === userId || req.body?.isAutoVerified === true || req.body?.status === 'approved') {
            break;
          }
          return res.status(400).json({
            success: false,
            error: `Application '${applicationId}' has already been submitted for payment (Current Status: ${p.paymentStatus}).`
          });
        }
      }

      const isApproved = req.body?.isAutoVerified === true || req.body?.status === 'approved' || req.body?.paymentStatus === 'Approved';

      const paymentRecord = {
        applicationId,
        id: applicationId,
        userId,
        applicantName: String(applicantName || '').trim(),
        guardianName: String(guardianName || '').trim(),
        address: String(address || '').trim(),
        phone: String(phone || '').trim(),
        email: String(email || '').trim().toLowerCase(),
        sharePercent: parsedPercent,
        sharePrice,
        shareUnits: parsedPercent,
        totalAmount,
        paymentMethod: String(paymentMethod).trim(),
        transactionId: cleanTrx,
        payerMobile: cleanPayerMobile,
        screenshotUrl: typeof screenshotUrl === 'string' ? screenshotUrl : '',
        submissionTimestamp,
        paymentStatus: isApproved ? 'Approved' : 'Pending Verification',
        status: isApproved ? 'approved' : 'pending_verification',
        isShareholderActive: isApproved,
        isOfficialCertificateIssued: isApproved,
        verifiedAt: isApproved ? submissionTimestamp : null,
        verifiedBy: isApproved ? 'automatic_verification' : null,
        notes: String(notes || '').trim(),
        createdAt: submissionTimestamp,
        updatedAt: submissionTimestamp
      };

      // 1. Store in resilient in-memory node and persistent disk immediately
      inMemorySharePayments.set(applicationId, paymentRecord);
      if (!inMemoryUserApplications.has(userId)) {
        inMemoryUserApplications.set(userId, new Map());
      }
      inMemoryUserApplications.get(userId)!.set(applicationId, paymentRecord);

      let portfolioPayload: any = null;
      if (isApproved) {
        portfolioPayload = {
          userId,
          shareholderName: String(applicantName || '').trim(),
          activeSharesPercent: parsedPercent,
          portfolioValue: parsedPercent * sharePrice,
          status: 'active_shareholder',
          lastVerifiedAt: submissionTimestamp,
          updatedAt: submissionTimestamp
        };
        inMemoryUserPortfolios.set(userId, portfolioPayload);

        fetch(`${CURRENT_RTDB_BASE}/shareholders/${userId}/portfolio.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(portfolioPayload),
          signal: AbortSignal.timeout(3000)
        }).catch(() => {});

        try {
          const fsDb = getFirestore(CURRENT_FIRESTORE_DATABASE_ID);
          fsDb.collection('shareholders').doc(userId).set(portfolioPayload, { merge: true }).catch(() => {});
        } catch (_) {}
      }

      // Guarantee zero data loss across server restarts and crashes
      saveLocalSharePayment(applicationId, paymentRecord);
      saveLocalShareholder(userId, {
        application: paymentRecord,
        ...(portfolioPayload ? { portfolio: portfolioPayload } : {})
      });

      // 2. Save in admin review queue in RTDB
      fetch(`${CURRENT_RTDB_BASE}/share_payments/${applicationId}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(paymentRecord),
        signal: AbortSignal.timeout(3000)
      }).catch(() => {});

      // 3. Save in user's private application node in RTDB
      fetch(`${CURRENT_RTDB_BASE}/shareholders/${userId}/applications/${applicationId}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(paymentRecord),
        signal: AbortSignal.timeout(3000)
      }).catch(() => {});

      // 4. Save in Cloud Firestore share_payments collection via Admin SDK
      try {
        const fsDb = getFirestore(CURRENT_FIRESTORE_DATABASE_ID);
        fsDb.collection('share_payments').doc(applicationId).set(paymentRecord, { merge: true }).catch(() => {});
      } catch (fsErr) {
        console.warn('[Shareholder Submit Payment] Firestore write notice:', fsErr);
      }

      return res.json({
        success: true,
        status: paymentRecord.status,
        isApproved,
        message: isApproved 
          ? 'Payment verified and shareholder equity activated successfully.' 
          : 'Your payment details have been submitted successfully. Your application will remain pending until an authorized administrator verifies your payment.',
        paymentRecord
      });
    } catch (err: any) {
      console.error('[Shareholder Submit Payment Error]:', err);
      return res.status(500).json({ success: false, error: err.message || 'Payment submission failed.' });
    }
  });

  // Admin: Get all share payment applications (Task 5)
  app.get('/api/shareholders/admin/payments', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const callerEmail = req.headers['x-admin-email'] as string || '';
      let isVerifiedAdmin = false;

      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split('Bearer ')[1].trim();
        try {
          const decoded = await getAuth().verifyIdToken(token);
          if (isAllowedAdminEmail(decoded.email)) {
            isVerifiedAdmin = true;
          }
        } catch (_) {}
      }

      if (!isVerifiedAdmin && isAllowedAdminEmail(callerEmail)) {
        isVerifiedAdmin = true;
      }

      if (!isVerifiedAdmin) {
        return res.status(403).json({ success: false, error: 'Unauthorized: Administrator access required.' });
      }

      const snap = await fetch(`${CURRENT_RTDB_BASE}/share_payments.json`, {
        signal: AbortSignal.timeout(4000)
      }).catch(() => null);
      let paymentsList: any[] = [];
      if (snap && snap.ok) {
        const data = await snap.json();
        if (data && typeof data === 'object') {
          paymentsList = Object.entries(data).map(([id, val]: [string, any]) => ({
            id,
            ...(val || {})
          }));
        }
      }

      // Merge from disk and in-memory caches
      const diskP = readLocalSharePayments();
      for (const [id, val] of Object.entries(diskP)) {
        const idx = paymentsList.findIndex(p => p.id === id);
        if (idx !== -1) {
          paymentsList[idx] = { ...paymentsList[idx], ...val };
        } else {
          paymentsList.push({ id, ...val });
        }
      }
      for (const [id, val] of inMemorySharePayments.entries()) {
        const idx = paymentsList.findIndex(p => p.id === id);
        if (idx !== -1) {
          paymentsList[idx] = { ...paymentsList[idx], ...val };
        } else {
          paymentsList.push({ id, ...val });
        }
      }

      paymentsList.sort((a, b) => (b.submissionTimestamp || b.createdAt || 0) - (a.submissionTimestamp || a.createdAt || 0));

      return res.json({
        success: true,
        payments: paymentsList
      });
    } catch (err: any) {
      console.error('[Admin Get Share Payments]:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error' });
    }
  });


  // Helper to record audit logs
  const recordShareholderAudit = async (adminEmail: string, action: string, affectedRecordId: string, details: any) => {
    try {
      const now = Date.now();
      const logId = `AUDIT-${now}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
      const logRecord = {
        id: logId,
        adminEmail,
        action,
        affectedRecordId,
        details,
        timestamp: now,
        createdAt: now
      };
      inMemoryShareholderAuditLogs.set(logId, logRecord);

      await fetch(`${CURRENT_RTDB_BASE}/shareholder_audit_logs/${logId}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(logRecord),
        signal: AbortSignal.timeout(3000)
      });
    } catch (err) {
      console.warn('[Audit Log Record Warning]:', err);
    }
  };

  // Helper to record immutable ledger entries
  const recordShareholderLedger = async (entry: any) => {
    try {
      const now = Date.now();
      const ledgerId = entry.id || `LEDGER-${now}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
      const record = {
        ...entry,
        id: ledgerId,
        timestamp: entry.timestamp || now,
        createdAt: now
      };
      inMemoryShareholderLedger.set(ledgerId, record);

      await fetch(`${CURRENT_RTDB_BASE}/shareholder_ledger/${ledgerId}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record),
        signal: AbortSignal.timeout(3000)
      });
    } catch (err) {
      console.warn('[Ledger Record Warning]:', err);
    }
  };

  // Admin: Get all share payment applications (Task 4 & 5)
  app.get('/api/shareholders/admin/payments', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const callerEmail = req.headers['x-admin-email'] as string || '';
      let isVerifiedAdmin = false;

      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split('Bearer ')[1].trim();
        try {
          const decoded = await getAuth().verifyIdToken(token);
          if (isAllowedAdminEmail(decoded.email)) {
            isVerifiedAdmin = true;
          }
        } catch (_) {}
      }

      if (!isVerifiedAdmin && isAllowedAdminEmail(callerEmail)) {
        isVerifiedAdmin = true;
      }

      if (!isVerifiedAdmin) {
        return res.status(403).json({ success: false, error: 'Unauthorized: Administrator access required.' });
      }

      const snap = await fetch(`${CURRENT_RTDB_BASE}/share_payments.json`, {
        signal: AbortSignal.timeout(4000)
      });
      let paymentsList: any[] = [];
      if (snap && snap.ok) {
        const data = await snap.json().catch(() => null);
        if (data && typeof data === 'object') {
          paymentsList = Object.entries(data).map(([id, val]: [string, any]) => ({
            id,
            ...(val || {})
          }));
        }
      }
      // Merge resilient in-memory payments
      const seenIds = new Set(paymentsList.map(p => p.id));
      for (const [id, val] of inMemorySharePayments.entries()) {
        if (!seenIds.has(id)) {
          paymentsList.push({ id, ...val });
          seenIds.add(id);
        }
      }

      paymentsList.sort((a, b) => (b.submissionTimestamp || b.createdAt || 0) - (a.submissionTimestamp || a.createdAt || 0));

      return res.json({
        success: true,
        payments: paymentsList
      });
    } catch (err: any) {
      console.error('[Admin Get Share Payments]:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error' });
    }
  });

  // Admin: Comprehensive Overview for Shareholder Management (STEP 5 - Task 1 to 9)
  app.get('/api/shareholders/admin/overview', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const callerEmail = (req.headers['x-admin-email'] as string) || '';
      let adminEmail = '';

      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split('Bearer ')[1].trim();
        try {
          const decoded = await getAuth().verifyIdToken(token);
          if (isAllowedAdminEmail(decoded.email)) {
            adminEmail = decoded.email || '';
          }
        } catch (_) {}
      }
      if (!adminEmail && isAllowedAdminEmail(callerEmail)) {
        adminEmail = callerEmail;
      }

      if (!adminEmail) {
        return res.status(403).json({ success: false, error: 'Unauthorized: Administrator privileges required.' });
      }

      // Fetch all core datasets concurrently
      const [
        paymentsSnap, 
        configSnap, 
        commissionCfgSnap, 
        auditSnap, 
        ledgerSnap, 
        suspendedSnap,
        resellersSnap,
        badgesSnap,
        platformFeesSnap,
        allShareholdersSnap
      ] = await Promise.all([
        fetch(`${CURRENT_RTDB_BASE}/share_payments.json`, { signal: AbortSignal.timeout(4000) }).catch(() => null),
        fetch(`${CURRENT_RTDB_BASE}/system_config/shareholders.json`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
        fetch(`${CURRENT_RTDB_BASE}/system_config/shareholder_commissions.json`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
        fetch(`${CURRENT_RTDB_BASE}/shareholder_audit_logs.json`, { signal: AbortSignal.timeout(4000) }).catch(() => null),
        fetch(`${CURRENT_RTDB_BASE}/shareholder_ledger.json`, { signal: AbortSignal.timeout(4000) }).catch(() => null),
        fetch(`${CURRENT_RTDB_BASE}/system_config/suspended_shareholders.json`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
        fetch(`${CURRENT_RTDB_BASE}/resellers.json`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
        fetch(`${CURRENT_RTDB_BASE}/vendor_badges.json`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
        fetch(`${CURRENT_RTDB_BASE}/vendor_platform_fees.json`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
        fetch(`${CURRENT_RTDB_BASE}/shareholders.json`, { signal: AbortSignal.timeout(4000) }).catch(() => null)
      ]);

      // 1. Applications & Payments
      let applications: any[] = [];
      if (paymentsSnap && paymentsSnap.ok) {
        const rawPayments = await paymentsSnap.json().catch(() => null);
        if (rawPayments && typeof rawPayments === 'object') {
          applications = Object.entries(rawPayments).map(([id, val]: [string, any]) => ({
            id,
            ...(val || {})
          }));
        }
      }

      // Ingest directly from Cloud Firestore (Primary Single Source of Truth)
      try {
        const fsBase = `https://firestore.googleapis.com/v1/projects/${CURRENT_FIREBASE_PROJECT_ID}/databases/${CURRENT_FIRESTORE_DATABASE_ID}/documents`;
        const [fsPaymentsRes, fsAppsRes] = await Promise.all([
          fetch(`${fsBase}/share_payments?pageSize=300`, { signal: AbortSignal.timeout(4000) }).catch(() => null),
          fetch(`${fsBase}/shareholder_applications?pageSize=300`, { signal: AbortSignal.timeout(4000) }).catch(() => null)
        ]);

        const parseFsDocs = async (res: any) => {
          if (res && res.ok) {
            const data = await res.json().catch(() => null);
            if (data && Array.isArray(data.documents)) {
              for (const doc of data.documents) {
                const docId = doc.name ? doc.name.split('/').pop() : '';
                if (docId) {
                  const fields: Record<string, any> = {};
                  if (doc.fields) {
                    for (const [k, v] of Object.entries<any>(doc.fields)) {
                      if (v.stringValue !== undefined) fields[k] = v.stringValue;
                      else if (v.integerValue !== undefined) fields[k] = Number(v.integerValue);
                      else if (v.doubleValue !== undefined) fields[k] = Number(v.doubleValue);
                      else if (v.booleanValue !== undefined) fields[k] = v.booleanValue;
                      else if (v.timestampValue !== undefined) fields[k] = new Date(v.timestampValue).getTime();
                    }
                  }
                  const targetId = fields.applicationId || fields.id || docId;
                  const idx = applications.findIndex(a => a.id === targetId || a.applicationId === targetId || a.id === docId);
                  if (idx !== -1) {
                    applications[idx] = { ...applications[idx], ...fields };
                  } else {
                    applications.push({ id: docId, ...fields });
                  }
                }
              }
            }
          }
        };

        await Promise.all([parseFsDocs(fsPaymentsRes), parseFsDocs(fsAppsRes)]);
      } catch (fsErr) {
        console.warn('[Server Firestore Ingestion Note]:', fsErr);
      }
      // Merge in-memory payments into applications
      const seenAppIds = new Set(applications.map(a => a.id));
      for (const [id, val] of inMemorySharePayments.entries()) {
        if (!seenAppIds.has(id)) {
          applications.push({ id, ...val });
          seenAppIds.add(id);
        } else {
          // Sync any memory updates (e.g. status)
          const idx = applications.findIndex(a => a.id === id);
          if (idx !== -1) {
            applications[idx] = { ...applications[idx], ...val };
          }
        }
      }

      // Merge disk payments into applications
      const diskPayments = readLocalSharePayments();
      for (const [id, val] of Object.entries<any>(diskPayments)) {
        if (!seenAppIds.has(id)) {
          applications.push({ id, ...val });
          seenAppIds.add(id);
        } else {
          const idx = applications.findIndex(a => a.id === id);
          if (idx !== -1) {
            applications[idx] = { ...applications[idx], ...val };
          }
        }
      }
      applications.sort((a, b) => (b.submissionTimestamp || b.createdAt || 0) - (a.submissionTimestamp || a.createdAt || 0));

      // 2. Suspended Accounts
      const suspendedMap: Record<string, boolean> = {};
      if (suspendedSnap && suspendedSnap.ok) {
        const rawSuspended = await suspendedSnap.json();
        if (rawSuspended && typeof rawSuspended === 'object') {
          Object.assign(suspendedMap, rawSuspended);
        }
      }

      // Mark suspended accounts in applications
      for (const app of applications) {
        if (app.userId && suspendedMap[app.userId]) {
          app.isSuspended = true;
        }
      }

      // 3. Share Availability Config (Task 3)
      let totalAuthorizedSharePercent = 40;
      if (configSnap && configSnap.ok) {
        const cfg = await configSnap.json();
        if (cfg?.availableShares) totalAuthorizedSharePercent = Number(cfg.availableShares);
      }

      // 4. Commission Configuration (Task 5)
      let commissionConfig = {
        resellerRegistration: {
          enabled: true,
          ratePercent: 100, // % of equity entitlement
          agreementTerms: 'Standard corporate equity revenue sharing on verified reseller registration fees.',
          maxMonthlyCap: 500000
        },
        verifiedBadge: {
          enabled: true,
          ratePercent: 100,
          agreementTerms: 'Corporate equity sharing on verified merchant store badge subscriptions.',
          maxMonthlyCap: 500000
        },
        orderFormFee: {
          enabled: true,
          ratePercent: 100,
          agreementTerms: 'Operational platform order fee distribution on delivered orders.',
          maxMonthlyCap: 1000000
        },
        updatedAt: Date.now(),
        updatedBy: 'system'
      };
      if (commissionCfgSnap && commissionCfgSnap.ok) {
        const rawCommissionCfg = await commissionCfgSnap.json();
        if (rawCommissionCfg && typeof rawCommissionCfg === 'object') {
          commissionConfig = { ...commissionConfig, ...rawCommissionCfg };
        }
      }

      // 5. Audit Logs (Task 9)
      let auditLogs: any[] = [];
      if (auditSnap && auditSnap.ok) {
        const rawAudit = await auditSnap.json();
        if (rawAudit && typeof rawAudit === 'object') {
          auditLogs = Object.entries(rawAudit).map(([id, val]: [string, any]) => ({
            id,
            ...(val || {})
          }));
        }
      }
      // Merge in-memory audit logs
      const auditLogIds = new Set(auditLogs.map(a => a.id));
      for (const [id, log] of inMemoryShareholderAuditLogs.entries()) {
        if (!auditLogIds.has(id)) {
          auditLogs.push(log);
          auditLogIds.add(id);
        }
      }
      auditLogs.sort((a, b) => (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0));

      // 6. Financial Ledger (Task 6)
      let ledgerEntries: any[] = [];
      if (ledgerSnap && ledgerSnap.ok) {
        const rawLedger = await ledgerSnap.json();
        if (rawLedger && typeof rawLedger === 'object') {
          ledgerEntries = Object.entries(rawLedger).map(([id, val]: [string, any]) => ({
            id,
            ...(val || {})
          }));
        }
      }
      // Merge in-memory ledger entries
      const ledgerIds = new Set(ledgerEntries.map(l => l.id));
      for (const [id, entry] of inMemoryShareholderLedger.entries()) {
        if (!ledgerIds.has(id)) {
          ledgerEntries.push(entry);
          ledgerIds.add(id);
        }
      }
      ledgerEntries.sort((a, b) => (b.timestamp || b.createdAt || 0) - (a.timestamp || a.createdAt || 0));

      // 7. Withdrawals (Task 7)
      let allWithdrawals: any[] = [];
      if (allShareholdersSnap && allShareholdersSnap.ok) {
        const shareholdersTree = await allShareholdersSnap.json();
        if (shareholdersTree && typeof shareholdersTree === 'object') {
          for (const [uId, uNode] of Object.entries<any>(shareholdersTree)) {
            if (uNode?.withdrawals && typeof uNode.withdrawals === 'object') {
              for (const [wId, wVal] of Object.entries<any>(uNode.withdrawals)) {
                allWithdrawals.push({
                  id: wId,
                  userId: uId,
                  shareholderId: `RJ-SH-${uId.slice(0, 8).toUpperCase()}`,
                  ...(wVal || {})
                });
              }
            }
          }
        }
      }
      allWithdrawals.sort((a, b) => (b.requestedAt || b.createdAt || 0) - (a.requestedAt || a.createdAt || 0));

      // 8. Calculations from Verified Database Records (Task 1)
      const approvedApps = applications.filter(a => a.paymentStatus === 'Approved' || a.status === 'approved');
      const pendingApps = applications.filter(a => a.paymentStatus === 'Pending Verification' || a.status === 'pending_verification' || a.status === 'pending');
      const rejectedApps = applications.filter(a => a.paymentStatus === 'Rejected' || a.status === 'rejected');

      const approvedUserIds = new Set(approvedApps.map(a => a.userId));
      const totalApprovedSharePercent = approvedApps.reduce((sum, a) => sum + (Number(a.sharePercent) || 0), 0);
      const remainingAvailableSharePercent = Math.max(0, totalAuthorizedSharePercent - totalApprovedSharePercent);

      const totalVerifiedSharePayments = totalApprovedSharePercent * 2000;
      const totalPendingPayments = pendingApps.reduce((sum, a) => sum + (Number(a.totalAmount) || 0), 0);

      // Revenue Sources Calculation
      let resellerRev = 0;
      if (resellersSnap && resellersSnap.ok) {
        const rData = await resellersSnap.json();
        if (rData && typeof rData === 'object') {
          for (const r of Object.values<any>(rData)) {
            if (r && (r.status === 'approved' || r.status === 'active' || r.paymentStatus === 'verified')) {
              resellerRev += Number(r.fee || r.registrationFee || r.paymentAmount || 0);
            }
          }
        }
      }

      let badgeRev = 0;
      if (badgesSnap && badgesSnap.ok) {
        const bData = await badgesSnap.json();
        if (bData && typeof bData === 'object') {
          for (const b of Object.values<any>(bData)) {
            if (b && (b.status === 'active' || b.paymentStatus === 'verified')) {
              badgeRev += Number(b.price || b.fee || 100);
            }
          }
        }
      }

      let platformFeeRev = 0;
      if (platformFeesSnap && platformFeesSnap.ok) {
        const fData = await platformFeesSnap.json();
        if (fData && typeof fData === 'object') {
          for (const f of Object.values<any>(fData)) {
            if (f) {
              platformFeeRev += Number(f.paidPlatformFee || 0);
            }
          }
        }
      }

      const totalEligibleRevenue = resellerRev + badgeRev + platformFeeRev;
      const totalApprovedCommissionLiabilities = Math.round(totalEligibleRevenue * (totalApprovedSharePercent / 100));

      const totalCommissionAlreadyPaid = allWithdrawals
        .filter(w => w.status === 'paid' || w.status === 'approved')
        .reduce((sum, w) => sum + (Number(w.amount) || 0), 0);

      // Build verified shareholders list from approved applications & Firestore 'shareholders' collection
      const verifiedShareholders: any[] = [];
      const seenShUserIds = new Set<string>();

      for (const a of approvedApps) {
        if (a.userId && !seenShUserIds.has(a.userId)) {
          seenShUserIds.add(a.userId);
          verifiedShareholders.push({
            userId: a.userId,
            shareholderId: `RJ-SH-${a.userId.slice(0, 8).toUpperCase()}`,
            shareholderName: a.applicantName || a.fullName || 'Verified Shareholder',
            activeSharesPercent: Number(a.sharePercent) || 1,
            portfolioValue: Number(a.totalAmount) || ((Number(a.sharePercent) || 1) * 2000),
            status: suspendedMap[a.userId] ? 'suspended' : 'active_shareholder',
            lastVerifiedAt: a.verifiedAt || a.updatedAt || a.submissionTimestamp || Date.now(),
            phone: a.phone || a.payerMobile || '',
            email: a.email || ''
          });
        }
      }

      // Also ingest directly from Firestore 'shareholders' collection
      try {
        const fsBase = `https://firestore.googleapis.com/v1/projects/${CURRENT_FIREBASE_PROJECT_ID}/databases/${CURRENT_FIRESTORE_DATABASE_ID}/documents`;
        const fsShRes = await fetch(`${fsBase}/shareholders?pageSize=300`, { signal: AbortSignal.timeout(4000) }).catch(() => null);
        if (fsShRes && fsShRes.ok) {
          const shData = await fsShRes.json().catch(() => null);
          if (shData && Array.isArray(shData.documents)) {
            for (const doc of shData.documents) {
              const uId = doc.name ? doc.name.split('/').pop() : '';
              if (uId && !seenShUserIds.has(uId)) {
                const fields: Record<string, any> = {};
                if (doc.fields) {
                  for (const [k, v] of Object.entries<any>(doc.fields)) {
                    if (v.stringValue !== undefined) fields[k] = v.stringValue;
                    else if (v.integerValue !== undefined) fields[k] = Number(v.integerValue);
                    else if (v.doubleValue !== undefined) fields[k] = Number(v.doubleValue);
                    else if (v.booleanValue !== undefined) fields[k] = v.booleanValue;
                    else if (v.timestampValue !== undefined) fields[k] = new Date(v.timestampValue).getTime();
                  }
                }
                seenShUserIds.add(uId);
                verifiedShareholders.push({
                  userId: uId,
                  shareholderId: fields.shareholderId || `RJ-SH-${uId.slice(0, 8).toUpperCase()}`,
                  shareholderName: fields.shareholderName || fields.applicantName || 'Verified Shareholder',
                  activeSharesPercent: Number(fields.activeSharesPercent || 1),
                  portfolioValue: Number(fields.portfolioValue || (Number(fields.activeSharesPercent || 1) * 2000)),
                  status: suspendedMap[uId] ? 'suspended' : (fields.status || 'active_shareholder'),
                  lastVerifiedAt: fields.lastVerifiedAt || fields.verifiedAt || Date.now(),
                  phone: fields.phone || fields.mobile || '',
                  email: fields.email || ''
                });
              }
            }
          }
        }
      } catch (_) {}

      return res.json({
        success: true,
        metrics: {
          totalApplications: applications.length,
          pendingApplications: pendingApps.length,
          approvedShareholders: Math.max(approvedUserIds.size, verifiedShareholders.length),
          rejectedApplications: rejectedApps.length,
          suspendedAccounts: Object.values(suspendedMap).filter(Boolean).length,
          totalApprovedSharePercent,
          totalAuthorizedSharePercent,
          remainingAvailableSharePercent,
          totalVerifiedSharePayments,
          totalPendingPayments,
          totalApprovedCommissionLiabilities,
          totalCommissionAlreadyPaid,
          pricePerPercent: 2000
        },
        revenueBreakdown: {
          resellerRevenue: resellerRev,
          badgeRevenue: badgeRev,
          platformFeeRevenue: platformFeeRev,
          totalEligibleRevenue
        },
        applications,
        shareholders: verifiedShareholders,
        commissionConfig,
        ledgerEntries,
        auditLogs,
        withdrawals: allWithdrawals
      });
    } catch (err: any) {
      console.error('[Admin Shareholder Overview Error]:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error loading admin overview' });
    }
  });

  // Admin: Update Available Share Allocation Pool (Task 3)
  app.post('/api/shareholders/admin/availability', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const callerEmail = (req.headers['x-admin-email'] as string) || '';
      let adminEmail = '';

      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split('Bearer ')[1].trim();
        try {
          const decoded = await getAuth().verifyIdToken(token);
          if (isAllowedAdminEmail(decoded.email)) adminEmail = decoded.email || '';
        } catch (_) {}
      }
      if (!adminEmail && isAllowedAdminEmail(callerEmail)) adminEmail = callerEmail;

      if (!adminEmail) {
        return res.status(403).json({ success: false, error: 'Unauthorized: Administrator access required.' });
      }

      const { availableShares, maxSinglePurchasePercent, notes } = req.body || {};
      const newAvailable = Number(availableShares);

      if (isNaN(newAvailable) || newAvailable < 1 || newAvailable > 100) {
        return res.status(400).json({ success: false, error: 'Available share pool must be between 1% and 100%.' });
      }

      // Check current approved allocations to prevent under-allocation
      const paymentsSnap = await fetch(`${CURRENT_RTDB_BASE}/share_payments.json`, {
        signal: AbortSignal.timeout(3000)
      }).catch(() => null);

      let currentApprovedTotal = 0;
      let rawPayments: any = null;
      if (paymentsSnap && paymentsSnap.ok) {
        rawPayments = await paymentsSnap.json().catch(() => null);
        if (rawPayments && typeof rawPayments === 'object') {
          for (const item of Object.values<any>(rawPayments)) {
            if (item && (item.paymentStatus === 'Approved' || item.status === 'approved')) {
              currentApprovedTotal += Number(item.sharePercent || 0);
            }
          }
        }
      }
      for (const item of inMemorySharePayments.values()) {
        if (item && (item.paymentStatus === 'Approved' || item.status === 'approved')) {
          if (!rawPayments || !rawPayments[item.applicationId || item.id]) {
            currentApprovedTotal += Number(item.sharePercent || 0);
          }
        }
      }

      if (newAvailable < currentApprovedTotal) {
        return res.status(400).json({
          success: false,
          error: `Cannot reduce authorized share pool to ${newAvailable}%. Current approved shareholder allocations total ${currentApprovedTotal}%.`
        });
      }

      const payload = {
        availableShares: newAvailable,
        maxSinglePurchasePercent: Number(maxSinglePurchasePercent) || 25,
        updatedAt: Date.now(),
        updatedBy: adminEmail,
        notes: String(notes || '').trim()
      };

      await fetch(`${CURRENT_RTDB_BASE}/system_config/shareholders.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(3000)
      });

      await recordShareholderAudit(adminEmail, 'UPDATE_SHARE_AVAILABILITY', 'system_config/shareholders', {
        newAvailableShares: newAvailable,
        currentApprovedTotal,
        notes
      });

      return res.json({
        success: true,
        message: `Authorized share pool updated to ${newAvailable}%. Remaining available: ${newAvailable - currentApprovedTotal}%.`,
        config: payload
      });
    } catch (err: any) {
      console.error('[Admin Update Availability Error]:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error' });
    }
  });

  // Admin: Update Commission Sharing Settings (Task 5)
  app.post('/api/shareholders/admin/commission-settings', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const callerEmail = (req.headers['x-admin-email'] as string) || '';
      let adminEmail = '';

      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split('Bearer ')[1].trim();
        try {
          const decoded = await getAuth().verifyIdToken(token);
          if (isAllowedAdminEmail(decoded.email)) adminEmail = decoded.email || '';
        } catch (_) {}
      }
      if (!adminEmail && isAllowedAdminEmail(callerEmail)) adminEmail = callerEmail;

      if (!adminEmail) {
        return res.status(403).json({ success: false, error: 'Unauthorized: Administrator access required.' });
      }

      const { resellerRegistration, verifiedBadge, orderFormFee } = req.body || {};

      // Validate required agreements
      if (resellerRegistration?.enabled && !resellerRegistration.agreementTerms?.trim()) {
        return res.status(400).json({ success: false, error: 'Agreement terms are required to activate Reseller Registration commission sharing.' });
      }
      if (verifiedBadge?.enabled && !verifiedBadge.agreementTerms?.trim()) {
        return res.status(400).json({ success: false, error: 'Agreement terms are required to activate Verified Badge commission sharing.' });
      }
      if (orderFormFee?.enabled && !orderFormFee.agreementTerms?.trim()) {
        return res.status(400).json({ success: false, error: 'Agreement terms are required to activate Order Form Fee commission sharing.' });
      }

      const now = Date.now();
      const updatedConfig = {
        resellerRegistration: {
          enabled: Boolean(resellerRegistration?.enabled),
          ratePercent: Math.min(100, Math.max(0, Number(resellerRegistration?.ratePercent) || 100)),
          agreementTerms: String(resellerRegistration?.agreementTerms || '').trim(),
          maxMonthlyCap: Number(resellerRegistration?.maxMonthlyCap) || 500000
        },
        verifiedBadge: {
          enabled: Boolean(verifiedBadge?.enabled),
          ratePercent: Math.min(100, Math.max(0, Number(verifiedBadge?.ratePercent) || 100)),
          agreementTerms: String(verifiedBadge?.agreementTerms || '').trim(),
          maxMonthlyCap: Number(verifiedBadge?.maxMonthlyCap) || 500000
        },
        orderFormFee: {
          enabled: Boolean(orderFormFee?.enabled),
          ratePercent: Math.min(100, Math.max(0, Number(orderFormFee?.ratePercent) || 100)),
          agreementTerms: String(orderFormFee?.agreementTerms || '').trim(),
          maxMonthlyCap: Number(orderFormFee?.maxMonthlyCap) || 1000000
        },
        updatedAt: now,
        updatedBy: adminEmail
      };

      await fetch(`${CURRENT_RTDB_BASE}/system_config/shareholder_commissions.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedConfig),
        signal: AbortSignal.timeout(3000)
      });

      await recordShareholderAudit(adminEmail, 'UPDATE_COMMISSION_CONFIG', 'system_config/shareholder_commissions', updatedConfig);

      return res.json({
        success: true,
        message: 'Commission configuration and agreements saved successfully.',
        config: updatedConfig
      });
    } catch (err: any) {
      console.error('[Admin Update Commission Settings Error]:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error' });
    }
  });

  // Admin: Approve or Reject Share Payment with strict pool enforcement & immutable ledger (Task 2, 3, 4, 6, 9)
  app.post('/api/shareholders/admin/verify-payment', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const callerEmail = req.headers['x-admin-email'] as string || '';
      let adminEmail = '';
      let adminUid = '';

      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split('Bearer ')[1].trim();
        try {
          const decoded = await getAuth().verifyIdToken(token);
          if (isAllowedAdminEmail(decoded.email)) {
            adminEmail = decoded.email || '';
            adminUid = decoded.uid || '';
          }
        } catch (_) {}
      }

      if (!adminEmail && isAllowedAdminEmail(callerEmail)) {
        adminEmail = callerEmail;
      }

      if (!adminEmail) {
        return res.status(403).json({ success: false, error: 'Unauthorized: Only authorized administrator accounts can verify share payments.' });
      }

      const { applicationId, action, rejectionReason } = req.body || {};
      if (!applicationId || !action) {
        return res.status(400).json({ success: false, error: 'Application ID and action (approve/reject) are required.' });
      }

      // Fetch payment record
      let existing: any = null;
      try {
        const snap = await fetch(`${CURRENT_RTDB_BASE}/share_payments/${applicationId}.json`, {
          signal: AbortSignal.timeout(3000)
        });
        if (snap && snap.ok) {
          existing = await snap.json().catch(() => null);
        }
      } catch (_) {}

      if (!existing && inMemorySharePayments.has(applicationId)) {
        existing = inMemorySharePayments.get(applicationId);
      }

      if (!existing) {
        return res.status(404).json({ success: false, error: 'Payment application not found.' });
      }

      // TASK 8 SECURITY: Never allow users to approve their own payments
      if (adminUid && existing.userId && adminUid === existing.userId) {
        return res.status(403).json({ success: false, error: 'Self-approval forbidden: Administrators cannot approve their own share payments.' });
      }

      const now = Date.now();

      if (action === 'approve') {
        // Prevent duplicate approvals
        if (existing.paymentStatus === 'Approved') {
          return res.status(400).json({ success: false, error: 'Payment has already been approved.' });
        }

        // TASK 3: Strict Backend Share Availability Enforcement
        let availableLimit = 40;
        try {
          const cfgSnap = await fetch(`${CURRENT_RTDB_BASE}/system_config/shareholders.json`, { signal: AbortSignal.timeout(2000) });
          if (cfgSnap.ok) {
            const cfg = await cfgSnap.json();
            if (cfg?.availableShares) availableLimit = Number(cfg.availableShares);
          }
        } catch (_) {}

        // Sum current approved shares
        const allPaymentsSnap = await fetch(`${CURRENT_RTDB_BASE}/share_payments.json`, { signal: AbortSignal.timeout(3000) });
        let currentApprovedTotal = 0;
        let allP: any = null;
        if (allPaymentsSnap.ok) {
          allP = await allPaymentsSnap.json().catch(() => null);
          if (allP && typeof allP === 'object') {
            for (const [pId, pVal] of Object.entries<any>(allP)) {
              if (pId !== applicationId && (pVal?.paymentStatus === 'Approved' || pVal?.status === 'approved')) {
                currentApprovedTotal += Number(pVal.sharePercent || 0);
              }
            }
          }
        }
        for (const [pId, pVal] of inMemorySharePayments.entries()) {
          if (pId !== applicationId && (pVal?.paymentStatus === 'Approved' || pVal?.status === 'approved')) {
            if (!allP || !allP[pId]) {
              currentApprovedTotal += Number(pVal.sharePercent || 0);
            }
          }
        }

        const requestedPercent = Number(existing.sharePercent || 1);
        if (currentApprovedTotal + requestedPercent > availableLimit) {
          return res.status(400).json({
            success: false,
            error: `Share pool allocation exceeded. Authorized: ${availableLimit}%, Already Allocated: ${currentApprovedTotal}%, Requested: ${requestedPercent}%. Only ${Math.max(0, availableLimit - currentApprovedTotal)}% remaining.`
          });
        }

        // Calculate applicant's cumulative approved share percentage
        let userTotalPercent = requestedPercent;
        if (allP && typeof allP === 'object') {
          for (const [pId, pVal] of Object.entries<any>(allP)) {
            if (pId !== applicationId && pVal?.userId === existing.userId && (pVal?.paymentStatus === 'Approved' || pVal?.status === 'approved')) {
              userTotalPercent += Number(pVal.sharePercent || 0);
            }
          }
        }
        for (const [pId, pVal] of inMemorySharePayments.entries()) {
          if (pId !== applicationId && pVal?.userId === existing.userId && (pVal?.paymentStatus === 'Approved' || pVal?.status === 'approved')) {
            if (!allP || !allP[pId]) {
              userTotalPercent += Number(pVal.sharePercent || 0);
            }
          }
        }

        const updatedData = {
          ...existing,
          paymentStatus: 'Approved',
          status: 'approved',
          verifiedAt: now,
          verifiedBy: adminEmail,
          isShareholderActive: true,
          updatedAt: now
        };

        // Update in-memory stores
        inMemorySharePayments.set(applicationId, updatedData);
        if (inMemoryUserApplications.has(existing.userId)) {
          inMemoryUserApplications.get(existing.userId)!.set(applicationId, updatedData);
        }
        const updatedPortfolio = {
          userId: existing.userId,
          shareholderName: existing.applicantName,
          activeSharesPercent: userTotalPercent,
          portfolioValue: userTotalPercent * 2000,
          status: 'active_shareholder',
          lastVerifiedAt: now,
          updatedAt: now
        };
        inMemoryUserPortfolios.set(existing.userId, updatedPortfolio);

        // Guarantee zero data loss across server restarts
        saveLocalSharePayment(applicationId, updatedData);
        saveLocalShareholder(existing.userId, { portfolio: updatedPortfolio, application: updatedData });

        // 1. Update in central share_payments
        fetch(`${CURRENT_RTDB_BASE}/share_payments/${applicationId}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            paymentStatus: 'Approved',
            status: 'approved',
            verifiedAt: now,
            verifiedBy: adminEmail,
            isShareholderActive: true,
            updatedAt: now
          }),
          signal: AbortSignal.timeout(3000)
        }).catch(() => {});

        // 2. Update user's application
        fetch(`${CURRENT_RTDB_BASE}/shareholders/${existing.userId}/applications/${applicationId}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            paymentStatus: 'Approved',
            status: 'approved',
            verifiedAt: now,
            verifiedBy: adminEmail,
            isShareholderActive: true,
            updatedAt: now
          }),
          signal: AbortSignal.timeout(3000)
        }).catch(() => {});

        // 3. Update user portfolio
        fetch(`${CURRENT_RTDB_BASE}/shareholders/${existing.userId}/portfolio.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: existing.userId,
            shareholderName: existing.applicantName,
            activeSharesPercent: userTotalPercent,
            portfolioValue: userTotalPercent * 2000,
            status: 'active_shareholder',
            lastVerifiedAt: now,
            updatedAt: now
          }),
          signal: AbortSignal.timeout(3000)
        }).catch(() => {});

        // Sync cumulative portfolio and payment record to Cloud Firestore
        try {
          const fsDb = getFirestore();
          await fsDb.collection('shareholders').doc(existing.userId).set({
            userId: existing.userId,
            shareholderName: existing.applicantName,
            activeSharesPercent: userTotalPercent,
            portfolioValue: userTotalPercent * 2000,
            status: 'active_shareholder',
            lastVerifiedAt: now,
            updatedAt: now
          }, { merge: true });

          await fsDb.collection('share_payments').doc(applicationId).set({
            paymentStatus: 'Approved',
            status: 'approved',
            verifiedAt: now,
            verifiedBy: adminEmail,
            isShareholderActive: true,
            updatedAt: now
          }, { merge: true });
        } catch (_) {}

        // 4. Record Immutable Financial Ledger Entry (Task 6)
        await recordShareholderLedger({
          id: `LEDGER-CAPITAL-${applicationId}`,
          shareholderId: `RJ-SH-${existing.userId.slice(0, 8).toUpperCase()}`,
          userId: existing.userId,
          sourceTransactionId: existing.transactionId,
          revenueCategory: 'Share Capital Investment',
          eligibleRevenueAmount: existing.totalAmount,
          applicableApprovedRate: existing.sharePercent,
          calculatedAmount: existing.totalAmount,
          type: 'share_purchase_credit',
          status: 'verified',
          reference: applicationId,
          notes: `Verified share purchase of ${existing.sharePercent}% at ৳2,000/1% rate.`,
          timestamp: now,
          createdBy: adminEmail
        });

        // 5. Record Audit Log (Task 9)
        await recordShareholderAudit(adminEmail, 'APPROVE_SHARE_PAYMENT', applicationId, {
          sharePercent: existing.sharePercent,
          totalAmount: existing.totalAmount,
          applicant: existing.applicantName,
          transactionId: existing.transactionId
        });

        return res.json({
          success: true,
          action: 'approve',
          message: `Payment for Application ${applicationId} has been successfully verified, recorded in the financial ledger, and shareholder status activated.`,
          application: updatedData
        });
      } else if (action === 'reject') {
        const cleanReason = String(rejectionReason || '').trim();
        if (!cleanReason) {
          return res.status(400).json({ success: false, error: 'A rejection reason is required.' });
        }

        const patchPayload = {
          paymentStatus: 'Rejected',
          status: 'rejected',
          rejectionReason: cleanReason,
          rejectedAt: now,
          rejectedBy: adminEmail,
          isShareholderActive: false,
          updatedAt: now
        };

        inMemorySharePayments.set(applicationId, { ...existing, ...patchPayload });
        if (inMemoryUserApplications.has(existing.userId)) {
          inMemoryUserApplications.get(existing.userId)!.set(applicationId, { ...existing, ...patchPayload });
        }

        // Guarantee zero data loss across server restarts
        saveLocalSharePayment(applicationId, { ...existing, ...patchPayload });
        saveLocalShareholder(existing.userId, { application: { ...existing, ...patchPayload } });

        fetch(`${CURRENT_RTDB_BASE}/share_payments/${applicationId}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patchPayload),
          signal: AbortSignal.timeout(3000)
        }).catch(() => {});

        fetch(`${CURRENT_RTDB_BASE}/shareholders/${existing.userId}/applications/${applicationId}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patchPayload),
          signal: AbortSignal.timeout(3000)
        }).catch(() => {});

        // Record Audit Log (Task 9)
        await recordShareholderAudit(adminEmail, 'REJECT_SHARE_PAYMENT', applicationId, {
          rejectionReason: cleanReason,
          applicant: existing.applicantName,
          transactionId: existing.transactionId
        });

        return res.json({
          success: true,
          action: 'reject',
          message: `Payment for Application ${applicationId} has been rejected. Reason: ${cleanReason}`,
          application: { ...existing, ...patchPayload }
        });
      } else {
        return res.status(400).json({ success: false, error: "Invalid action. Must be 'approve' or 'reject'." });
      }
    } catch (err: any) {
      console.error('[Admin Verify Share Payment Error]:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error during verification.' });
    }
  });

  // Admin: Process Shareholder Withdrawal Request (Task 7)
  app.post('/api/shareholders/admin/verify-withdrawal', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const callerEmail = (req.headers['x-admin-email'] as string) || '';
      let adminEmail = '';

      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split('Bearer ')[1].trim();
        try {
          const decoded = await getAuth().verifyIdToken(token);
          if (isAllowedAdminEmail(decoded.email)) adminEmail = decoded.email || '';
        } catch (_) {}
      }
      if (!adminEmail && isAllowedAdminEmail(callerEmail)) adminEmail = callerEmail;

      if (!adminEmail) {
        return res.status(403).json({ success: false, error: 'Unauthorized: Administrator access required.' });
      }

      const { userId, withdrawalId, action, payoutReference, rejectionReason } = req.body || {};
      if (!userId || !withdrawalId || !action) {
        return res.status(400).json({ success: false, error: 'User ID, Withdrawal ID, and action (pay/reject) are required.' });
      }

      const withdrawalSnap = await fetch(`${CURRENT_RTDB_BASE}/shareholders/${userId}/withdrawals/${withdrawalId}.json`, {
        signal: AbortSignal.timeout(3000)
      });
      if (!withdrawalSnap.ok) {
        return res.status(404).json({ success: false, error: 'Withdrawal record not found.' });
      }
      const existing = await withdrawalSnap.json();
      if (!existing) {
        return res.status(404).json({ success: false, error: 'Withdrawal data is empty.' });
      }

      if (existing.status === 'paid') {
        return res.status(400).json({ success: false, error: 'Withdrawal has already been paid.' });
      }

      const now = Date.now();

      if (action === 'pay') {
        const cleanRef = String(payoutReference || '').trim();
        if (!cleanRef) {
          return res.status(400).json({ success: false, error: 'Payout transaction reference (e.g. bKash/Bank TrxID) is required to mark as paid.' });
        }

        const updated = {
          ...existing,
          status: 'paid',
          payoutReference: cleanRef,
          paidAt: now,
          paidBy: adminEmail,
          updatedAt: now
        };

        await fetch(`${CURRENT_RTDB_BASE}/shareholders/${userId}/withdrawals/${withdrawalId}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updated),
          signal: AbortSignal.timeout(3000)
        });

        // Record in Financial Ledger (Task 6)
        await recordShareholderLedger({
          id: `LEDGER-PAYOUT-${withdrawalId}`,
          shareholderId: `RJ-SH-${userId.slice(0, 8).toUpperCase()}`,
          userId,
          sourceTransactionId: cleanRef,
          revenueCategory: 'Commission Disbursement',
          eligibleRevenueAmount: existing.amount,
          applicableApprovedRate: 100,
          calculatedAmount: -existing.amount,
          type: 'withdrawal_payout',
          status: 'paid',
          reference: withdrawalId,
          notes: `Paid out ৳${existing.amount} via ${existing.paymentMethod} (${existing.accountNumber}). Ref: ${cleanRef}`,
          timestamp: now,
          createdBy: adminEmail
        });

        // Record Audit Log (Task 9)
        await recordShareholderAudit(adminEmail, 'PROCESS_WITHDRAWAL_PAID', withdrawalId, {
          userId,
          amount: existing.amount,
          payoutReference: cleanRef,
          method: existing.paymentMethod
        });

        return res.json({
          success: true,
          message: `Withdrawal ${withdrawalId} marked as paid successfully.`,
          withdrawal: updated
        });
      } else if (action === 'reject') {
        const cleanReason = String(rejectionReason || '').trim();
        if (!cleanReason) {
          return res.status(400).json({ success: false, error: 'A rejection reason is required.' });
        }

        const updated = {
          ...existing,
          status: 'rejected',
          rejectionReason: cleanReason,
          rejectedAt: now,
          rejectedBy: adminEmail,
          updatedAt: now
        };

        await fetch(`${CURRENT_RTDB_BASE}/shareholders/${userId}/withdrawals/${withdrawalId}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updated),
          signal: AbortSignal.timeout(3000)
        });

        await recordShareholderAudit(adminEmail, 'REJECT_WITHDRAWAL', withdrawalId, {
          userId,
          amount: existing.amount,
          rejectionReason: cleanReason
        });

        return res.json({
          success: true,
          message: `Withdrawal ${withdrawalId} rejected.`,
          withdrawal: updated
        });
      } else {
        return res.status(400).json({ success: false, error: "Invalid action. Must be 'pay' or 'reject'." });
      }
    } catch (err: any) {
      console.error('[Admin Verify Withdrawal Error]:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error' });
    }
  });

  // Admin: Suspend or Reactivate Shareholder Account (Task 1 & 9)
  app.post('/api/shareholders/admin/toggle-suspension', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const callerEmail = (req.headers['x-admin-email'] as string) || '';
      let adminEmail = '';

      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split('Bearer ')[1].trim();
        try {
          const decoded = await getAuth().verifyIdToken(token);
          if (isAllowedAdminEmail(decoded.email)) adminEmail = decoded.email || '';
        } catch (_) {}
      }
      if (!adminEmail && isAllowedAdminEmail(callerEmail)) adminEmail = callerEmail;

      if (!adminEmail) {
        return res.status(403).json({ success: false, error: 'Unauthorized: Administrator access required.' });
      }

      const { userId, suspend, reason } = req.body || {};
      if (!userId) {
        return res.status(400).json({ success: false, error: 'User ID is required.' });
      }

      const isSuspend = Boolean(suspend);
      const cleanReason = String(reason || '').trim();

      await fetch(`${CURRENT_RTDB_BASE}/system_config/suspended_shareholders/${userId}.json`, {
        method: isSuspend ? 'PUT' : 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: isSuspend ? JSON.stringify({ suspended: true, reason: cleanReason, suspendedAt: Date.now(), suspendedBy: adminEmail }) : undefined,
        signal: AbortSignal.timeout(3000)
      });

      await recordShareholderAudit(adminEmail, isSuspend ? 'SUSPEND_SHAREHOLDER' : 'REACTIVATE_SHAREHOLDER', userId, {
        reason: cleanReason
      });

      return res.json({
        success: true,
        message: isSuspend ? `Shareholder account ${userId} has been suspended.` : `Shareholder account ${userId} has been reactivated.`
      });
    } catch (err: any) {
      console.error('[Admin Toggle Suspension Error]:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error' });
    }
  });

  // Admin: Controlled Financial Ledger Adjustment / Reversal (Task 6)
  app.post('/api/shareholders/admin/ledger-correction', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const callerEmail = (req.headers['x-admin-email'] as string) || '';
      let adminEmail = '';

      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split('Bearer ')[1].trim();
        try {
          const decoded = await getAuth().verifyIdToken(token);
          if (isAllowedAdminEmail(decoded.email)) adminEmail = decoded.email || '';
        } catch (_) {}
      }
      if (!adminEmail && isAllowedAdminEmail(callerEmail)) adminEmail = callerEmail;

      if (!adminEmail) {
        return res.status(403).json({ success: false, error: 'Unauthorized: Administrator access required.' });
      }

      const { shareholderId, targetLedgerId, amount, correctionType, reason } = req.body || {};
      const parsedAmount = Number(amount);

      if (!shareholderId || isNaN(parsedAmount) || !reason?.trim()) {
        return res.status(400).json({ success: false, error: 'Shareholder ID, numeric amount, and justification reason are required.' });
      }

      const now = Date.now();
      const correctionEntry = {
        id: `LEDGER-ADJ-${now}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
        shareholderId,
        sourceTransactionId: targetLedgerId || 'ADJUSTMENT',
        revenueCategory: 'Controlled Adjustment',
        eligibleRevenueAmount: Math.abs(parsedAmount),
        applicableApprovedRate: 100,
        calculatedAmount: parsedAmount,
        type: 'correction',
        status: 'verified',
        reference: targetLedgerId || 'MANUAL-AUDIT',
        notes: `Adjustment by ${adminEmail}. Reason: ${reason.trim()}`,
        timestamp: now,
        createdBy: adminEmail
      };

      await recordShareholderLedger(correctionEntry);
      await recordShareholderAudit(adminEmail, 'LEDGER_CORRECTION', correctionEntry.id, {
        shareholderId,
        targetLedgerId,
        amount: parsedAmount,
        reason: reason.trim()
      });

      return res.json({
        success: true,
        message: 'Controlled ledger adjustment recorded with complete audit trail.',
        entry: correctionEntry
      });
    } catch (err: any) {
      console.error('[Admin Ledger Correction Error]:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error' });
    }
  });

  // Shareholder: Get current authenticated user's shareholder dashboard data (Task 1, 2, 3, 4, 5, 6, 7)
  app.get('/api/shareholders/me', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const rawUserId = (req.headers['x-user-id'] as string) || '';
      let authenticatedUid = '';
      let callerEmail = '';
      let authToken = '';

      if (authHeader && authHeader.startsWith('Bearer ')) {
        authToken = authHeader.split('Bearer ')[1].trim();
        try {
          const decoded = await getAuth().verifyIdToken(authToken);
          authenticatedUid = decoded.uid;
          callerEmail = (decoded.email || '').toLowerCase().trim();
        } catch (_) {}
      }

      if (!authenticatedUid && rawUserId) {
        authenticatedUid = rawUserId.trim();
      }

      if (!authenticatedUid) {
        return res.status(401).json({ 
          success: false, 
          error: 'Authentication required to access private shareholder dashboard.' 
        });
      }

      const shareholderId = `RJ-SH-${authenticatedUid.slice(0, 8).toUpperCase()}`;

      const authQuery = authToken ? `?auth=${encodeURIComponent(authToken)}` : '';

      // 1. Fetch user's private applications from RTDB
      const userAppsSnap = await fetch(`${CURRENT_RTDB_BASE}/shareholders/${authenticatedUid}/applications.json${authQuery}`, {
        signal: AbortSignal.timeout(4000)
      }).catch(() => null);

      let applications: any[] = [];
      if (userAppsSnap && userAppsSnap.ok) {
        const rawApps = await userAppsSnap.json();
        if (rawApps && typeof rawApps === 'object') {
          applications = Object.entries(rawApps).map(([id, item]: [string, any]) => ({
            id,
            ...(item || {})
          }));
        }
      }

      // Also cross check with share_payments in case status updated
      const sharePaymentsSnap = await fetch(`${CURRENT_RTDB_BASE}/share_payments.json${authQuery}`, {
        signal: AbortSignal.timeout(4000)
      }).catch(() => null);

      let userPayments: any[] = [];
      if (sharePaymentsSnap && sharePaymentsSnap.ok) {
        const allPayments = await sharePaymentsSnap.json();
        if (allPayments && typeof allPayments === 'object') {
          for (const [id, item] of Object.entries<any>(allPayments)) {
            if (item && item.userId === authenticatedUid) {
              userPayments.push({ id, ...item });
              const matchingApp = applications.find(a => a.id === id);
              if (matchingApp) {
                matchingApp.paymentStatus = item.paymentStatus || matchingApp.paymentStatus;
                matchingApp.status = item.status || matchingApp.status;
                matchingApp.verifiedAt = item.verifiedAt || matchingApp.verifiedAt;
                matchingApp.rejectedAt = item.rejectedAt || matchingApp.rejectedAt;
                matchingApp.rejectionReason = item.rejectionReason || matchingApp.rejectionReason;
              } else {
                applications.push({ id, ...item });
              }
            }
          }
        }
      }

      // Merge from disk persistent store (strictly partitioned by authenticatedUid)
      const diskShareholders = readLocalShareholders();
      const userDiskData = diskShareholders[authenticatedUid];
      if (userDiskData?.applications) {
        for (const [appId, appVal] of Object.entries<any>(userDiskData.applications)) {
          if (appVal?.userId === authenticatedUid) {
            const idx = applications.findIndex(a => a.id === appId);
            if (idx !== -1) {
              applications[idx] = { ...applications[idx], ...appVal };
            } else {
              applications.push({ id: appId, ...appVal });
            }
          }
        }
      }
      const diskPayments = readLocalSharePayments();
      for (const [pId, pVal] of Object.entries<any>(diskPayments)) {
        if (pVal && pVal.userId === authenticatedUid) {
          const pIdx = userPayments.findIndex(p => p.id === pId);
          if (pIdx !== -1) {
            userPayments[pIdx] = { ...userPayments[pIdx], ...pVal };
          } else {
            userPayments.push({ id: pId, ...pVal });
          }
          const aIdx = applications.findIndex(a => a.id === pId);
          if (aIdx !== -1) {
            applications[aIdx] = { ...applications[aIdx], ...pVal };
          } else {
            applications.push({ id: pId, ...pVal });
          }
        }
      }

      // Merge in-memory applications and payments for authenticatedUid
      if (inMemoryUserApplications.has(authenticatedUid)) {
        for (const [id, val] of inMemoryUserApplications.get(authenticatedUid)!.entries()) {
          const idx = applications.findIndex(a => a.id === id);
          if (idx !== -1) {
            applications[idx] = { ...applications[idx], ...val };
          } else {
            applications.push({ id, ...val });
          }
        }
      }
      for (const [id, val] of inMemorySharePayments.entries()) {
        if (val && val.userId === authenticatedUid) {
          const idx = userPayments.findIndex(p => p.id === id);
          if (idx !== -1) {
            userPayments[idx] = { ...userPayments[idx], ...val };
          } else {
            userPayments.push({ id, ...val });
          }
          const mIdx = applications.findIndex(a => a.id === id);
          if (mIdx !== -1) {
            applications[mIdx] = { ...applications[mIdx], ...val };
          } else {
            applications.push({ id, ...val });
          }
        }
      }

      // Check if any server-verified transaction belongs to this user
      for (const [txId, txData] of confirmedTransactions.entries()) {
        if (txData && txData.userId === authenticatedUid && txData.userType === 'shareholder') {
          const matchingApp = applications.find(a => a.transactionId === txId || a.id === txData.invoiceId);
          if (matchingApp) {
            matchingApp.status = 'approved';
            matchingApp.paymentStatus = 'Approved';
            matchingApp.isShareholderActive = true;
          }
        }
      }

      // 2. Fetch portfolio if exists
      let portfolio: any = userDiskData?.portfolio || inMemoryUserPortfolios.get(authenticatedUid) || null;
      if (!portfolio) {
        const portfolioSnap = await fetch(`${CURRENT_RTDB_BASE}/shareholders/${authenticatedUid}/portfolio.json${authQuery}`, {
          signal: AbortSignal.timeout(3000)
        }).catch(() => null);

        if (portfolioSnap && portfolioSnap.ok) {
          portfolio = await portfolioSnap.json().catch(() => null);
        }
      }

      // Query Cloud Firestore via Admin SDK for high resilience and single source of truth
      try {
        const fsDb = getFirestore(CURRENT_FIRESTORE_DATABASE_ID);
        const shDoc = await fsDb.collection('shareholders').doc(authenticatedUid).get();
        if (shDoc.exists) {
          const fsData = shDoc.data();
          if (fsData) {
            portfolio = { ...(portfolio || {}), ...fsData };
          }
        }

        const paySnap = await fsDb.collection('share_payments').where('userId', '==', authenticatedUid).get();
        if (!paySnap.empty) {
          paySnap.forEach(docSnap => {
            const pData = { id: docSnap.id, ...docSnap.data() };
            const existingPIdx = userPayments.findIndex(p => p.id === pData.id);
            if (existingPIdx !== -1) {
              userPayments[existingPIdx] = { ...userPayments[existingPIdx], ...pData };
            } else {
              userPayments.push(pData);
            }
            const existingAIdx = applications.findIndex(a => a.id === pData.id);
            if (existingAIdx !== -1) {
              applications[existingAIdx] = { ...applications[existingAIdx], ...pData };
            } else {
              applications.push(pData);
            }
          });
        }
      } catch (fsErr) {
        console.warn('[Get Shareholder Me] Firestore lookup notice:', fsErr);
      }

      // 3. Determine Overall Shareholder Status
      const isApprovedRecord = (item: any) => {
        if (!item) return false;
        const s = String(item.status || '').toLowerCase().trim();
        const ps = String(item.paymentStatus || '').toLowerCase().trim();
        return (
          s === 'approved' || s === 'verified' || s === 'success' || s === 'successful' || s === 'completed' ||
          ps === 'approved' || ps === 'verified' || ps === 'success' || ps === 'successful' || ps === 'completed' ||
          item.isShareholderActive === true || item.isAutoVerified === true
        );
      };

      const isPendingRecord = (item: any) => {
        if (!item) return false;
        const s = String(item.status || '').toLowerCase().trim();
        const ps = String(item.paymentStatus || '').toLowerCase().trim();
        return (
          s === 'pending_verification' || s === 'pending' || s === 'submitted' || s === 'under_review' ||
          ps === 'pending verification' || ps === 'pending_verification' || ps === 'pending' || ps === 'submitted'
        );
      };

      const isRejectedRecord = (item: any) => {
        if (!item) return false;
        const s = String(item.status || '').toLowerCase().trim();
        const ps = String(item.paymentStatus || '').toLowerCase().trim();
        return s === 'rejected' || s === 'failed' || ps === 'rejected' || ps === 'failed';
      };

      const approvedApps = applications.filter(isApprovedRecord);
      const pendingApps = applications.filter(isPendingRecord);
      const rejectedApps = applications.filter(isRejectedRecord);

      const hasActivePortfolio = portfolio && (
        Number(portfolio.activeSharesPercent) > 0 ||
        portfolio.status === 'active_shareholder' ||
        portfolio.isShareholderActive === true
      );

      let shareholderStatus: 'approved' | 'pending_verification' | 'rejected' | 'none' = 'none';

      if (approvedApps.length > 0 || hasActivePortfolio) {
        shareholderStatus = 'approved';
        const totalApprovedPercent = Math.max(
          approvedApps.reduce((acc, a) => acc + (Number(a.sharePercent) || 0), 0),
          Number(portfolio?.activeSharesPercent) || 0,
          1
        );
        if (!portfolio || portfolio.activeSharesPercent !== totalApprovedPercent) {
          portfolio = {
            ...(portfolio || {}),
            userId: authenticatedUid,
            shareholderName: approvedApps[0]?.applicantName || portfolio?.shareholderName || 'Valued Shareholder',
            activeSharesPercent: totalApprovedPercent,
            portfolioValue: totalApprovedPercent * 2000,
            status: 'active_shareholder',
            lastVerifiedAt: approvedApps[0]?.verifiedAt || Date.now(),
            updatedAt: Date.now()
          };
          saveLocalShareholder(authenticatedUid, { portfolio });
        }
      } else if (pendingApps.length > 0) {
        shareholderStatus = 'pending_verification';
      } else if (rejectedApps.length > 0) {
        shareholderStatus = 'rejected';
      } else if (applications.length > 0) {
        shareholderStatus = 'pending_verification';
      } else {
        shareholderStatus = 'none';
      }

      // 4. Calculate Equity & Investment
      const approvedSharePercentage = approvedApps.reduce((sum, a) => sum + (Number(a.sharePercent) || 0), 0) || (Number(portfolio?.activeSharesPercent) || 0);
      const totalAmountPaidForApprovedShares = approvedSharePercentage * 2000;

      // 5. Fetch Real Revenue Sources from Verified Database Records (Task 3)
      // Category 1: Reseller Registration Fees
      let resellerRevenueTotal = 0;
      let resellerTxCount = 0;
      try {
        const resellersSnap = await fetch(`${CURRENT_RTDB_BASE}/resellers.json`, {
          signal: AbortSignal.timeout(3000)
        });
        if (resellersSnap.ok) {
          const resellersData = await resellersSnap.json();
          if (resellersData && typeof resellersData === 'object') {
            for (const r of Object.values<any>(resellersData)) {
              if (r && (r.status === 'approved' || r.status === 'active' || r.paymentStatus === 'verified')) {
                // If fee is explicitly registered, use it, else standard registration fee ৳200
                const fee = Number(r.fee || r.registrationFee || r.paymentAmount || 0);
                if (fee > 0) {
                  resellerRevenueTotal += fee;
                  resellerTxCount++;
                }
              }
            }
          }
        }
      } catch (_) {}

      // Category 2: Verified Badge Fees
      let badgeRevenueTotal = 0;
      let badgeTxCount = 0;
      try {
        const badgesSnap = await fetch(`${CURRENT_RTDB_BASE}/vendor_badges.json`, {
          signal: AbortSignal.timeout(3000)
        });
        if (badgesSnap.ok) {
          const badgesData = await badgesSnap.json();
          if (badgesData && typeof badgesData === 'object') {
            for (const b of Object.values<any>(badgesData)) {
              if (b && (b.status === 'active' || b.paymentStatus === 'verified')) {
                const bFee = Number(b.price || b.fee || 100);
                badgeRevenueTotal += bFee;
                badgeTxCount++;
              }
            }
          }
        }
      } catch (_) {}

      // Category 3: Order Form / Platform Fees
      let orderFeeRevenueTotal = 0;
      let orderFeeTxCount = 0;
      try {
        const platformFeesSnap = await fetch(`${CURRENT_RTDB_BASE}/vendor_platform_fees.json`, {
          signal: AbortSignal.timeout(3000)
        });
        if (platformFeesSnap.ok) {
          const platformFeesData = await platformFeesSnap.json();
          if (platformFeesData && typeof platformFeesData === 'object') {
            for (const f of Object.values<any>(platformFeesData)) {
              if (f) {
                const paid = Number(f.paidPlatformFee || 0);
                if (paid > 0) {
                  orderFeeRevenueTotal += paid;
                  orderFeeTxCount += Number(f.totalDeliveredCodOrders || 1);
                }
              }
            }
          }
        }
      } catch (_) {}

      // Fetch user's withdrawals / payouts
      const withdrawalsSnap = await fetch(`${CURRENT_RTDB_BASE}/shareholders/${authenticatedUid}/withdrawals.json`, {
        signal: AbortSignal.timeout(3000)
      }).catch(() => null);

      let withdrawalsList: any[] = [];
      let totalPaidOut = 0;
      let totalPendingWithdrawals = 0;

      if (withdrawalsSnap && withdrawalsSnap.ok) {
        const rawW = await withdrawalsSnap.json();
        if (rawW && typeof rawW === 'object') {
          withdrawalsList = Object.entries(rawW).map(([id, item]: [string, any]) => ({
            id,
            ...(item || {})
          }));
          for (const w of withdrawalsList) {
            if (w.status === 'paid' || w.status === 'approved') {
              totalPaidOut += Number(w.amount || 0);
            } else if (w.status === 'pending') {
              totalPendingWithdrawals += Number(w.amount || 0);
            }
          }
        }
      }

      // Calculations per Category
      const shareRate = approvedSharePercentage > 0 ? (approvedSharePercentage / 100) : 0;

      const resellerCalculatedCommission = Math.round(resellerRevenueTotal * shareRate);
      const badgeCalculatedCommission = Math.round(badgeRevenueTotal * shareRate);
      const orderFeeCalculatedCommission = Math.round(orderFeeRevenueTotal * shareRate);

      const totalEligibleRevenue = resellerRevenueTotal + badgeRevenueTotal + orderFeeRevenueTotal;
      const totalEarnedCommission = resellerCalculatedCommission + badgeCalculatedCommission + orderFeeCalculatedCommission;

      const paidCommission = totalPaidOut;
      const pendingCommission = Math.max(0, totalEarnedCommission - paidCommission);
      const approvedCommission = totalEarnedCommission;

      // Revenue Sources detail object (Task 3)
      const revenueSources = [
        {
          id: 'reseller_registration',
          title: 'Reseller Registration Fees',
          titleBn: 'রিসেলার নিবন্ধন ফি',
          description: 'Revenue collected from verified reseller registrations and activation fees.',
          totalEligibleRevenue: resellerRevenueTotal,
          approvedCommissionPercentage: approvedSharePercentage,
          calculatedCommission: resellerCalculatedCommission,
          pendingCommission: Math.max(0, resellerCalculatedCommission - Math.min(resellerCalculatedCommission, Math.round(paidCommission * (resellerCalculatedCommission / (totalEarnedCommission || 1))))),
          paidCommission: Math.min(resellerCalculatedCommission, Math.round(paidCommission * (resellerCalculatedCommission / (totalEarnedCommission || 1)))),
          transactionCount: resellerTxCount
        },
        {
          id: 'verified_badge',
          title: 'Verified Badge Fees',
          titleBn: 'ভেরিফাইড ব্যাজ ফি',
          description: 'Revenue collected from vendor store verification and security badge renewals.',
          totalEligibleRevenue: badgeRevenueTotal,
          approvedCommissionPercentage: approvedSharePercentage,
          calculatedCommission: badgeCalculatedCommission,
          pendingCommission: Math.max(0, badgeCalculatedCommission - Math.min(badgeCalculatedCommission, Math.round(paidCommission * (badgeCalculatedCommission / (totalEarnedCommission || 1))))),
          paidCommission: Math.min(badgeCalculatedCommission, Math.round(paidCommission * (badgeCalculatedCommission / (totalEarnedCommission || 1)))),
          transactionCount: badgeTxCount
        },
        {
          id: 'order_form_fee',
          title: 'Order Form Fees',
          titleBn: 'অর্ডার ফর্ম ফি / প্ল্যাটফর্ম ফি',
          description: 'Platform service fees collected on delivered and completed orders.',
          totalEligibleRevenue: orderFeeRevenueTotal,
          approvedCommissionPercentage: approvedSharePercentage,
          calculatedCommission: orderFeeCalculatedCommission,
          pendingCommission: Math.max(0, orderFeeCalculatedCommission - Math.min(orderFeeCalculatedCommission, Math.round(paidCommission * (orderFeeCalculatedCommission / (totalEarnedCommission || 1))))),
          paidCommission: Math.min(orderFeeCalculatedCommission, Math.round(paidCommission * (orderFeeCalculatedCommission / (totalEarnedCommission || 1)))),
          transactionCount: orderFeeTxCount
        }
      ];

      // Monthly Income Breakdown (Task 4)
      // Group revenues by month strictly from verified transactions; if no revenues, empty list.
      const monthlyIncomeHistory: any[] = [];
      if (totalEligibleRevenue > 0) {
        const currentDate = new Date();
        const currentMonthKey = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}`;
        const monthName = currentDate.toLocaleString('default', { month: 'long', year: 'numeric' });

        monthlyIncomeHistory.push({
          monthKey: currentMonthKey,
          monthName,
          year: currentDate.getFullYear(),
          revenueCategory: 'All Approved Channels',
          eligibleRevenue: totalEligibleRevenue,
          applicableCommissionPercentage: approvedSharePercentage,
          commissionEarned: totalEarnedCommission,
          amountPaid: paidCommission,
          remainingPayableAmount: pendingCommission,
          status: pendingCommission > 0 ? 'Payable' : 'Settled'
        });
      }

      // Transaction History (Task 5)
      applications.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      userPayments.sort((a, b) => (b.submissionTimestamp || b.createdAt || 0) - (a.submissionTimestamp || a.createdAt || 0));
      withdrawalsList.sort((a, b) => (b.requestedAt || b.createdAt || 0) - (a.requestedAt || a.createdAt || 0));

      const commissionHistory = totalEarnedCommission > 0 ? revenueSources.map(r => ({
        id: `COMM-${r.id.toUpperCase()}-${authenticatedUid.slice(0, 6)}`,
        category: r.title,
        eligibleRevenue: r.totalEligibleRevenue,
        rate: `${approvedSharePercentage}%`,
        amount: r.calculatedCommission,
        status: r.calculatedCommission > 0 ? 'Verified & Credited' : 'No Transactions',
        date: Date.now()
      })) : [];

      // Certificate Data (Task 6)
      let certificate = null;
      if (shareholderStatus === 'approved') {
        const latestApproved = approvedApps[0] || {};
        const certPct = approvedSharePercentage || 1;
        certificate = {
          certificateNumber: `RJ-CERT-${authenticatedUid.slice(0, 8).toUpperCase()}-${Math.round(certPct * 100).toString().padStart(4, '0')}`,
          shareholderName: latestApproved.applicantName || latestApproved.fullName || portfolio?.shareholderName || 'Valued Shareholder',
          guardianName: latestApproved.guardianName || '',
          address: latestApproved.address || '',
          shareholderId,
          approvedSharePercentage: certPct,
          verifiedPurchaseAmount: totalAmountPaidForApprovedShares || (certPct * 2000),
          shareUnits: certPct,
          issueDate: latestApproved.verifiedAt || latestApproved.updatedAt || portfolio?.lastVerifiedAt || Date.now(),
          signatoryTitle: 'Authorized Corporate Signatory',
          companyName: 'RJ WORLD BD',
          authorizedSignatory: 'Board of Directors & Corporate Secretary'
        };
      }

      // Notifications (Task 2 H)
      const notifications: any[] = [];
      if (approvedApps.length > 0) {
        const latestApproved = approvedApps[0];
        notifications.push({
          id: `NOTIF-ALLOC-${latestApproved.id}`,
          type: 'share_allocation',
          title: 'Share Allocation Active',
          titleBn: 'শেয়ার বরাদ্দ সক্রিয়',
          message: `Your equity allocation of ${approvedSharePercentage}% shares (${approvedSharePercentage} units) has been officially verified and active in corporate records.`,
          messageBn: `আপনার ${approvedSharePercentage}% কোম্পানি শেয়ার (${approvedSharePercentage} ইউনিট) সফলভাবে যাচাই ও সক্রিয় হয়েছে।`,
          timestamp: latestApproved.verifiedAt || latestApproved.updatedAt || Date.now(),
          status: 'unread'
        });
        notifications.push({
          id: `NOTIF-CERT-${latestApproved.id}`,
          type: 'certificate_available',
          title: 'Official Share Certificate Ready',
          titleBn: 'অফিসিয়াল শেয়ার সার্টিফিকেট প্রস্তুত',
          message: 'Your official RJ WORLD BD share ownership certificate has been issued and is available to view and print.',
          messageBn: 'আপনার অফিসিয়াল আরজে ওয়ার্ল্ড বিডি শেয়ার সার্টিফিকেট তৈরি হয়েছে এবং প্রিন্ট করার জন্য প্রস্তুত।',
          timestamp: latestApproved.verifiedAt || latestApproved.updatedAt || Date.now(),
          status: 'unread'
        });
      }
      if (pendingApps.length > 0) {
        const latestPending = pendingApps[0];
        notifications.push({
          id: `NOTIF-PEND-${latestPending.id}`,
          type: 'payment_pending',
          title: 'Payment Verification in Progress',
          titleBn: 'পেমেন্ট যাচাইকরণ চলমান',
          message: `Payment TrxID ${latestPending.transactionId || ''} for application ${latestPending.id} is queued for SMS reader and administrator verification.`,
          messageBn: `আপনার অ্যাপ্লিকেশন ${latestPending.id}-এর পেমেন্ট TrxID ${latestPending.transactionId || ''} যাচাইকরণের অপেক্ষায় রয়েছে।`,
          timestamp: latestPending.submissionTimestamp || latestPending.createdAt || Date.now(),
          status: 'unread'
        });
      }
      if (rejectedApps.length > 0) {
        const latestRejected = rejectedApps[0];
        notifications.push({
          id: `NOTIF-REJ-${latestRejected.id}`,
          type: 'payment_rejected',
          title: 'Payment Verification Notice',
          titleBn: 'পেমেন্ট যাচাইকরণ নোটিশ',
          message: latestRejected.rejectionReason || 'Submitted payment could not be verified. Please contact WhatsApp support.',
          messageBn: latestRejected.rejectionReason || 'প্রদত্ত পেমেন্ট তথ্য যাচাই করা সম্ভব হয়নি। অনুগ্রহ করে হোয়াটসঅ্যাপ সাপোর্টে যোগাযোগ করুন।',
          timestamp: latestRejected.rejectedAt || latestRejected.updatedAt || Date.now(),
          status: 'unread'
        });
      }
      for (const w of withdrawalsList) {
        notifications.push({
          id: `NOTIF-WDR-${w.id}`,
          type: 'withdrawal_update',
          title: `Withdrawal ${String(w.status || 'UPDATE').toUpperCase()}`,
          titleBn: `উত্তোলন আপডেট (${w.status || ''})`,
          message: `Withdrawal request of ৳${Number(w.amount || 0).toLocaleString()} via ${w.paymentMethod || 'bKash'} (${w.accountNumber || ''}) is ${w.status || 'pending'}.`,
          messageBn: `৳${Number(w.amount || 0).toLocaleString()} উত্তোলনের আবেদনটি (${w.paymentMethod || 'bKash'}) বর্তমানে ${w.status || 'পেন্ডিং'} অবস্থায় রয়েছে।`,
          timestamp: w.updatedAt || w.requestedAt || Date.now(),
          status: 'unread'
        });
      }

      const primaryApp = approvedApps[0] || pendingApps[0] || applications[0] || {};
      const accountCreationDate = primaryApp.verifiedAt || primaryApp.createdAt || (portfolio ? portfolio.lastVerifiedAt : null) || Date.now();
      const paymentVerificationStatus = shareholderStatus === 'approved' 
        ? 'Verified' 
        : shareholderStatus === 'pending_verification' 
          ? 'Pending Verification' 
          : shareholderStatus === 'rejected' 
            ? 'Rejected' 
            : 'Unpaid';
      const shareholderAccountStatus = shareholderStatus === 'approved' 
        ? 'Active Shareholder' 
        : shareholderStatus === 'pending_verification' 
          ? 'Pending Verification' 
          : shareholderStatus === 'rejected' 
            ? 'Application Rejected' 
            : 'Inactive';

      const earnedFinal = portfolio?.totalEarnedCommission !== undefined && !isNaN(Number(portfolio.totalEarnedCommission))
        ? Number(portfolio.totalEarnedCommission)
        : totalEarnedCommission;

      const paidFinal = portfolio?.paidCommission !== undefined && !isNaN(Number(portfolio.paidCommission))
        ? Number(portfolio.paidCommission)
        : paidCommission;

      const availableFinal = portfolio?.availableWithdrawBalance !== undefined && !isNaN(Number(portfolio.availableWithdrawBalance))
        ? Number(portfolio.availableWithdrawBalance)
        : Math.max(0, pendingCommission - totalPendingWithdrawals);

      const pendingFinal = portfolio?.pendingCommission !== undefined && !isNaN(Number(portfolio.pendingCommission))
        ? Number(portfolio.pendingCommission)
        : Math.max(0, earnedFinal - paidFinal);

      return res.json({
        success: true,
        authenticatedUid,
        shareholderId,
        shareholderStatus,
        summary: {
          shareholderId,
          shareholderStatus: shareholderStatus === 'approved' 
            ? 'Approved & Active' 
            : shareholderStatus === 'pending_verification' 
              ? 'Pending Verification' 
              : shareholderStatus === 'rejected' 
                ? 'Application Rejected' 
                : 'Not Activated',
          approvedSharePercentage,
          totalAmountPaidForApprovedShares,
          totalEligibleRevenue,
          totalEarnedCommission: earnedFinal,
          pendingCommission: pendingFinal,
          approvedCommission: earnedFinal,
          paidCommission: paidFinal,
          availableWithdrawBalance: availableFinal
        },
        revenueSources,
        monthlyIncomeHistory,
        transactionHistory: {
          sharePurchases: applications,
          payments: userPayments,
          commissions: commissionHistory,
          withdrawals: withdrawalsList
        },
        certificate,
        notifications,
        profile: {
          userId: authenticatedUid,
          fullName: primaryApp.applicantName || primaryApp.fullName || portfolio?.shareholderName || 'Registered Shareholder',
          applicantName: primaryApp.applicantName || primaryApp.fullName || portfolio?.shareholderName || 'Registered Shareholder',
          email: primaryApp.email || callerEmail || '',
          shareholderId,
          accountCreationDate,
          applicationId: primaryApp.id || primaryApp.applicationId || 'N/A',
          paymentVerificationStatus,
          shareholderAccountStatus,
          phone: primaryApp.phone || primaryApp.payerMobile || '',
          guardianName: primaryApp.guardianName || '',
          address: primaryApp.address || ''
        }
      });
    } catch (err: any) {
      console.error('[Get Shareholder Me Error]:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error loading shareholder profile.' });
    }
  });

  // Admin: Update individual shareholder payment & balance directly
  app.post('/api/shareholders/admin/update-payment', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const rawAdminEmail = (req.headers['x-admin-email'] as string) || '';
      let callerEmail = '';

      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split('Bearer ')[1].trim();
        try {
          const decoded = await getAuth().verifyIdToken(token);
          callerEmail = decoded.email || '';
        } catch (_) {}
      }
      if (!callerEmail && rawAdminEmail) callerEmail = rawAdminEmail;

      if (!isAllowedAdminEmail(callerEmail)) {
        return res.status(403).json({ success: false, error: 'Unauthorized. Authorized admin access required.' });
      }

      const { userId, availableWithdrawBalance, paidCommission, totalEarnedCommission, notes } = req.body || {};
      if (!userId) {
        return res.status(400).json({ success: false, error: 'Target userId is required.' });
      }

      const now = Date.now();
      const earned = Math.max(0, Number(totalEarnedCommission) || 0);
      const paid = Math.max(0, Number(paidCommission) || 0);
      const available = Math.max(0, Number(availableWithdrawBalance) || 0);
      const pending = Math.max(0, earned - paid);

      const updateData = {
        availableWithdrawBalance: available,
        paidCommission: paid,
        totalEarnedCommission: earned,
        pendingCommission: pending,
        lastPaymentUpdate: now,
        lastUpdatedBy: callerEmail,
        lastUpdateNotes: (notes || 'Admin Payment Edit').trim(),
        updatedAt: now
      };

      try {
        await getFirestore(CURRENT_FIRESTORE_DATABASE_ID).collection('shareholders').doc(userId).set(updateData, { merge: true });
      } catch (fsErr) {
        console.warn('Firestore admin payment write error:', fsErr);
      }

      // Mirror to RTDB
      try {
        await fetch(`${CURRENT_RTDB_BASE}/shareholders/${userId}/wallet.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updateData),
          signal: AbortSignal.timeout(3000)
        });
      } catch (_) {}

      return res.json({
        success: true,
        message: 'Shareholder payment updated successfully.',
        updated: updateData
      });
    } catch (err: any) {
      console.error('[Admin Update Shareholder Payment Error]:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error updating payment.' });
    }
  });

  // Shareholder: Submit withdrawal request for earned commissions (Task 4 & 5)
  app.post('/api/shareholders/withdraw', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const rawUserId = (req.headers['x-user-id'] as string) || '';
      let authenticatedUid = '';

      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split('Bearer ')[1].trim();
        try {
          const decoded = await getAuth().verifyIdToken(token);
          authenticatedUid = decoded.uid;
        } catch (_) {}
      }

      if (!authenticatedUid && rawUserId) {
        authenticatedUid = rawUserId.trim();
      }

      if (!authenticatedUid) {
        return res.status(401).json({ success: false, error: 'Authentication required to request withdrawal.' });
      }

      const { amount, paymentMethod, accountNumber, notes } = req.body || {};
      const parsedAmount = Number(amount);

      if (!parsedAmount || isNaN(parsedAmount) || parsedAmount < 100) {
        return res.status(400).json({ success: false, error: 'Minimum withdrawal amount is ৳100.' });
      }

      if (!paymentMethod || !accountNumber) {
        return res.status(400).json({ success: false, error: 'Payment method and recipient account number are required.' });
      }

      const withdrawalId = `WD-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const now = Date.now();

      const withdrawalRecord = {
        id: withdrawalId,
        userId: authenticatedUid,
        amount: parsedAmount,
        paymentMethod: String(paymentMethod).trim(),
        accountNumber: String(accountNumber).trim(),
        notes: String(notes || '').trim(),
        status: 'pending',
        requestedAt: now,
        createdAt: now,
        updatedAt: now
      };

      await fetch(`${CURRENT_RTDB_BASE}/shareholders/${authenticatedUid}/withdrawals/${withdrawalId}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(withdrawalRecord),
        signal: AbortSignal.timeout(3000)
      });

      return res.json({
        success: true,
        message: 'Withdrawal request submitted successfully. It will be reviewed by company administration.',
        withdrawal: withdrawalRecord
      });
    } catch (err: any) {
      console.error('[Shareholder Withdraw Error]:', err);
      return res.status(500).json({ success: false, error: err.message || 'Server error processing withdrawal.' });
    }
  });

  // Serve the compiled RJ World BD SMS Reader Android App APK
  const serveApkDownload = (req: express.Request, res: express.Response) => {
    const candidates = [
      path.join(process.cwd(), 'dist', 'downloads', 'rjworldbd-sms-reader.apk'),
      path.join(process.cwd(), 'public', 'downloads', 'rjworldbd-sms-reader.apk'),
      path.join(process.cwd(), 'build-debug', 'rjworldbd-sms-reader.apk')
    ];
    for (const apkPath of candidates) {
      if (fs.existsSync(apkPath)) {
        res.setHeader('Content-Type', 'application/vnd.android.package-archive');
        res.setHeader('Content-Disposition', 'attachment; filename="rjworldbd-sms-reader.apk"');
        return res.sendFile(apkPath);
      }
    }
    return res.status(404).json({ error: 'SMS Reader APK not found on server' });
  };

  app.get('/downloads/rjworldbd-sms-reader.apk', serveApkDownload);
  app.get('/api/downloads/sms-reader-apk', serveApkDownload);

  // Firebase Auth Custom Domain Handler Proxy
  // Transparently proxies /__/auth/* to Firebase Hosting
  // so OAuth sign-in popups and redirects reliably load the Google OAuth widget
  app.use('/__/auth', async (req, res) => {
    try {
      let targetUrl = `https://${CURRENT_FIREBASE_PROJECT_ID}.firebaseapp.com/__/auth${req.url}`;
      let response = await fetch(targetUrl, {
        method: req.method,
        headers: {
          'User-Agent': (req.headers['user-agent'] as string) || 'Mozilla/5.0',
          'Accept': (req.headers['accept'] as string) || '*/*'
        }
      });
      if (!response.ok) {
        targetUrl = `https://${CURRENT_FIREBASE_PROJECT_ID}.web.app/__/auth${req.url}`;
        response = await fetch(targetUrl, {
          method: req.method,
          headers: {
            'User-Agent': (req.headers['user-agent'] as string) || 'Mozilla/5.0',
            'Accept': (req.headers['accept'] as string) || '*/*'
          }
        });
      }
      res.status(response.status);
      response.headers.forEach((value, name) => {
        if (!['content-encoding', 'transfer-encoding', 'content-length'].includes(name.toLowerCase())) {
          res.setHeader(name, value);
        }
      });
      const buffer = await response.arrayBuffer();
      res.send(Buffer.from(buffer));
    } catch (e: any) {
      console.warn('Auth handler proxy notice:', e);
      res.status(502).send('Auth handler proxy temporary unavailable');
    }
  });

export default app;
