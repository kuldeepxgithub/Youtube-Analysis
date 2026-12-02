import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchPublicYouTubeChannel } from './src/server/youtubeFetcher.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'yt-competitor-intelligence' });
  });

  // Real-time Server-Sent Events endpoint exposing actual processing stages
  app.get('/api/youtube/analyze-stream', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let closed = false;
    req.on('close', () => {
      closed = true;
    });

    const sendEvent = (event: string, payload: unknown) => {
      if (closed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const result = await fetchPublicYouTubeChannel(rawUrl, (progress) => {
        sendEvent('progress', progress);
      });

      if (result.ok && result.data) {
        sendEvent('complete', result);
      } else {
        sendEvent('error_result', {
          ok: false,
          code: result.code || 'SOURCE_RESTRICTED',
          error: result.error || 'Could not retrieve public channel data.',
        });
      }
    } catch (err) {
      sendEvent('error_result', {
        ok: false,
        code: 'NETWORK_ERROR',
        error: err instanceof Error ? err.message : 'Unexpected server error while fetching channel data.',
      });
    } finally {
      if (!closed) {
        res.end();
      }
    }
  });

  // Standard POST endpoint for non-streaming clients
  app.post('/api/youtube/analyze', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    try {
      const result = await fetchPublicYouTubeChannel(rawUrl);
      if (!result.ok) {
        const status = result.code === 'INVALID_URL' ? 400 : result.code === 'CHANNEL_NOT_FOUND' ? 404 : 502;
        res.status(status).json(result);
        return;
      }
      res.json(result);
    } catch (err) {
      res.status(500).json({
        ok: false,
        code: 'NETWORK_ERROR',
        error: err instanceof Error ? err.message : 'Unexpected error retrieving channel data.',
      });
    }
  });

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
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`YT Competitor Intelligence server running on http://localhost:${PORT}`);
  });
}

startServer();
