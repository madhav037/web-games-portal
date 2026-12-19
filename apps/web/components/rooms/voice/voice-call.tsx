'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import { LogOut, Mic, MicOff } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { suspendedAccess } from '../../../lib/chat-access';
import type { RoomLink } from '../../../lib/room-link';
import { roomVoiceApi } from '../../../lib/room-voice-api';
import { Button } from '../../ui/button';
import { TileOptions } from './tile-options';
import { useSpeaking } from './use-speaking';
import { type PeerView, VoiceMesh } from './voice-mesh';
import { voiceMarker } from './voice-marker';

const renewMs = 20_000;

export type VoiceEnd = 'left' | 'full' | 'suspended';

export function VoiceCall({
  code,
  stream,
  link,
  names,
  me,
  muted,
  micOff,
  onMicOff,
  onEnd,
  onReport,
}: {
  code: string;
  stream: MediaStream;
  link: RoomLink;
  names: ReadonlyMap<string, string>;
  me: string | undefined;
  muted: ReadonlySet<string>;
  micOff: boolean;
  onMicOff: (off: boolean) => void;
  onEnd: (how: VoiceEnd) => void;
  onReport: (memberId: string, chatName: string) => void;
}) {
  const [peers, setPeers] = useState<PeerView[]>([]);
  const [failed, setFailed] = useState(false);
  const [seated, setSeated] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const mesh = useRef<VoiceMesh>(undefined);
  const micOffNow = useRef(micOff);
  const endNow = useRef(onEnd);
  const heard = useRef(new Set<string>());

  useEffect(() => {
    endNow.current = onEnd;
  }, [onEnd]);

  useEffect(() => {
    micOffNow.current = micOff;
    mesh.current?.setMicOff(micOff);
  }, [micOff]);

  useEffect(() => {
    const api = roomVoiceApi();
    let ended = false;
    let voiceMesh: VoiceMesh | undefined;
    const takeSeat = () =>
      api.joinVoice(code).then(
        (seat) => {
          if (ended) return;
          voiceMesh?.close();
          voiceMesh ??= new VoiceMesh({
            stream,
            iceServers: seat.iceServers,
            iceTransportPolicy: seat.iceTransportPolicy,
            send: (signal) => link.sendSignal(signal),
            onChange: setPeers,
          });
          voiceMesh.setMicOff(micOffNow.current);
          mesh.current = voiceMesh;
          setSeated(true);
          setReconnecting(false);
          for (const memberId of seat.peers) voiceMesh.call(memberId);
        },
        (error: unknown) => {
          if (ended) return;
          if (error instanceof ApiError && error.code === 'VOICE_FULL') {
            return endNow.current('full');
          }
          if (suspendedAccess(error)) return endNow.current('suspended');
          setFailed(true);
        },
      );
    const stopListening = link.listen((message) => {
      if ('signal' in message) return voiceMesh?.receive(message.signal);
      if ('connection' in message) {
        setReconnecting(true);
        if (message.connection === 'back') void takeSeat();
        return;
      }
      const { event } = message;
      if (event.type === 'voice-left') voiceMesh?.drop(event.memberId);
      if (event.type === 'voice-joined' && voiceMesh?.has(event.memberId)) {
        voiceMesh.drop(event.memberId);
      }
      if (event.type === 'voice-peers-changed' && me && event.memberId === me && voiceMesh) {
        voiceMesh.keepOnly(event.peers);
        for (const memberId of event.peers) {
          if (me < memberId && !voiceMesh.has(memberId)) voiceMesh.call(memberId);
        }
      }
    });
    void takeSeat();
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
      stopListening();
      window.removeEventListener('pagehide', leave);
      voiceMesh?.close();
      mesh.current = undefined;
      leave();
    };
  }, [code, stream, link, me]);

  useEffect(() => {
    const connected = new Set(peers.filter((peer) => peer.connected).map((peer) => peer.memberId));
    const present = new Set(peers.map((peer) => peer.memberId));
    const nameOf = (memberId: string) => names.get(memberId) ?? 'A friend';
    const joined = [...connected].filter((memberId) => !heard.current.has(memberId));
    const left = [...heard.current].filter((memberId) => !present.has(memberId));
    for (const memberId of joined) heard.current.add(memberId);
    for (const memberId of left) heard.current.delete(memberId);
    const lines = [
      ...joined.map((memberId) => `${nameOf(memberId)} joined Voice.`),
      ...left.map((memberId) => `${nameOf(memberId)} left Voice.`),
    ];
    if (lines.length > 0) setAnnouncement(lines.join(' '));
  }, [peers, names]);

  const streams = useMemo(
    () =>
      new Map(peers.flatMap((peer) => (peer.audio ? [[peer.memberId, peer.audio] as const] : []))),
    [peers],
  );
  const speaking = useSpeaking(streams);

  return (
    <div data-voice={voiceMarker} className="grid gap-3 border-b-line border-skeleton pb-3.5">
      {failed ? (
        <p
          role="alert"
          className="rounded-md border-l-heavy border-tomato bg-ground px-3 py-2 text-sm font-bold"
        >
          Couldn&apos;t join Voice. Leave voice and try again.
        </p>
      ) : null}
      {reconnecting ? (
        <p role="status" className="rounded-md bg-skeleton px-4 py-2 text-sm font-bold">
          Reconnecting Voice… Your mic stays as you set it.
        </p>
      ) : null}
      <ul aria-label="In Voice" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile
          name="You"
          label={`You, mic ${micOff ? 'off' : 'on'}`}
          status={micOff ? 'Mic off' : 'Mic on'}
          me
        />
        {peers.map((peer) => {
          const name = names.get(peer.memberId) ?? 'Friend';
          const isMuted = muted.has(peer.memberId);
          const status = !peer.connected
            ? 'Connecting'
            : isMuted
              ? 'Muted'
              : peer.micOff
                ? 'Mic off'
                : speaking.has(peer.memberId)
                  ? 'Talking'
                  : '';
          return (
            <Tile
              key={peer.memberId}
              name={name}
              label={[name, status.toLowerCase()].filter(Boolean).join(', ')}
              status={status}
              state={peer.connected ? 'connected' : 'connecting'}
              audio={peer.audio}
              muted={isMuted}
              micOff={peer.micOff}
              options={<TileOptions name={name} onReport={() => onReport(peer.memberId, name)} />}
              talking={status === 'Talking'}
            />
          );
        })}
      </ul>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <span className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          aria-pressed={micOff}
          disabled={!seated}
          onClick={() => onMicOff(!micOff)}
        >
          {micOff ? (
            <MicOff size={18} strokeWidth={2.5} aria-hidden="true" />
          ) : (
            <Mic size={18} strokeWidth={2.5} aria-hidden="true" />
          )}
          Mic off
        </Button>
        <Button variant="text" onClick={() => onEnd('left')}>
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
  muted = false,
  micOff = false,
  options,
  talking = false,
}: {
  name: string;
  label: string;
  status: string;
  me?: boolean;
  state?: 'connecting' | 'connected';
  audio?: MediaStream;
  muted?: boolean;
  micOff?: boolean;
  options?: ReactNode;
  talking?: boolean;
}) {
  const player = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (player.current && audio) player.current.srcObject = audio;
  }, [audio]);

  useEffect(() => {
    if (player.current) player.current.muted = muted;
  }, [muted, audio]);

  return (
    <li
      tabIndex={0}
      aria-label={label}
      data-voice-state={state}
      className={`flex min-h-14 flex-wrap items-center gap-2 rounded-md bg-ground p-2 ${me ? 'border-line border-ink' : 'border-line border-skeleton'}`}
    >
      <span
        aria-hidden="true"
        className={`grid size-9 flex-none place-items-center rounded-full font-display font-bold ${me ? 'sun-surface' : 'bg-skeleton'} ${state === 'connecting' ? 'opacity-60' : ''} ${talking ? 'ring-3 ring-safe ring-offset-2 ring-offset-ground' : ''}`}
      >
        {name.charAt(0).toUpperCase()}
      </span>
      <span className="grid min-w-0 grow">
        <span className="truncate font-display font-bold">{name}</span>
        {status ? <span className="text-xs font-bold text-soft">{status}</span> : null}
      </span>
      {micOff ? (
        <MicOff size={16} strokeWidth={2.5} aria-hidden="true" className="ml-auto flex-none" />
      ) : null}
      {options}
      {audio ? <audio ref={player} autoPlay muted={muted} /> : null}
    </li>
  );
}
