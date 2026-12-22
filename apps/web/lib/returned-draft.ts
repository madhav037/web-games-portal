export function withReturned(typed: string, returned: string): string {
  if (!typed) return returned;
  return typed.startsWith(returned) ? typed : `${returned} ${typed}`;
}
