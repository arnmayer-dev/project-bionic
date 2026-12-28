import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

export default defineConfig(({ mode }) => {
  // ONLY include real private Withings data when explicitly running local private mode
  const isPrivateMode = process.env.VITE_PRIVATE_MODE === 'true';

  return {
    base: './',
    plugins: [react(), tailwindcss()],
    define: {
      __BIONIC_PRIVATE_MODE__: JSON.stringify(isPrivateMode),
    },
    resolve: {
      alias: {
        // In public/web builds, map private data import to an empty stub so zero real data can ever enter the bundle!
        '@private-client': isPrivateMode
          ? path.resolve(__dirname, 'src/data/privateClientLoader.ts')
          : path.resolve(__dirname, 'src/data/privateClientStub.ts'),
      },
    },
    server: {
      host: '127.0.0.1',
      port: 5173,
    },
  };
});
