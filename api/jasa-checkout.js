import { readFileSync } from 'node:fs';

export default function handler(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).end();
  let html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  html = html.replace('<head>', '<head><base href="/"><meta name="robots" content="noindex,nofollow,noarchive"><script>window.CHECKOUT_SERVICE_MODE=true;window.CHECKOUT_SERVICE_BRANDS=["kopi-kenangan"];document.documentElement.classList.add("checkout-service-mode");</script><link rel="stylesheet" href="assets/css/checkout-service.css?v=20261231-no-name">');
  html = html.replace(/<title>[^<]*<\/title>/, '<title>Jasa Checkout | kopi.fachrindah</title>');
  html = html.replace(/<script src="script.js[^"]*"><\/script>/, '<script src="assets/js/checkout-service.js?v=20261231-no-name"></script>$&');
  html = html.replace(/<script src="assets\/js\/(?:payment-qris|order-queue)\.js[^"]*"><\/script>/g, '');
  return res.status(200).end(req.method === 'HEAD' ? undefined : html);
}
