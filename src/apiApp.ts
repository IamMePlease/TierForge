import path from 'node:path';
import express from 'express';
import {
  loginWithPassword,
  registerUserAccount,
  revokeSession,
} from './db/auth.ts';
import { ensureSchema, hasDatabaseConfig } from './db/index.ts';
import {
  createRankingRecord,
  createTemplateRecord,
  deleteTemplateRecord,
  deleteUserRanking,
  getRankingByShareId,
  getTemplateBySlug,
  getTemplateConsensus,
  getUploadedAsset,
  incrementTemplateUseCount,
  listTemplates,
  listUserRankings,
  saveUploadedAsset,
  updateRankingRecord,
  updateTemplateRecord,
} from './db/queries.ts';
import {
  ensureSeedTemplates,
  getFallbackPublicTemplates,
  getFallbackTemplateBySlug,
  getFallbackTemplateConsensus,
} from './db/seed.ts';
import {
  DATABASE_UNCONFIGURED_ERROR,
  optionalAuth,
  requireAuth,
  type AuthRequest,
} from './middleware/auth.ts';
import type {
  BoardConfig,
  PlacementsMap,
  StartMode,
  TierItem,
  TierRow,
} from './types/tier.ts';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;
const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,24}$/;

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', true);

  // Guard against hosts (e.g., Vercel @vercel/node) that pre-parse req.body before Express middleware runs
  app.use((req, _res, next) => {
    const r = req as express.Request & { _body?: boolean };
    if (req.body !== undefined && !r._body) {
      r._body = true;
    }
    next();
  });
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, database: hasDatabaseConfig() });
  });

  // Username + Password Auth (unique usernames)
  app.post('/api/auth/register', async (req, res) => {
    if (!hasDatabaseConfig()) {
      res.status(503).json({ error: DATABASE_UNCONFIGURED_ERROR });
      return;
    }
    try {
      await ensureSchema();
      const { username, password } = req.body ?? {};
      if (typeof username !== 'string' || !USERNAME_REGEX.test(username.trim())) {
        res.status(400).json({
          error: 'Username must be 3–24 characters using letters, numbers, or underscores.',
        });
        return;
      }
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
        return;
      }

      const result = await registerUserAccount({ username, password });
      if (result.status === 'conflict') {
        res.status(409).json({ error: result.error });
        return;
      }

      res.status(201).json({
        token: result.token,
        user: result.user,
      });
    } catch (error) {
      console.error('Register error:', error);
      res.status(500).json({ error: 'Failed to create account.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    if (!hasDatabaseConfig()) {
      res.status(503).json({ error: DATABASE_UNCONFIGURED_ERROR });
      return;
    }
    try {
      await ensureSchema();
      const body = req.body ?? {};
      const username = typeof body.username === 'string' ? body.username : body.identifier;
      const password = body.password;
      if (typeof username !== 'string' || typeof password !== 'string') {
        res.status(400).json({ error: 'Username and password are required.' });
        return;
      }
      const result = await loginWithPassword({ username, password });
      if (result.status === 'invalid') {
        res.status(401).json({ error: result.error });
        return;
      }

      res.json({ token: result.token, user: result.user });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ error: 'Failed to sign in.' });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    if (!hasDatabaseConfig()) {
      res.json({ ok: true });
      return;
    }
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (token) await revokeSession(token);
      res.json({ ok: true });
    } catch {
      res.json({ ok: true });
    }
  });

  app.get('/api/me', requireAuth, (req: AuthRequest, res) => {
    res.json({ user: req.user });
  });

  // CORS-safe uploaded image asset delivery
  app.get('/api/assets/:id', async (req, res) => {
    if (!hasDatabaseConfig()) {
      res.status(404).json({ error: 'Asset not found' });
      return;
    }
    try {
      await ensureSchema();
      const assetId = String(req.params.id || '').trim();
      if (!/^[a-f0-9]{10,40}$/i.test(assetId)) {
        res.status(400).json({ error: 'Invalid asset id' });
        return;
      }
      const asset = await getUploadedAsset(assetId);
      if (!asset) {
        res.status(404).json({ error: 'Asset not found' });
        return;
      }
      const buf = Buffer.from(asset.dataBase64, 'base64');
      res.setHeader('Content-Type', asset.mimeType);
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.send(buf);
    } catch (error) {
      console.error('Failed to serve asset:', error);
      res.status(500).json({ error: 'Failed to load asset' });
    }
  });

  app.post('/api/assets', optionalAuth, async (req: AuthRequest, res) => {
    if (!hasDatabaseConfig()) {
      res.status(503).json({ error: DATABASE_UNCONFIGURED_ERROR });
      return;
    }
    try {
      await ensureSchema();
      const { filename, mimeType, dataBase64 } = req.body ?? {};
      if (
        typeof filename !== 'string' ||
        typeof mimeType !== 'string' ||
        typeof dataBase64 !== 'string'
      ) {
        res.status(400).json({ error: 'Invalid upload payload' });
        return;
      }

      const normalizedMime = mimeType.toLowerCase();
      if (!ALLOWED_IMAGE_MIME_TYPES.has(normalizedMime)) {
        res.status(400).json({ error: 'Unsupported image format. Use PNG, JPEG, WebP, or GIF.' });
        return;
      }

      const rawBase64 = dataBase64.replace(/^data:[^;]+;base64,/, '').trim();
      if (!/^[A-Za-z0-9+/=]+$/.test(rawBase64)) {
        res.status(400).json({ error: 'Malformed base64 image data' });
        return;
      }

      const buf = Buffer.from(rawBase64, 'base64');
      if (buf.length === 0 || buf.length > MAX_UPLOAD_BYTES) {
        res.status(400).json({ error: 'Image must be between 1 byte and 3 MB.' });
        return;
      }

      const safeFilename = path.basename(filename).slice(0, 120) || 'image.png';
      const id = await saveUploadedAsset({
        userId: req.user?.id ?? null,
        filename: safeFilename,
        mimeType: normalizedMime,
        dataBase64: rawBase64,
        byteSize: buf.length,
      });

      res.status(201).json({ id, url: `/api/assets/${id}` });
    } catch (error) {
      console.error('Upload error:', error);
      res.status(500).json({ error: 'Failed to store uploaded image' });
    }
  });

  // Templates
  app.get('/api/templates', optionalAuth, async (req: AuthRequest, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'popular';
    const mine = req.query.mine === 'true';

    if (!hasDatabaseConfig()) {
      if (mine) {
        res.status(503).json({ error: DATABASE_UNCONFIGURED_ERROR });
        return;
      }
      res.json({ templates: getFallbackPublicTemplates({ q, category, sort }) });
      return;
    }

    try {
      await ensureSeedTemplates();

      if (mine && !req.user) {
        res.status(401).json({ error: 'Sign in required to view your templates' });
        return;
      }

      const rows = await listTemplates({
        q,
        category,
        sort,
        mineUserId: mine ? req.user!.id : null,
        currentUserId: req.user?.id ?? null,
      });

      res.json({ templates: rows });
    } catch (error) {
      console.error('List templates error:', error);
      res.status(500).json({ error: 'Failed to load templates' });
    }
  });

  app.get('/api/templates/:slug', optionalAuth, async (req: AuthRequest, res) => {
    const slug = String(req.params.slug || '').trim();
    if (!hasDatabaseConfig()) {
      const tpl = getFallbackTemplateBySlug(slug);
      if (!tpl) {
        res.status(404).json({ error: 'Template not found' });
        return;
      }
      res.json({ template: tpl });
      return;
    }

    try {
      await ensureSeedTemplates();
      const template = await getTemplateBySlug(slug, req.user?.id ?? null);
      if (!template) {
        res.status(404).json({ error: 'Template not found' });
        return;
      }
      res.json({ template });
    } catch (error) {
      console.error('Get template error:', error);
      res.status(500).json({ error: 'Failed to load template' });
    }
  });

  app.post('/api/templates/:slug/use', async (req, res) => {
    if (!hasDatabaseConfig()) {
      res.json({ ok: true });
      return;
    }
    try {
      await ensureSchema();
      const slug = String(req.params.slug || '').trim();
      await incrementTemplateUseCount(slug);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to track template usage' });
    }
  });

  app.get('/api/templates/:slug/consensus', async (req, res) => {
    const slug = String(req.params.slug || '').trim();
    if (!hasDatabaseConfig()) {
      res.json(getFallbackTemplateConsensus(slug));
      return;
    }
    try {
      await ensureSeedTemplates();
      const consensus = await getTemplateConsensus(slug);
      res.json(consensus);
    } catch (error) {
      console.error('Consensus error:', error);
      res.status(500).json({ error: 'Failed to load community consensus' });
    }
  });

  app.post('/api/templates', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.user!;
      const body = req.body ?? {};
      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
      if (!title) {
        res.status(400).json({ error: 'Template title is required.' });
        return;
      }
      const description =
        typeof body.description === 'string' ? body.description.trim().slice(0, 600) : '';
      const category =
        typeof body.category === 'string' && body.category.trim()
          ? body.category.trim().slice(0, 40)
          : 'General';
      const tags = Array.isArray(body.tags)
        ? body.tags
            .filter((t: unknown): t is string => typeof t === 'string' && t.trim().length > 0)
            .map((t: string) => t.trim().slice(0, 24))
            .slice(0, 8)
        : [];
      const coverUrl = typeof body.coverUrl === 'string' ? body.coverUrl.trim().slice(0, 500) : '';
      const startMode: StartMode = body.startMode === 'pre_ranked' ? 'pre_ranked' : 'empty';
      const isPublic = body.isPublic !== false;
      const boardConfig = body.boardConfig as BoardConfig;
      const tiers = Array.isArray(body.tiers) ? (body.tiers as TierRow[]) : [];
      const items = Array.isArray(body.items) ? (body.items as TierItem[]) : [];
      const initialPlacements = (body.initialPlacements ?? {}) as PlacementsMap;

      if (tiers.length === 0 || items.length === 0) {
        res.status(400).json({ error: 'Templates must include at least one tier and one item.' });
        return;
      }

      const template = await createTemplateRecord({
        authorId: user.id,
        authorName: user.username || user.displayName,
        title,
        description,
        category,
        tags,
        coverUrl,
        startMode,
        boardConfig,
        tiers,
        items,
        initialPlacements,
        isPublic,
      });

      res.status(201).json({ template });
    } catch (error) {
      console.error('Create template error:', error);
      res.status(500).json({ error: 'Failed to publish template' });
    }
  });

  app.put('/api/templates/:slug', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.user!;
      const slug = String(req.params.slug || '').trim();
      const body = req.body ?? {};
      const result = await updateTemplateRecord(slug, user.id, {
        title: typeof body.title === 'string' ? body.title.trim().slice(0, 120) : undefined,
        description:
          typeof body.description === 'string' ? body.description.trim().slice(0, 600) : undefined,
        category: typeof body.category === 'string' ? body.category.trim().slice(0, 40) : undefined,
        tags: Array.isArray(body.tags)
          ? body.tags
              .filter((t: unknown): t is string => typeof t === 'string' && t.trim().length > 0)
              .map((t: string) => t.trim().slice(0, 24))
              .slice(0, 8)
          : undefined,
        coverUrl: typeof body.coverUrl === 'string' ? body.coverUrl.trim().slice(0, 500) : undefined,
        startMode: body.startMode === 'pre_ranked' || body.startMode === 'empty' ? body.startMode : undefined,
        boardConfig: body.boardConfig,
        tiers: Array.isArray(body.tiers) ? body.tiers : undefined,
        items: Array.isArray(body.items) ? body.items : undefined,
        initialPlacements: body.initialPlacements,
        isPublic: typeof body.isPublic === 'boolean' ? body.isPublic : undefined,
      });

      if (result === 'not_found') {
        res.status(404).json({ error: 'Template not found' });
        return;
      }
      if (result === 'forbidden') {
        res.status(403).json({ error: 'You do not have permission to edit this template' });
        return;
      }
      res.json({ template: result });
    } catch (error) {
      console.error('Update template error:', error);
      res.status(500).json({ error: 'Failed to update template' });
    }
  });

  app.delete('/api/templates/:slug', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.user!;
      const slug = String(req.params.slug || '').trim();
      const result = await deleteTemplateRecord(slug, user.id);
      if (result === 'not_found') {
        res.status(404).json({ error: 'Template not found' });
        return;
      }
      if (result === 'forbidden') {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Delete template error:', error);
      res.status(500).json({ error: 'Failed to delete template' });
    }
  });

  // Rankings (Cloud sync for signed-in users + anonymous public snapshots for guests)
  app.get('/api/rankings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await listUserRankings(req.user!.id);
      res.json({ rankings: rows });
    } catch (error) {
      console.error('List rankings error:', error);
      res.status(500).json({ error: 'Failed to load saved rankings' });
    }
  });

  app.post('/api/rankings', optionalAuth, async (req: AuthRequest, res) => {
    if (!hasDatabaseConfig()) {
      res.status(503).json({ error: DATABASE_UNCONFIGURED_ERROR });
      return;
    }
    try {
      await ensureSchema();
      const body = req.body ?? {};
      const title =
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 140)
          : 'Untitled Tier List';
      const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 240) : '';
      const boardConfig = body.boardConfig as BoardConfig;
      const tiers = Array.isArray(body.tiers) ? (body.tiers as TierRow[]) : [];
      const items = Array.isArray(body.items) ? (body.items as TierItem[]) : [];
      const placements = (body.placements ?? {}) as PlacementsMap;
      const templateId = typeof body.templateId === 'number' ? body.templateId : null;
      const templateSlug = typeof body.templateSlug === 'string' ? body.templateSlug : null;
      const isPublic = body.isPublic !== false;

      if (!boardConfig || tiers.length === 0) {
        res.status(400).json({ error: 'Invalid tier list payload' });
        return;
      }

      const ranking = await createRankingRecord({
        userId: req.user?.id ?? null,
        templateId,
        templateSlug,
        title,
        subtitle,
        boardConfig,
        tiers,
        items,
        placements,
        isPublic,
      });

      res.status(201).json({ ranking });
    } catch (error) {
      console.error('Create ranking error:', error);
      res.status(500).json({ error: 'Failed to save ranking' });
    }
  });

  app.get('/api/rankings/:shareId', optionalAuth, async (req: AuthRequest, res) => {
    if (!hasDatabaseConfig()) {
      res.status(503).json({ error: DATABASE_UNCONFIGURED_ERROR });
      return;
    }
    try {
      await ensureSchema();
      const shareId = String(req.params.shareId || '').trim();
      const ranking = await getRankingByShareId(shareId, req.user?.id ?? null);
      if (!ranking) {
        res.status(404).json({ error: 'Shared ranking not found' });
        return;
      }
      res.json({ ranking });
    } catch (error) {
      console.error('Get ranking error:', error);
      res.status(500).json({ error: 'Failed to load ranking' });
    }
  });

  app.put('/api/rankings/:shareId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const shareId = String(req.params.shareId || '').trim();
      const body = req.body ?? {};
      const result = await updateRankingRecord(shareId, req.user!.id, {
        title: typeof body.title === 'string' ? body.title.trim().slice(0, 140) : undefined,
        subtitle: typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 240) : undefined,
        boardConfig: body.boardConfig,
        tiers: Array.isArray(body.tiers) ? body.tiers : undefined,
        items: Array.isArray(body.items) ? body.items : undefined,
        placements: body.placements,
        isPublic: typeof body.isPublic === 'boolean' ? body.isPublic : undefined,
      });

      if (result === 'not_found') {
        res.status(404).json({ error: 'Ranking not found' });
        return;
      }
      if (result === 'forbidden') {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      res.json({ ranking: result });
    } catch (error) {
      console.error('Update ranking error:', error);
      res.status(500).json({ error: 'Failed to update ranking' });
    }
  });

  app.delete('/api/rankings/:shareId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const shareId = String(req.params.shareId || '').trim();
      const result = await deleteUserRanking(shareId, req.user!.id);
      if (result === 'not_found') {
        res.status(404).json({ error: 'Ranking not found' });
        return;
      }
      if (result === 'forbidden') {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Delete ranking error:', error);
      res.status(500).json({ error: 'Failed to delete ranking' });
    }
  });

  return app;
}
