import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => {
  const platform = process.env.PLATFORM || 'web';
  
  return {
    root: 'src',
    // Relative URLs: itch.io serves the game from a subfolder, not the site root
    base: './',
    publicDir: '../public',
    build: {
      outDir: '../dist',
      emptyOutDir: true,
    },
    server: {
      open: true,
    },
    esbuild: {
      target: 'esnext',
    },
    define: {
      __PLATFORM__: JSON.stringify(platform),
    },
    resolve: {
      alias: {
        '@platform': platform === 'web' 
          ? './platforms/web' 
          : './platforms/stub',
      },
    },
  };
});