import {defineConfig} from 'vite'
export default defineConfig({base:'./',build:{target:'es2020',rolldownOptions:{output:{entryFileNames:'cashier-[hash].js',assetFileNames:'cashier-[hash][extname]'}}}})
