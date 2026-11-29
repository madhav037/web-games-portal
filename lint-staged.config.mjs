import { relative } from 'node:path';

const vendored = /^(\.claude\/(skills|commands)|\.ocr|docs\/(?!diagrams\/assets)|handoffs)\//;
const own = (files) =>
  files.filter((f) => !vendored.test(relative(process.cwd(), f).split('\\').join('/')));
const quote = (files) => files.map((f) => `"${f}"`).join(' ');

export default {
  '*.{ts,tsx,js,jsx,mjs,cjs}': (files) =>
    own(files).length
      ? [
          `eslint --fix --no-warn-ignored ${quote(own(files))}`,
          `prettier --write ${quote(own(files))}`,
        ]
      : [],
  '*.{json,md,yml,yaml,css}': (files) =>
    own(files).length ? [`prettier --write ${quote(own(files))}`] : [],
};
