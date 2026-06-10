import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import dts from 'vite-plugin-dts'
import { resolve } from 'node:path'
import { builtinModules } from 'node:module'

export default defineConfig({
  plugins: [
    vue(),
    dts({
      insertTypesEntry: true,
      cleanVueFileName: true,
      include: ['src/**/*'],
      exclude: ['src/**/*.test.ts', 'src/**/*.spec.ts'],
      tsconfigPath: './tsconfig.json',
      compilerOptions: {
        rootDir: './src',
      },
    }),
  ],
  resolve: {
    alias: {
      '~': resolve(import.meta.dirname, 'src'),
      '@': resolve(import.meta.dirname, 'src'),
    },
  },
  build: {
    outDir: 'lib',
    lib: {
      entry: {
        index: resolve(import.meta.dirname, 'src/index.ts'),
        'vite-plugin/index': resolve(import.meta.dirname, 'src/vite-plugin/index.ts'),
      },
    },
    rollupOptions: {
      external: (id: string) =>
        id === 'vue' || id === 'vite' || id.startsWith('node:') || builtinModules.includes(id),
      output: [
        {
          format: 'es',
          entryFileNames: '[name].js',
          chunkFileNames: '[name].js',
        },
        {
          format: 'cjs',
          entryFileNames: '[name].cjs',
          chunkFileNames: '[name].cjs',
          exports: 'named',
        },
      ],
    },
    sourcemap: true,
    minify: false,
    target: 'esnext',
  },
})
