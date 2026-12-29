import { defineConfig } from 'vite'

export default defineConfig({
    publicDir: false,
    build: {
        lib: {
            entry: 'list-plugin.ts',
            formats: ['es'],
            fileName: 'list-plugin',
            cssFileName: 'list-plugin',
        },
        rollupOptions: { external: ['@editorjs/editorjs', '@codexteam/icons'] },
    },
})
