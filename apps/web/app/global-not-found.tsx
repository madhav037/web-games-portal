import { WrongTurn } from '../components/errors/wrong-turn';
import RootLayout from './layout';

export { metadata } from './layout';

export default function GlobalNotFound() {
  return (
    <RootLayout>
      <WrongTurn />
    </RootLayout>
  );
}
