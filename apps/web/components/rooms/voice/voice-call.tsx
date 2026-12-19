'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import { LogOut, Mic, MicOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { RoomLink } from '../../../lib/room-link';
import { roomVoiceApi } from '../../../lib/room-voice-api';
import { Button } from '../../ui/button';
import { type PeerView, VoiceMesh } from './voice-mesh';
import { voiceMarker } from './voice-marker';

const renewMs = 20_000;

export function VoiceCall({
  code,
  stream,
  link,
  names,
  onLeave,
}: {
  code: string;
  stream: MediaStream;
  link: RoomLink;
  names: ReadonlyMap<string, string>;
  onLeave: () => void;
}) {
  const [peers, setPeers] = useState<PeerView[]>([]);
  const [micOff, setMicOff] = useState(false);
  const [failed, setFailed] = useState(false);
  const [seated, setSeated] = useState(false);
  const mesh = useRef<VoiceMesh>(undefined);

  useEffect(() => {
    const api = roomVoiceApi();
    let ended = false;
    let stopListening: (() => void) | undefined;
    const callNew = (peers: string[]) => {
      for (const memberId of peers) if (!mesh.current?.has(memberId)) mesh.current?.call(memberId);
    };
    const takeSeat = () =>
      api.joinVoice(code).then((seat) => {
        if (ended) return;
        if (!mesh.current) {
          mesh.current = new VoiceMesh({
            stream,
            iceServers: seat.iceServers,
            iceTransportPolicy: seat.iceTransportPolicy,
            send: (signal) => link.sendSignal(signal),
            onChange: setPeers,
          });
          stopListening = link.listen((message) => {
            if ('signal' in message) return mesh.current?.receive(message.signal);
            if (message.event.type === 'voice-left') mesh.current?.drop(message.event.memberId);
          });
        }
        setSeated(true);
        callNew(seat.peers);
      });
    takeSeat().catch(() => setFailed(true));
    const renew = setInterval(() => {
      api.renewVoice(code).catch((error: unknown) => {
        if (error instanceof ApiError && error.code === 'VOICE_SEAT_GONE') void takeSeat();
      });
    }, renewMs);
    const leave = () =>
      void roomVoiceApi({ keepalive: true })
        .leaveVoice(code)
        .catch(() => undefined);
    window.addEventListener('pagehide', leave);
    return () => {
      ended = true;
      clearInterval(renew);
      stopListening?.();
      window.removeEventListener('pagehide', leave);
      mesh.current?.close();
      mesh.current = undefined;
      leave();
    };
  }, [code, stream, link]);

  const toggleMic = () => {
    mesh.current?.setMicOff(!micOff);
    setMicOff(!micOff);
  };

  return (
    <div data-voice={voiceMarker} className="grid gap-3">
      {failed ? (
        <p
          role="alert"
          className="rounded-md border-l-heavy border-tomato bg-ground px-3 py-2 text-sm font-bold"
        >
          Couldn&apos;t join Voice. Leave voice and try again.
        </p>
      ) : null}
      <ul
        aria-label="In Voice"
        aria-live="polite"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        <Tile
          name="You"
          label={`You, mic ${micOff ? 'off' : 'on'}`}
          status={micOff ? 'Mic off' : 'Mic on'}
          me
        />
        {peers.map((peer) => {
          const name = names.get(peer.memberId) ?? 'Friend';
          const status = peer.connected ? (peer.micOff ? 'Mic off' : '') : 'Connecting';
          return (
            <Tile
              key={peer.memberId}
              name={name}
              label={[name, status.toLowerCase()].filter(Boolean).join(', ')}
              status={status}
              state={peer.connected ? 'connected' : 'connecting'}
              audio={peer.audio}
              micOff={peer.micOff}
            />
          );
        })}
      </ul>
      <span className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          aria-pressed={micOff}
          disabled={!seated}
          onClick={toggleMic}
        >
          {micOff ? (
            <MicOff size={18} strokeWidth={2.5} aria-hidden="true" />
          ) : (
            <Mic size={18} strokeWidth={2.5} aria-hidden="true" />
          )}
          Mic off
        </Button>
        <Button variant="text" onClick={onLeave}>
          <LogOut size={18} strokeWidth={2.5} aria-hidden="true" />
          Leave voice
        </Button>
      </span>
    </div>
  );
}

function Tile({
  name,
  label,
  status,
  me = false,
  state,
  audio,
  micOff = false,
}: {
  name: string;
  label: string;
  status: string;
  me?: boolean;
  state?: 'connecting' | 'connected';
  audio?: MediaStream;
  micOff?: boolean;
}) {
  const player = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (player.current && audio) player.current.srcObject = audio;
  }, [audio]);

  return (
    <li
      aria-label={label}
      data-voice-state={state}
      className={`flex min-h-14 items-center gap-2 rounded-md bg-ground p-2 ${me ? 'border-line border-ink' : 'border-line border-skeleton'}`}
    >
      <span
        aria-hidden="true"
        className={`grid size-9 flex-none place-items-center rounded-full font-display font-bold ${me ? 'sun-surface' : 'bg-skeleton'} ${state === 'connecting' ? 'opacity-60' : ''}`}
      >
        {name.charAt(0).toUpperCase()}
      </span>
      <span className="grid min-w-0">
        <span className="truncate font-display font-bold">{name}</span>
        {status ? <span className="text-xs font-bold text-soft">{status}</span> : null}
      </span>
      {micOff ? (
        <MicOff size={16} strokeWidth={2.5} aria-hidden="true" className="ml-auto flex-none" />
      ) : null}
      {audio ? <audio ref={player} autoPlay /> : null}
    </li>
  );
}
