import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const [catalogPath, port] = process.argv.slice(2);
const games = JSON.parse(readFileSync(catalogPath, 'utf8'));

createServer((request, response) => {
  let body = '';
  request.on('data', (chunk) => (body += chunk));
  request.on('end', () => {
    const { offset, limit } = JSON.parse(body).pagination;
    response.writeHead(201, { 'content-type': 'application/json' });
    response.end(
      JSON.stringify({ games: games.slice(offset, offset + limit), totalCount: games.length }),
    );
  });
}).listen(Number(port), '127.0.0.1');
