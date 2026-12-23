import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

/** Puts the built script and styles inside index.html, for publishing as one self-contained page */
const inlineAssets: Plugin = {
  name: 'inline-assets',
  apply: 'build',
  enforce: 'post',
  generateBundle(_options, bundle) {
    const html = bundle['index.html'];
    if (html?.type !== 'asset') return;
    let page = String(html.source);
    for (const [file, item] of Object.entries(bundle)) {
      const tag = new RegExp(`<(script|link)[^>]*${path.basename(file)}"[^>]*>(</script>)?`);
      if (item.type === 'chunk') {
        // With everything in one script there is nothing left to preload
        const code = item.code.replace(/__VITE_PRELOAD__\w*/g, 'void 0').replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
        page = page.replace(tag, () => '').replace('</body>', () => `<script type="module">${code}</script></body>`);
      } else if (file.endsWith('.css')) {
        page = page.replace(tag, () => `<style>${item.source}</style>`);
      } else {
        continue;
      }
      delete bundle[file];
    }
    html.source = page;
  },
};

export default defineConfig(({mode}) => {
  const singlePage = mode === 'page';
  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(singlePage ? [inlineAssets] : []),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: singlePage
      ? {outDir: 'dist-page', rolldownOptions: {output: {codeSplitting: false}}}
      : {},
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR can be turned off with the DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
