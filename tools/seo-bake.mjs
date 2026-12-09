// FinanceOS website: copies the SEO settings you save in the command center
// (Marketing › SEO & sharing) into index.html, so Google, WhatsApp, Instagram,
// LinkedIn and X see them without running any code. Also writes sitemap.xml.
// Runs on GitHub (Actions › "Publish SEO") every 30 minutes and on demand.
// Usage: node tools/seo-bake.mjs [path/to/index.html] [--offline settings.json]
import fs from 'node:fs';
import path from 'node:path';

const file = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'index.html';
const dir = path.dirname(path.resolve(file));
const offIx = process.argv.indexOf('--offline');
let html = fs.readFileSync(file, 'utf8');
const CRLF = html.includes('\r\n');
html = html.replace(/\r\n/g, '\n');

const URL_ = (html.match(/SUPABASE_URL\s*=\s*'([^']+)'/) || [])[1];
const KEY = (html.match(/SUPABASE_ANON_KEY\s*=\s*'([^']+)'/) || [])[1];

async function load() {
  if (offIx > 0) return JSON.parse(fs.readFileSync(process.argv[offIx + 1], 'utf8'));
  if (!URL_ || !KEY) throw new Error('Supabase URL or public key not found in index.html');
  const h = { apikey: KEY, Authorization: 'Bearer ' + KEY };
  const [s, p] = await Promise.all([
    fetch(`${URL_}/rest/v1/billing_settings?select=value&key=eq.site_seo`, { headers: h }),
    fetch(`${URL_}/rest/v1/billing_plans?select=id,name,monthly_inr,yearly_inr,active,rank&order=rank`, { headers: h })]);
  if (!s.ok) throw new Error('settings ' + s.status);
  const sj = await s.json();
  return { seo: (sj[0] && sj[0].value) || null, plans: p.ok ? await p.json() : [] };
}

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const safeUrl = (u) => /^https:\/\/[^\s"'<>]+$/i.test(String(u || '').trim()) ? String(u).trim() : '';
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

export function headBlock(seo, plans) {
  const S = seo || {};
  const brand = clean(S.brand, 60) || 'FinanceOS';
  const title = clean(S.title, 90) || brand;
  const desc = clean(S.description, 300);
  const kw = (Array.isArray(S.keywords) ? S.keywords : []).map((k) => clean(k, 60)).filter(Boolean).slice(0, 30);
  const site = safeUrl(S.site_url);
  const img = safeUrl(S.og_image);
  const ogt = clean(S.og_title, 90) || title;
  const ogd = clean(S.og_description, 300) || desc;
  const tw = clean(S.twitter, 30).replace(/[^A-Za-z0-9_]/g, '');
  const socials = Object.values(S.socials || {}).map(safeUrl).filter(Boolean).slice(0, 10);
  const gsc = clean(S.gsc, 100).replace(/[^A-Za-z0-9_-]/g, '');
  const bing = clean(S.bing, 100).replace(/[^A-Za-z0-9_-]/g, '');
  const L = [];
  L.push(`<title>${esc(title)}</title>`);
  if (desc) L.push(`<meta name="description" content="${esc(desc)}">`);
  if (kw.length) L.push(`<meta name="keywords" content="${esc(kw.join(', '))}">`);
  L.push(`<meta name="robots" content="${S.index === false ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1'}">`);
  L.push(`<meta name="application-name" content="${esc(brand)}">`, `<meta name="author" content="${esc(brand)}">`);
  if (site) L.push(`<link rel="canonical" href="${esc(site)}">`, `<link rel="alternate" hreflang="en-IN" href="${esc(site)}">`, `<link rel="alternate" hreflang="x-default" href="${esc(site)}">`);
  L.push('<link rel="icon" href="favicon.svg" type="image/svg+xml">', '<link rel="icon" href="favicon-32.png" sizes="32x32" type="image/png">', '<link rel="apple-touch-icon" href="apple-touch-icon.png">');
  L.push('<meta property="og:type" content="website">', `<meta property="og:site_name" content="${esc(brand)}">`, '<meta property="og:locale" content="en_IN">',
    `<meta property="og:title" content="${esc(ogt)}">`);
  if (ogd) L.push(`<meta property="og:description" content="${esc(ogd)}">`);
  if (site) L.push(`<meta property="og:url" content="${esc(site)}">`);
  if (img) L.push(`<meta property="og:image" content="${esc(img)}">`, '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">', `<meta property="og:image:alt" content="${esc(ogt)}">`);
  L.push(`<meta name="twitter:card" content="${img ? 'summary_large_image' : 'summary'}">`, `<meta name="twitter:title" content="${esc(ogt)}">`);
  if (ogd) L.push(`<meta name="twitter:description" content="${esc(ogd)}">`);
  if (img) L.push(`<meta name="twitter:image" content="${esc(img)}">`);
  if (tw) L.push(`<meta name="twitter:site" content="@${esc(tw)}">`);
  if (gsc) L.push(`<meta name="google-site-verification" content="${esc(gsc)}">`);
  if (bing) L.push(`<meta name="msvalidate.01" content="${esc(bing)}">`);
  const org = { '@type': 'Organization', '@id': (site || '') + '#org', name: brand, ...(site ? { url: site, logo: new URL('favicon-512.png', site).href } : {}), ...(socials.length ? { sameAs: socials } : {}) };
  const live = (plans || []).filter((p) => p.active !== false && +p.monthly_inr > 0);
  const app = { '@type': 'SoftwareApplication', name: brand, applicationCategory: 'FinanceApplication', operatingSystem: 'Web, Android, iOS, Windows, macOS',
    ...(desc ? { description: desc } : {}), ...(site ? { url: site } : {}), ...(img ? { image: img } : {}), publisher: { '@id': org['@id'] },
    ...(live.length ? { offers: live.map((p) => ({ '@type': 'Offer', name: clean(p.name, 40) + ' (monthly)', price: String(+p.monthly_inr), priceCurrency: 'INR', category: 'subscription' })) } : {}) };
  const web = { '@type': 'WebSite', name: brand, ...(site ? { url: site } : {}), inLanguage: 'en-IN', publisher: { '@id': org['@id'] } };
  L.push(`<script type="application/ld+json">${json({ '@context': 'https://schema.org', '@graph': [org, web, app] })}</script>`);
  return '<!--fos-seo-->\n' + L.join('\n') + '\n<!--/fos-seo-->';
}

export function bake(src, seo, plans) {
  const block = headBlock(seo, plans);
  if (src.includes('<!--fos-seo-->')) return src.replace(/<!--fos-seo-->[\s\S]*?<!--\/fos-seo-->/, () => block);
  return src.replace(/<title>[\s\S]*?<\/title>/, () => block);
}

async function main() {
  let data;
  try { data = await load(); } catch (e) { console.log('Skipped: could not read settings (' + e.message + '). Nothing changed.'); return; }
  if (!data.seo) { console.log('No site_seo setting yet (run SQL file 18). Nothing changed.'); return; }
  const out = bake(html, data.seo, data.plans);
  const changed = out !== html;
  if (changed) fs.writeFileSync(file, CRLF ? out.replace(/\n/g, '\r\n') : out);
  const site = safeUrl(data.seo.site_url);
  if (site) {
    const sm = path.join(dir, 'sitemap.xml');
    const old = fs.existsSync(sm) ? fs.readFileSync(sm, 'utf8') : '';
    const day = changed || !old ? new Date().toISOString().slice(0, 10) : ((old.match(/<lastmod>([^<]+)<\/lastmod>/) || [])[1] || new Date().toISOString().slice(0, 10));
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${esc(site)}</loc><lastmod>${day}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>\n</urlset>\n`;
    if (xml !== old) fs.writeFileSync(sm, xml);
  }
  console.log(changed ? 'index.html updated with the latest SEO settings.' : 'index.html already up to date.');
}
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('seo-bake.mjs')) main();
