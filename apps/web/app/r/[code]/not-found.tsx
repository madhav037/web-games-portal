import { WrongTurn } from '../../../components/errors/wrong-turn';

export default function RoomNotFound() {
  return (
    <WrongTurn
      title="No room here"
      line="Check the link with your friend, or start a new room from any game."
    />
  );
}
