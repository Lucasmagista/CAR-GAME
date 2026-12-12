import { defineConfig } from 'vite';

// Duas saídas: o jogo-base (index.html, 2D, sem three.js) e o pacote 3D (3d/pack.js), carregado só se o jogador pedir.
export default defineConfig({
  build: {
    rollupOptions: {
      input: { main: 'index.html', pack3d: 'pack3d.js' },
      output: {
        entryFileNames: (chunk) => chunk.name === 'pack3d' ? '3d/pack.js' : 'assets/[name]-[hash].js',
        chunkFileNames: '3d/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
      preserveEntrySignatures: 'strict',
    },
  },
});
