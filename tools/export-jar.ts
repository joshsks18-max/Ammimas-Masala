import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildJar } from './jar-model';

/**
 * Exports the jar as a binary glTF (GLB).
 * Run `npm run dev`, open /tools/export-jar.html, and click the button; or call
 * window.exportJar() from automation, which resolves to the GLB bytes.
 * Then run `npm run model:optimize` to compress it into public/models/jar.glb.
 */

const exportJar = async (): Promise<ArrayBuffer> => {
  await document.fonts.ready;
  const jar = buildJar();
  const result = await new GLTFExporter().parseAsync(jar, { binary: true, maxTextureSize: 1024 });
  if (!(result instanceof ArrayBuffer)) throw new Error('Expected binary glTF output');
  return result;
};

declare global {
  interface Window {
    exportJar: () => Promise<number[]>;
  }
}

// Plain number array so automation tools can pass the bytes out of the page.
window.exportJar = async () => Array.from(new Uint8Array(await exportJar()));

const button = document.querySelector<HTMLButtonElement>('#export');
const status = document.querySelector<HTMLParagraphElement>('#status');
button?.addEventListener('click', async () => {
  if (status) status.textContent = 'Exporting…';
  const bytes = await exportJar();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([bytes], { type: 'model/gltf-binary' }));
  link.download = 'jar.raw.glb';
  link.click();
  if (status) status.textContent = `Saved jar.raw.glb (${(bytes.byteLength / 1024).toFixed(0)} KB). Move it to tools/out/, then run npm run model:optimize.`;
});
