const samplePng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAKAAAABaCAMAAAAIGK1gAAAAA1BMVEVqTP+T9JyoAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAJUlEQVRo3u3BgQAAAADDoPlTX+EAVQEAAAAAAAAAAAAAAAAAvAY4mgABuJr0lwAAAABJRU5ErkJggg==',
  'base64',
);

export function fakeGamePages(slugs, imageUrls = []) {
  const gamePageSlugs = new Set(slugs);
  const brokenSlugs = new Set();
  const imagePaths = new Set(imageUrls.map((imageUrl) => new URL(imageUrl).pathname));

  function answerImage(request, pathname, response) {
    if (request.method !== 'GET' || !imagePaths.has(pathname)) {
      return false;
    }
    response.writeHead(200, { 'content-type': 'image/png', 'content-length': samplePng.length });
    response.end(samplePng);
    return true;
  }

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

  return { answer, answerImage, handleSwitch };
}
