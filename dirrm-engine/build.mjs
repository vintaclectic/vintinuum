#!/usr/bin/env node
/* Builds DirHaven's own DirRM player into dirrm-engine/dist for vintinuum.com and everything that
   opens it (the extension, brain, jarvis, world…). There is one player: DirHaven's.
     node dirrm-engine/build.mjs           build from DirHaven's origin/main
     node dirrm-engine/build.mjs --check   exit 1 when DirHaven's player has moved on since the build
   DIRHAVEN_REPO (default ~/dirhaven) needs client/node_modules installed. */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = process.env.DIRHAVEN_REPO || join(homedir(), 'dirhaven');
const REF = process.env.DIRHAVEN_REF || 'origin/main';
const STAMP = join(HERE, 'dist', 'build.json');
const git = (...a) => execFileSync('git', ['-C', REPO, ...a], { maxBuffer: 1 << 30 });
const sha = String(git('rev-parse', REF)).trim();
// This checkout can be behind GitHub: ask GitHub, and never call an old player the latest.
const branch = /^origin\/(.+)$/.exec(REF)?.[1];
const newest = branch ? String(git('ls-remote', 'origin', `refs/heads/${branch}`)).split(/\s/)[0] : sha;
if (newest !== sha) {
  console.error(`${REPO} has ${REF} at ${sha.slice(0, 8)}, GitHub has ${newest.slice(0, 8) || 'no such branch'}. Run: git -C ${REPO} fetch origin`);
  process.exit(2);
}
const tree = String(git('rev-parse', `${REF}:client/src/player`)).trim();

if (process.argv.includes('--check')) {
  const have = existsSync(STAMP) ? JSON.parse(readFileSync(STAMP, 'utf8')) : {};
  const same = have.playerTree === tree;
  if (same && contentOf() !== have.v) { console.log('BROKEN: dist is missing files or was edited by hand. Run: node dirrm-engine/build.mjs'); process.exit(1); }
  console.log(same ? `current: DirHaven's player is unchanged since ${have.dirhaven.slice(0, 8)}`
    : `STALE: built from ${String(have.dirhaven).slice(0, 8)}, DirHaven ${REF} is ${sha.slice(0, 8)} with a newer player. Run: node dirrm-engine/build.mjs`);
  process.exit(same ? 0 : 1);
}

/** One fingerprint for everything the page downloads, the lazy chunks included. */
function contentOf() {
  const h = createHash('sha256');
  for (const f of ['dirrm-engine.js', 'dirrm-engine.css']) if (!existsSync(join(HERE, 'dist', f))) return null;
  for (const f of readdirSync(join(HERE, 'dist')).filter((n) => n !== 'build.json').sort()) h.update(f).update(readFileSync(join(HERE, 'dist', f)));
  return h.digest('hex').slice(0, 10);
}

const work = mkdtempSync(join(tmpdir(), 'dirrm-engine-'));
try {
  execFileSync('tar', ['-x', '-C', work], { input: git('archive', REF, 'client/src', 'client/package.json'), maxBuffer: 1 << 30 });
  const src = join(work, 'client/src');
  const modules = join(REPO, 'client/node_modules');
  symlinkSync(modules, join(work, 'client/node_modules'));
  const mine = join(work, 'client/standalone');
  mkdirSync(mine);
  execFileSync('cp', ['-r', join(HERE, 'src') + '/.', mine]);

  const require = createRequire(join(modules, 'x.js'));
  const load = async (n) => import(pathToFileURL(join(modules, n)).href);
  const { build } = await load('vite/dist/node/index.js');
  const react = (await load('@vitejs/plugin-react-swc/index.js')).default;
  const stub = join(mine, 'stubs.js');
  const STUBBED = [/components\/ReportButton$/, /analytics\/siteBeacon\.js$/];
  let swapped = 0;
  await build({
    root: join(work, 'client'), configFile: false, base: './', logLevel: 'warn', publicDir: false,
    css: { postcss: { plugins: [] } },
    resolve: { alias: { '@dh': src } },
    define: { __DIRRM_BUILD__: JSON.stringify(sha.slice(0, 8)), 'process.env.NODE_ENV': '"production"' },
    plugins: [{
      name: 'outside-dirhaven', enforce: 'pre',
      resolveId(id) { return STUBBED.some((r) => r.test(id)) ? stub : null; },
      transform(code, id) {
        if (!id.startsWith(src) || !code.includes('window.location.origin')) return null;
        swapped++;
        return { code: code.replaceAll('window.location.origin', 'window.__DIRRM_API_ORIGIN'), map: null };
      },
    }, react()],
    build: {
      outDir: join(HERE, 'dist'), emptyOutDir: true, target: 'es2020', cssCodeSplit: false, chunkSizeWarningLimit: 4000, modulePreload: false,
      rollupOptions: { input: join(mine, 'entry.jsx'), output: {
        entryFileNames: 'dirrm-engine.js', chunkFileNames: 'c-[hash].js',
        assetFileNames: (a) => (/\.css$/.test(a.names?.[0] || a.name || '') ? 'dirrm-engine.css' : 'a-[hash][extname]'),
      } },
    },
  });
  if (!swapped) throw new Error("DirHaven's player no longer uses window.location.origin: check src/net.js before shipping this build");
  const js = readFileSync(join(HERE, 'dist/dirrm-engine.js'));
  const v = contentOf();
  writeFileSync(STAMP, JSON.stringify({ dirhaven: sha, playerTree: tree, v }, null, 2) + '\n');
  // The page asks for the engine by its content, so a new build is never hidden by a cached one.
  const page = join(HERE, '..', 'dirrm-player.html');
  const html = readFileSync(page, 'utf8');
  const next = html.replace(/(dirrm-engine\/dist\/dirrm-engine\.(?:js|css)\?v=)[\w-]*/g, '$1' + v);
  if (next !== html) writeFileSync(page, next);
  console.log(`built DirHaven ${sha.slice(0, 8)} player → dirrm-engine/dist (v=${v}, ${(js.length / 1024).toFixed(0)} KB)`);
} finally { rmSync(work, { recursive: true, force: true }); }
