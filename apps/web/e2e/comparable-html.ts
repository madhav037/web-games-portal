const flightChunk = /<script>self\.__next_f\.push\(\[1,"([^]*?)"\]\)<\/script>/g;
const surprisePick = /\/game\/[a-z0-9-]+(?=(?:(?!\/game\/)[^]){0,160}?icon)/g;

export const comparable = (html: string) => {
  const flight = [...html.matchAll(flightChunk)].map(([, chunk]) => chunk).join('');
  return [
    ...html.replace(flightChunk, '').split('<'),
    ...flight
      .replace(surprisePick, '/game/surprise')
      .replace(/\$L?[0-9a-f]+(?::\w+)*/g, '$')
      .split(/\\n|[0-9a-f]{1,3}:(?:T[0-9a-f]+,)?/),
  ]
    .map((part) => part.replace(/\$L?[0-9a-f]+\b/g, '$').replace(/\b([SBP]):\d+\b/g, '$1:'))
    .sort();
};
