import { isSafeChatName } from '../../apps/api/dist/modules/rooms/message-safety.js';

const [prefix = '', from = String(Date.now())] = process.argv.slice(2);
for (let stamp = Number(from); ; stamp += 1) {
  const name = `${prefix}${stamp.toString(36).slice(-6)}`;
  if (isSafeChatName(name)) {
    process.stdout.write(name);
    break;
  }
}
