import {build} from 'esbuild';
import {copyFile} from 'node:fs/promises';
await build({entryPoints:['studio/brand-reader.js'],bundle:true,format:'iife',outfile:'studio/brand-reader.bundle.js'});
await copyFile('node_modules/pdfjs-dist/build/pdf.worker.min.mjs','studio/pdf.worker.min.mjs');
console.log('Built local file reader and matching PDF worker.');
