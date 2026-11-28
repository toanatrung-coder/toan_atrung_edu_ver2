// Hash router: #/classes, #/classes/:id ...
export function matchRoute(routes, hash) {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  for (const route of routes) {
    const pattern = route.path.split('/').filter(Boolean);
    if (pattern.length !== parts.length) continue;
    const params = {};
    const ok = pattern.every((p, i) => {
      if (p.startsWith(':')) { params[p.slice(1)] = parts[i]; return true; }
      return p === parts[i];
    });
    if (ok) return { route, params };
  }
  return null;
}
