import { lobbyLooks } from './tools/cast/lobby-plugin.mjs';
import { threeObjectIds } from './tools/three_object_ids.mjs';
import { releaseCharacters } from './tools/publish_cast.mjs';
import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
    base: './',
    plugins: [
        releaseCharacters(),
        lobbyLooks(),
        threeObjectIds(),
        laravel({ input: ['resources/js/app.js'], refresh: true }),
        tailwindcss(),
    ],
    build: {
        emptyOutDir: true,
        modulePreload: { polyfill: true },
        rolldownOptions: {
            output: {
                codeSplitting: true,
                strictExecutionOrder: true,
            },
        },
    },
    server: { hmr: { overlay: true } },
});
