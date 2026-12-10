export function fakeGamePages(slugs) {
  const gamePageSlugs = new Set(slugs);
  const brokenSlugs = new Set();

  function answer(slug, response) {
    if (!gamePageSlugs.has(slug) || brokenSlugs.has(slug)) {
      response.writeHead(404, { 'content-type': 'text/html' });
      response.end('<!doctype html><title>Not found</title>');
      return;
    }
    response.writeHead(200, { 'content-type': 'text/html' });
    response.end(`<!doctype html><title>${slug}</title><canvas></canvas>`);
  }

  function handleSwitch(request, pathname, response) {
    if (request.method !== 'POST' || !pathname.startsWith('/__fake/games/')) {
      return false;
    }
    const [, slug, state] = /^\/__fake\/games\/([^/]+)\/(broken|fixed)$/.exec(pathname) ?? [];
    const switched = slug === 'all' ? [...gamePageSlugs] : [slug];
    if (!switched.every((each) => gamePageSlugs.has(each))) {
      response.writeHead(404);
      response.end();
      return true;
    }
    for (const each of switched) {
      if (state === 'broken') {
        brokenSlugs.add(each);
      } else {
        brokenSlugs.delete(each);
      }
    }
    response.writeHead(204);
    response.end();
    return true;
  }

  return { answer, handleSwitch };
}
