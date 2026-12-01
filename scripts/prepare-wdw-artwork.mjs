import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import sharp from "sharp";

const manifestPath = process.argv[2];
if (!manifestPath) throw new Error("Usage: node scripts/prepare-wdw-artwork.mjs <approved-artwork-manifest.json>");
const supplied = JSON.parse(await readFile(manifestPath, "utf8"));
const formats = { square: [1080, 1080], portrait: [1080, 1350], story: [1080, 1920], card: [720, 900], calendar: [480, 600], ticket: [600, 750], thumbnail: [320, 400], host: [800, 800], hero: [1920, 1080], banner: [1200, 600] };
const output = [];
for (const week of ["W02", "W03", "W04", "W05", "W06", "W07", "W08"]) {
  for (const locale of ["en", "es", "pt"]) {
    for (const [placement, [width, height]] of Object.entries(formats)) {
      const matches = supplied.filter(asset => asset.week === week && asset.locale === locale && asset.width === width && asset.height === height);
      if (matches.length !== 1) throw new Error(`Expected exactly one approved ${week}/${locale}/${placement}`);
      const original = await readFile(matches[0].file);
      const meta = await sharp(original).metadata();
      if (meta.width !== width || meta.height !== height) throw new Error(`Incorrect dimensions for ${matches[0].file}`);
      const relative = `campaigns/wdw-2027/${week}/${locale}/${placement}.webp`;
      const destination = path.join("public", relative);
      await mkdir(path.dirname(destination), { recursive: true });
      const bytes = await sharp(original).webp({ quality: 88, effort: 5 }).toBuffer();
      await writeFile(destination, bytes);
      output.push({ week, locale, placement, width, height, url: `/${relative}`, bytes: bytes.length, sourceFile: path.basename(matches[0].file), sourceSha256: createHash("sha256").update(original).digest("hex"), sha256: createHash("sha256").update(bytes).digest("hex"), permission: "User-supplied approved dated event artwork" });
    }
  }
}
await writeFile("public/campaigns/wdw-2027/manifest.json", JSON.stringify(output, null, 2) + "\n");
console.log(`Prepared ${output.length} dimension-preserving, localized artwork derivatives.`);
