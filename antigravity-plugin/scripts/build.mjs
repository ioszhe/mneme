import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

const result = await build({
  entryPoints: [resolve(root, 'src/app.ts')],
  bundle: true,
  minify: true,
  format: 'iife',
  write: false,
  platform: 'browser',
  target: ['es2022'],
});

const js = result.outputFiles[0].text;

const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Memory Viewer</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      background: var(--color-background-primary, #ffffff);
      color: var(--color-text-primary, #1f2328);
      font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif);
      font-size: 13px;
      line-height: 1.45;
    }
    .boot-empty {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100vh;
      color: var(--color-text-secondary, #6b7280);
      font-size: 13px;
    }
  </style>
</head>
<body>
  <div id="root"><div class="boot-empty">正在连接记忆服务...</div></div>
  <script>${js}</script>
</body>
</html>`;

mkdirSync(resolve(root, 'dist'), { recursive: true });
writeFileSync(resolve(root, 'dist/app.html'), html, 'utf8');
console.log(`Built dist/app.html (${Buffer.byteLength(html, 'utf8')} bytes)`);
