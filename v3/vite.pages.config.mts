import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
export default defineConfig({
 root:root+'pages',
 base:'./',
 publicDir:root+'public',
 resolve:{alias:{'@':root}},
 define:{__WOOD_STATIC__:'true'},
 plugins:[react()],
 build:{outDir:root+'dist-pages',emptyOutDir:true,target:'es2022'},
 server:{host:'127.0.0.1'},
});
