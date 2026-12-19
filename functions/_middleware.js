// Cloudflare Pages Edge Middleware
// 1. Enforces single-hop 301 canonical apex domain, trailing slashes, and legacy/alias route redirects
// 2. Strips Cloudflare Pages project-level beacon (author-platform-cz9.pages.dev) so the domain's
//    Cloudflare Zone Automatic Setup beacon records all visitor activity under olayiwolakolaseriki.com

const DIRECTORY_ROUTES = new Set([
  '/about',
  '/the-borrowed-map',
  '/essays',
  '/speaking',
  '/speaking/fountain-university-2026',
  '/speaking/rotary-ikeja-golden-impact',
  '/contact',
]);

const ALIAS_REDIRECTS = new Map([
  ['/book', '/the-borrowed-map/'],
  ['/book/', '/the-borrowed-map/'],
  ['/the-book', '/the-borrowed-map/'],
  ['/the-book/', '/the-borrowed-map/'],
  ['/borrowed-map', '/the-borrowed-map/'],
  ['/borrowed-map/', '/the-borrowed-map/'],
  ['/bio', '/about/'],
  ['/bio/', '/about/'],
  ['/blog', '/essays/'],
  ['/blog/', '/essays/'],
  ['/articles', '/essays/'],
  ['/articles/', '/essays/'],
  ['/events', '/speaking/'],
  ['/events/', '/speaking/'],
  ['/keynotes', '/speaking/'],
  ['/keynotes/', '/speaking/'],
  ['/press', '/contact/'],
  ['/press/', '/contact/'],
  ['/media-kit', '/contact/'],
  ['/media-kit/', '/contact/'],
  ['/inquiries', '/contact/'],
  ['/inquiries/', '/contact/'],
]);

class StripPagesBeacon {
  element(element) {
    const beacon = element.getAttribute('data-cf-beacon') || '';
    const src = element.getAttribute('src') || '';
    if (
      beacon.includes('8ee9180368b6494e8d95f56746ff97b0') ||
      (src.includes('static.cloudflareinsights.com/beacon.min.js') && element.getAttribute('type') !== 'module')
    ) {
      element.remove();
    }
  }
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  let changed = false;

  // 1. Canonical apex hostname (strip www.)
  if (url.hostname.startsWith('www.')) {
    url.hostname = url.hostname.replace(/^www\./, '');
    changed = true;
  }

  let path = url.pathname;

  // 2. Strip explicit /index.html or .html suffixes on known pages
  if (path === '/index.html') {
    path = '/';
    changed = true;
  } else if (path.endsWith('/index.html')) {
    path = path.slice(0, -'index.html'.length);
    changed = true;
  } else if (path.endsWith('.html') && path !== '/404.html') {
    const candidate = path.slice(0, -'.html'.length);
    if (DIRECTORY_ROUTES.has(candidate)) {
      path = candidate + '/';
      changed = true;
    } else if (ALIAS_REDIRECTS.has(candidate)) {
      path = ALIAS_REDIRECTS.get(candidate);
      changed = true;
    }
  }

  // 3. Map common guessed/legacy aliases to canonical routes
  const lowerPath = path.toLowerCase();
  if (ALIAS_REDIRECTS.has(lowerPath)) {
    path = ALIAS_REDIRECTS.get(lowerPath);
    changed = true;
  } else if (DIRECTORY_ROUTES.has(lowerPath)) {
    // 4. Enforce canonical trailing slash in a single 301 hop
    path = lowerPath + '/';
    changed = true;
  }

  if (changed) {
    url.pathname = path;
    return Response.redirect(url.toString(), 301);
  }

  const response = await context.next();
  const contentType = response.headers.get('content-type') || '';

  if (contentType.includes('text/html') && url.hostname === 'olayiwolakolaseriki.com') {
    return new HTMLRewriter()
      .on('script[data-cf-beacon]', new StripPagesBeacon())
      .transform(response);
  }

  return response;
}
