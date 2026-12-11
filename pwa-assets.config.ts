import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Ícones provisórios: troque public/icon.svg pelo ícone definitivo e rode o build de novo.
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: '#F8F7F4' } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: '#F8F7F4' } },
  },
  images: ['public/icon.svg'],
});
