export function colourToken(stylesheet: string, name: string): string {
  const hex = new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6});`, 'i').exec(stylesheet)?.[1];
  if (!hex) throw new Error(`The stylesheet defines no --color-${name} colour`);
  return hex;
}
