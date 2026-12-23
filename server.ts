import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Load public Firebase web config for ID token verification (no IAM / no private secrets)
let firebaseWebApiKey = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: string };
    firebaseWebApiKey = raw.apiKey ?? '';
  }
} catch {
  firebaseWebApiKey = '';
}

// Shared server-side Gemini client
const geminiApiKey = process.env.GEMINI_API_KEY || '';
const ai = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
const defaultJsonParser = express.json({ limit: '1mb' });
app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.path === '/api/ai/scan-image') {
    next();
    return;
  }
  defaultJsonParser(req, res, next);
});

// Security headers suitable for iframe preview
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Simple in-memory per-IP sliding window rate limiter
const rateBuckets = new Map<string, number[]>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (hits.length >= maxRequests) {
    rateBuckets.set(key, hits);
    return false;
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  return true;
}

// Verify Firebase Auth ID token via Identity Toolkit accounts:lookup (no Admin IAM required)
async function requireFirebaseAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in with Google.' });
    return;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 4096) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }
  if (!firebaseWebApiKey) {
    res.status(503).json({ error: 'Authentication service is not configured on this server.' });
    return;
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }
    const payload = (await verifyRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = payload.users?.[0];
    if (!user?.localId) {
      res.status(401).json({ error: 'Unable to verify user identity.' });
      return;
    }
    (req as Request & { authUser?: { uid: string; email: string } }).authUser = {
      uid: user.localId,
      email: user.email ?? '',
    };
    next();
  } catch {
    res.status(502).json({ error: 'Unable to reach authentication verifier.' });
  }
}

const CategoryEnum = z.enum([
  'road_damage',
  'garbage_collection',
  'water_leakage',
  'drainage',
  'streetlights',
  'damaged_footpaths',
  'other',
]);

const PriorityEnum = z.enum(['low', 'medium', 'high', 'critical']);

const TriageRequestSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(2000),
  selectedCategory: CategoryEnum.optional(),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  nearbyComplaints: z
    .array(
      z.object({
        complaintNumber: z.string().max(24),
        title: z.string().max(120),
        category: CategoryEnum,
        status: z.string().max(32),
        distanceMeters: z.number().finite().min(0).max(50000),
        description: z.string().max(300),
      })
    )
    .max(8)
    .default([]),
});

const ReverseGeoSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
});

const ScanImageSchema = z.object({
  imageBase64: z.string().min(100).max(7_000_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional(),
  nearbyComplaints: z
    .array(
      z.object({
        complaintNumber: z.string().max(24),
        title: z.string().max(120),
        category: CategoryEnum,
        status: z.string().max(32),
        distanceMeters: z.number().finite().min(0).max(50000),
        description: z.string().max(300),
      })
    )
    .max(8)
    .default([]),
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// Server-side multimodal Gemini Vision scan: identifies the civic issue directly from an uploaded photo
app.post(
  '/api/ai/scan-image',
  express.json({ limit: '8mb' }),
  async (req: Request, res: Response) => {
    const clientKey = `scan:${req.ip || 'unknown'}`;
    if (!checkRateLimit(clientKey, 12, 60_000)) {
      res.status(429).json({
        error: 'Too many photo scans right now. Please wait a minute and try again.',
      });
      return;
    }

    if (!ai) {
      res.status(503).json({
        error: 'Photo scanning is unavailable because GEMINI_API_KEY is not configured in server secrets.',
      });
      return;
    }

    const parsed = ScanImageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please upload a valid JPG, PNG, or WebP photograph (max 5 MB).',
      });
      return;
    }

    const { imageBase64, mimeType, lat, lng, nearbyComplaints } = parsed.data;
    const rawBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
    const estimatedBytes = Math.floor((rawBase64.length * 3) / 4);
    if (estimatedBytes > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'Photograph exceeds the 5 MB limit.' });
      return;
    }

    const nearbySummary =
      nearbyComplaints.length > 0
        ? nearbyComplaints
            .map(
              (c) =>
                `- ${c.complaintNumber} (${c.category}, ${c.status}, ${c.distanceMeters}m away): "${c.title}" — ${c.description}`
            )
            .join('\n')
        : 'None within 350 meters.';

    const locationLine =
      typeof lat === 'number' && typeof lng === 'number'
        ? `Reported coordinates: ${lat.toFixed(5)}, ${lng.toFixed(5)}`
        : 'Coordinates not finalized yet.';

    const textPrompt = [
      'Inspect this photograph carefully to identify what public civic infrastructure issue it shows.',
      'Return structured complaint draft fields ready to file with a municipal 311 department.',
      locationLine,
      'Nearby complaints within 350m:',
      nearbySummary,
      'Department codes:',
      '- PWD: Public Works & Roads (road_damage, damaged_footpaths)',
      '- SAN: Sanitation & Waste (garbage_collection)',
      '- WDS: Water & Drainage Services (water_leakage, drainage)',
      '- ELC: Street Lighting & Electrical (streetlights)',
      '- GEN: General Civic Services (other)',
      'If no civic defect is clearly visible, set detectedIssue=false and explain honestly what you see in description and rationale.',
    ].join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: rawBase64,
          },
          {
            type: 'text',
            text: textPrompt,
          },
        ],
        store: false,
        system_instruction:
          'You are a municipal field-inspection vision analyst. Examine only what is genuinely visible in the uploaded photo. Never fabricate hidden damage or fake measurements. Output a crisp 5-10 word title, a factual 2-3 sentence description of the visible issue, accurate category/priority/departmentCode, safetyFlag (true for immediate hazards like open manholes, live wires, major water leaks, deep roadway holes, dark crosswalks), confidence (0 to 1), and nearby duplicate check.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              detectedIssue: { type: 'boolean' },
              title: { type: 'string' },
              description: { type: 'string' },
              suggestedCategory: {
                type: 'string',
                enum: [
                  'road_damage',
                  'garbage_collection',
                  'water_leakage',
                  'drainage',
                  'streetlights',
                  'damaged_footpaths',
                  'other',
                ],
              },
              suggestedPriority: {
                type: 'string',
                enum: ['low', 'medium', 'high', 'critical'],
              },
              suggestedDepartmentCode: {
                type: 'string',
                enum: ['PWD', 'SAN', 'WDS', 'ELC', 'GEN'],
              },
              rationale: { type: 'string' },
              safetyFlag: { type: 'boolean' },
              confidence: { type: 'number' },
              duplicateAssessment: {
                type: 'object',
                properties: {
                  isLikelyDuplicate: { type: 'boolean' },
                  duplicateNumber: { type: 'string' },
                  confidence: { type: 'number' },
                  reason: { type: 'string' },
                },
                required: ['isLikelyDuplicate', 'duplicateNumber', 'confidence', 'reason'],
              },
            },
            required: [
              'detectedIssue',
              'title',
              'description',
              'suggestedCategory',
              'suggestedPriority',
              'suggestedDepartmentCode',
              'rationale',
              'safetyFlag',
              'confidence',
              'duplicateAssessment',
            ],
          },
        },
      });

      const text = interaction.output_text?.trim();
      if (!text) {
        res.status(502).json({ error: 'Empty response from photo scanner.' });
        return;
      }

      const result = JSON.parse(text) as {
        detectedIssue: boolean;
        title: string;
        description: string;
        suggestedCategory: string;
        suggestedPriority: string;
        suggestedDepartmentCode: string;
        rationale: string;
        safetyFlag: boolean;
        confidence: number;
        duplicateAssessment: {
          isLikelyDuplicate: boolean;
          duplicateNumber: string;
          confidence: number;
          reason: string;
        };
      };

      res.json({
        detectedIssue: Boolean(result.detectedIssue),
        title: String(result.title || '').slice(0, 120),
        description: String(result.description || '').slice(0, 1800),
        suggestedCategory: result.suggestedCategory,
        suggestedPriority: result.suggestedPriority,
        suggestedDepartmentCode: result.suggestedDepartmentCode,
        rationale: String(result.rationale || '').slice(0, 580),
        safetyFlag: Boolean(result.safetyFlag),
        confidence: Math.max(0, Math.min(1, Number(result.confidence || 0))),
        duplicateAssessment: {
          isLikelyDuplicate: Boolean(result.duplicateAssessment?.isLikelyDuplicate),
          duplicateNumber: String(result.duplicateAssessment?.duplicateNumber || '').slice(0, 20),
          confidence: Math.max(
            0,
            Math.min(1, Number(result.duplicateAssessment?.confidence || 0))
          ),
          reason: String(result.duplicateAssessment?.reason || '').slice(0, 300),
        },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Photo scan failed.';
      if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'Gemini API quota reached. Please try again shortly or check your API plan.',
        });
        return;
      }
      if (
        message.includes('403') ||
        message.includes('API_KEY_INVALID') ||
        message.includes('401')
      ) {
        res.status(502).json({
          error: 'Gemini API key was rejected. Check GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }
      res.status(502).json({ error: 'Unable to scan this photograph right now. Please try again.' });
    }
  }
);

// Server-side Gemini AI complaint classification, priority, department suggestion & duplicate check
app.post('/api/ai/triage', requireFirebaseAuth, async (req: Request, res: Response) => {
  const clientKey = `triage:${req.ip || 'unknown'}`;
  if (!checkRateLimit(clientKey, 20, 60_000)) {
    res.status(429).json({ error: 'Too many triage requests. Please wait a minute and try again.' });
    return;
  }

  if (!ai) {
    res.status(503).json({
      error: 'AI triage is unavailable because GEMINI_API_KEY is not configured in server secrets.',
    });
    return;
  }

  const parsed = TriageRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid complaint details provided for analysis.' });
    return;
  }

  const { title, description, selectedCategory, lat, lng, nearbyComplaints } = parsed.data;

  const nearbySummary =
    nearbyComplaints.length > 0
      ? nearbyComplaints
          .map(
            (c) =>
              `- ${c.complaintNumber} (${c.category}, ${c.status}, ${c.distanceMeters}m away): "${c.title}" — ${c.description}`
          )
          .join('\n')
      : 'None within 350 meters.';

  const prompt = [
    'Analyze this public civic grievance report and return structured triage guidance.',
    `Citizen title: ${title}`,
    `Citizen description: ${description}`,
    `Citizen selected category: ${selectedCategory ?? 'not provided'}`,
    `Location coordinates: ${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    'Nearby active/historical complaints within 350m:',
    nearbySummary,
    'Department codes available:',
    '- PWD: Public Works & Roads (road_damage, damaged_footpaths)',
    '- SAN: Sanitation & Waste (garbage_collection)',
    '- WDS: Water & Drainage Services (water_leakage, drainage)',
    '- ELC: Street Lighting & Electrical (streetlights)',
    '- GEN: General Civic Services (other)',
  ].join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      store: false,
      system_instruction:
        'You are a municipal 311 civic triage analyst. Classify complaints strictly into the allowed categories, priorities, and department codes. Flag safety hazards (live wires, open manholes, pressurized main breaks, blocked emergency lanes) as high or critical with safetyFlag=true. Assess whether the report duplicates one of the listed nearby complaints based on proximity, category, and description. Keep rationale and duplicate reason concise (1-2 sentences each).',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            suggestedCategory: {
              type: 'string',
              enum: [
                'road_damage',
                'garbage_collection',
                'water_leakage',
                'drainage',
                'streetlights',
                'damaged_footpaths',
                'other',
              ],
            },
            suggestedPriority: {
              type: 'string',
              enum: ['low', 'medium', 'high', 'critical'],
            },
            suggestedDepartmentCode: {
              type: 'string',
              enum: ['PWD', 'SAN', 'WDS', 'ELC', 'GEN'],
            },
            rationale: { type: 'string' },
            safetyFlag: { type: 'boolean' },
            duplicateAssessment: {
              type: 'object',
              properties: {
                isLikelyDuplicate: { type: 'boolean' },
                duplicateNumber: { type: 'string' },
                confidence: { type: 'number' },
                reason: { type: 'string' },
              },
              required: ['isLikelyDuplicate', 'duplicateNumber', 'confidence', 'reason'],
            },
          },
          required: [
            'suggestedCategory',
            'suggestedPriority',
            'suggestedDepartmentCode',
            'rationale',
            'safetyFlag',
            'duplicateAssessment',
          ],
        },
      },
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'Empty response from AI triage service.' });
      return;
    }

    const result = JSON.parse(text) as {
      suggestedCategory: string;
      suggestedPriority: string;
      suggestedDepartmentCode: string;
      rationale: string;
      safetyFlag: boolean;
      duplicateAssessment: {
        isLikelyDuplicate: boolean;
        duplicateNumber: string;
        confidence: number;
        reason: string;
      };
    };

    res.json({
      ...result,
      rationale: String(result.rationale || '').slice(0, 580),
      duplicateAssessment: {
        isLikelyDuplicate: Boolean(result.duplicateAssessment?.isLikelyDuplicate),
        duplicateNumber: String(result.duplicateAssessment?.duplicateNumber || '').slice(0, 20),
        confidence: Math.max(0, Math.min(1, Number(result.duplicateAssessment?.confidence || 0))),
        reason: String(result.duplicateAssessment?.reason || '').slice(0, 300),
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'AI triage failed.';
    if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({
        error: 'Gemini API quota reached. Please try again shortly or check your API plan.',
      });
      return;
    }
    if (message.includes('403') || message.includes('API_KEY_INVALID') || message.includes('401')) {
      res.status(502).json({
        error: 'Gemini API key was rejected. Check GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }
    res.status(502).json({ error: 'Unable to complete AI complaint triage right now.' });
  }
});

// Server-side proxy for Google Maps Geocoding REST API (prevents client CORS issues)
app.post('/api/geo/reverse', async (req: Request, res: Response) => {
  const clientKey = `geo:${req.ip || 'unknown'}`;
  if (!checkRateLimit(clientKey, 30, 60_000)) {
    res.status(429).json({ error: 'Geocoding rate limit exceeded. Please wait briefly.' });
    return;
  }

  const parsed = ReverseGeoSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid latitude and longitude are required.' });
    return;
  }

  const mapsKey = process.env.VITE_GOOGLE_MAPS_API_KEY || '';
  if (!mapsKey) {
    res.status(503).json({ error: 'Google Maps API key is not configured.' });
    return;
  }

  const { lat, lng } = parsed.data;
  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${encodeURIComponent(
      `${lat},${lng}`
    )}&key=${encodeURIComponent(mapsKey)}`;
    const geoRes = await fetch(url);
    if (geoRes.status === 429) {
      res.status(429).json({ status: 'RESOURCE_EXHAUSTED', error: 'Google Maps quota reached.' });
      return;
    }
    const data = (await geoRes.json()) as {
      status?: string;
      error_message?: string;
      results?: Array<{ formatted_address?: string }>;
    };
    if (data.status === 'OVER_QUERY_LIMIT' || data.status === 'RESOURCE_EXHAUSTED') {
      res.status(429).json({ status: 'RESOURCE_EXHAUSTED', error: 'Google Maps quota reached.' });
      return;
    }
    const address = data.results?.[0]?.formatted_address || '';
    res.json({ address, status: data.status ?? 'OK' });
  } catch {
    res.status(502).json({ error: 'Reverse geocoding request failed.' });
  }
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CivicConnect server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CivicConnect server:', err);
  process.exit(1);
});
