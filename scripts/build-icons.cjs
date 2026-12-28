const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
// Browser tab, home screen and link preview pictures, all cut from the company logo on a plain background.
// Phones round the corners of the square icons themselves; the others are rounded here.
(async () => {
  const pub = path.resolve('migration-runtime/has/public');
  const logo = path.join(pub, 'assets/home-hallmark-transparent-v1.png');
  const dir = path.join(pub, 'assets/station-icons');
  fs.mkdirSync(dir, { recursive: true });
  const box = (width, height, radius, fill) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="${radius}" fill="${fill}"/></svg>`);
  // The runway and airplane alone: the lettering under them is unreadable at icon size.
  const { width } = await sharp(logo).metadata();
  const mark = await sharp(await sharp(logo).extract({ left: 0, top: 0, width, height: 312 }).png().toBuffer()).trim().png().toBuffer();
  const icon = async (size, share, radius) => sharp(box(size, size, radius, '#fff')).composite([{ input: await sharp(mark).resize({ width: Math.round(size * share) }).png().toBuffer(), gravity: 'center' }]).png().toBuffer();
  for (const size of [180, 192, 512]) fs.writeFileSync(path.join(dir, `has-station-square-v5-${size}.png`), await sharp(await icon(size, 0.74, 0)).removeAlpha().png().toBuffer());
  for (const size of [32, 192, 512]) fs.writeFileSync(path.join(dir, `has-station-rounded-v5-${size}.png`), await icon(size, size === 32 ? 0.94 : 0.8, Math.round(size * 0.225)));
  const card = await sharp(box(620, 470, 56, '#fff')).composite([{ input: await sharp(logo).resize({ width: 480 }).png().toBuffer(), gravity: 'center' }]).png().toBuffer();
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#021b41' } }).composite([{ input: card, gravity: 'center' }]).png().toFile(path.join(dir, 'has-station-preview-v5.png'));
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
  for (const file of walk(pub).filter(file => file.endsWith('.html'))) {
    let html = fs.readFileSync(file, 'utf8');
    html = html.replace(/<link\b[^>]*\brel="(?:icon|apple-touch-icon)"[^>]*>/g, '');
    html = html.replace(/<meta\b[^>]*\bname="apple-mobile-web-app-title"[^>]*>/g, '');
    html = html.replace('</head>', '<meta name="apple-mobile-web-app-title" content="HAS-Station"><link rel="icon" type="image/png" sizes="32x32" href="/assets/station-icons/has-station-rounded-v5-32.png"><link rel="apple-touch-icon" sizes="180x180" href="/assets/station-icons/has-station-square-v5-180.png"></head>');
    fs.writeFileSync(file, html);
  }
  const file = path.join(pub, 'push-manifest.webmanifest');
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  manifest.name = manifest.short_name = 'HAS-Station';
  manifest.icons = [['rounded-v5', 'any'], ['square-v5', 'maskable']].flatMap(([art, purpose]) => [192, 512].map(size => ({ src: `/assets/station-icons/has-station-${art}-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose })));
  fs.writeFileSync(file, JSON.stringify(manifest));
  console.log('Company logo packaged as browser and application icons');
})().catch(error => { console.error(error.message); process.exitCode = 1; });
