import http from 'node:http';
import https from 'node:https';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('../dist/north-star.ui/browser', import.meta.url)));
const api = new URL(process.env.API_TARGET ?? 'http://127.0.0.1:5212');
const port = Number(process.env.UI_PORT ?? 4201);
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};
// Local QA server. Production hosting must configure its own reverse proxy and security headers.
http
  .createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (/^\/(api|health)(\/|$)/.test(url.pathname)) {
      const upstream = (api.protocol === 'https:' ? https : http).request(
        new URL(url.pathname + url.search, api),
        {
          method: request.method,
          headers: { ...request.headers, host: api.host },
        },
        (incoming) => {
          response.writeHead(incoming.statusCode ?? 502, incoming.headers);
          incoming.pipe(response);
        },
      );
      upstream.on('error', () => {
        response.writeHead(502, { 'Content-Type': 'application/problem+json' });
        response.end(JSON.stringify({ title: 'API unavailable', status: 502 }));
      });
      request.pipe(upstream);
      return;
    }
    try {
      let file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
      if (file !== root && !file.startsWith(root + path.sep)) {
        response.writeHead(403);
        response.end();
        return;
      }
      try {
        if (!(await stat(file)).isFile()) file = path.join(root, 'index.html');
      } catch {
        if (path.extname(file)) {
          response.writeHead(404);
          response.end();
          return;
        }
        file = path.join(root, 'index.html');
      }
      response.writeHead(200, {
        'Content-Type': types[path.extname(file)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Content-Security-Policy':
          "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' http: https:; connect-src 'self' https:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; trusted-types angular angular#bundler; require-trusted-types-for 'script'",
      });
      response.end(await readFile(file));
    } catch {
      response.writeHead(500);
      response.end();
    }
  })
  .listen(port, '127.0.0.1', () =>
    console.log(`NorthStar production preview: http://localhost:${port}`),
  );
