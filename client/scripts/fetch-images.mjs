// Downloads the editorial photos generated in Figma into public/images at build time.
// If a photo can't be fetched, the UI falls back to a tinted gradient — the build never fails.
import { mkdir, writeFile, access } from 'node:fs/promises';

const images = {
  'hero-dinner.png': 'https://www.figma.com/api/mcp/asset/36d9865b-49f8-4c63-b8a5-5485610b77ef.png',
  'roommates.png': 'https://www.figma.com/api/mcp/asset/c8e52584-4308-4006-9193-d17fff9a21ae.png',
  'trip.png': 'https://www.figma.com/api/mcp/asset/11f62a77-b973-4d70-bf7e-15a65e330a4c.png',
};
const base = process.env.IMAGE_BASE_URL; // optional permanent host (e.g. a Blob store)

await mkdir('public/images', { recursive: true });
for (const [name, figmaUrl] of Object.entries(images)) {
  const dest = `public/images/${name}`;
  try { await access(dest); console.log(`✓ ${name} (already present)`); continue; } catch {}
  for (const url of [base && `${base.replace(/\/$/, '')}/${name}`, figmaUrl].filter(Boolean)) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await writeFile(dest, Buffer.from(await res.arrayBuffer()));
      console.log(`✓ ${name} downloaded`);
      break;
    } catch (e) {
      console.warn(`… ${name} from ${new URL(url).host} failed: ${e.message}`);
    }
  }
}
