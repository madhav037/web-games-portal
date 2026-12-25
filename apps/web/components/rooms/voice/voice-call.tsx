'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import { Ellipsis, LogOut, Mic, MicOff } from 'lucide-react';
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react';
import { suspendedAccess } from '../../../lib/chat-access';
import type { RoomLink } from '../../../lib/room-link';
import { roomVoiceApi } from '../../../lib/room-voice-api';
import { barIconClassName, barTextClassName, barToggleClassName, Face } from '../voice-parts';
import { TileMenu } from './tile-menu';
import { useSpeaking } from './use-speaking';
import { type PeerView, VoiceMesh } from './voice-mesh';
import { voiceMarker } from './voice-marker';

const renewMs = 20_000;

export type VoiceEnd = 'left' | 'full' | 'suspended' | 'moved';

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
  const [options, setOptions] = useState<string>();
  const menuId = useId();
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
    const callId = crypto.randomUUID();
    let ended = false;
    let voiceMesh: VoiceMesh | undefined;
    const takeSeat = () =>
      api.joinVoice(code, callId).then(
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
    const renewSeat = async () => {
      try {
        await api.renewVoice(code, callId);
      } catch (error) {
        const refusal = error instanceof ApiError ? error.code : undefined;
        if (refusal === 'VOICE_MOVED' && !ended) endNow.current('moved');
        return refusal;
      }
    };
    const stopListening = link.listen((message) => {
      if ('signal' in message) return voiceMesh?.receive(message.signal);
      if ('connection' in message) {
        setReconnecting(true);
        if (message.connection === 'back') {
          void renewSeat().then((refusal) => {
            if (!ended && refusal !== 'VOICE_MOVED') void takeSeat();
          });
        }
        return;
      }
      const { event } = message;
      if (event.type === 'voice-moved' && event.callId === callId) return endNow.current('moved');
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
      void renewSeat().then((refusal) => {
        if (!ended && refusal === 'VOICE_SEAT_GONE') void takeSeat();
      });
    }, renewMs);
    const leave = () =>
      void roomVoiceApi({ keepalive: true })
        .leaveVoice(code, callId)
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

  const optionsFor = peers.find((peer) => peer.memberId === options);
  const optionsName = optionsFor ? (names.get(optionsFor.memberId) ?? 'Friend') : '';

  return (
    <div data-voice={voiceMarker} className="grid gap-2.5">
      {failed ? (
        <p
          role="alert"
          className="rounded-md border-l-heavy border-tomato bg-panel px-3 py-2 text-sm font-bold text-ink"
        >
          Couldn&apos;t join Voice. Leave voice and try again.
        </p>
      ) : null}
      {reconnecting ? (
        <p role="status" className="text-sm font-bold opacity-85">
          Reconnecting Voice… Your mic stays as you set it.
        </p>
      ) : null}
      <ul aria-label="In Voice" className="-mx-1.5 flex gap-2 overflow-x-auto p-1.5">
        <Tile
          name="You"
          label={`You, mic ${micOff ? 'off' : 'on'}`}
          status={
            <>
              {micOff ? (
                <MicOff size={14} strokeWidth={2.5} aria-hidden="true" />
              ) : (
                <Mic size={14} strokeWidth={2.5} aria-hidden="true" />
              )}
              {micOff ? 'Mic off' : 'Mic on'}
            </>
          }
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
              options={
                <button
                  type="button"
                  className={barIconClassName}
                  aria-label={`Options for ${name}`}
                  aria-expanded={options === peer.memberId}
                  aria-controls={menuId}
                  onClick={() =>
                    setOptions((shown) => (shown === peer.memberId ? undefined : peer.memberId))
                  }
                >
                  <Ellipsis size={20} strokeWidth={2.5} aria-hidden="true" />
                </button>
              }
              talking={status === 'Talking'}
            />
          );
        })}
      </ul>
      <div id={menuId} hidden={!optionsFor}>
        {optionsFor ? (
          <TileMenu
            name={optionsName}
            onReport={() => {
              setOptions(undefined);
              onReport(optionsFor.memberId, optionsName);
            }}
          />
        ) : null}
      </div>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <span className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={barToggleClassName}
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
        </button>
        <button type="button" className={barTextClassName} onClick={() => onEnd('left')}>
          <LogOut size={18} strokeWidth={2.5} aria-hidden="true" />
          Leave voice
        </button>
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
  status: ReactNode;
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
      className={`flex flex-none items-center gap-2 rounded-full border-line py-1 pl-1 ${options ? 'pr-0.5' : 'pr-3.5'} ${me ? 'border-white' : 'border-soft'}`}
    >
      <Face
        name={name}
        me={me}
        look={state === 'connecting' ? 'connecting' : talking ? 'talking' : undefined}
      />
      <span className="grid">
        <span className="max-w-28 truncate font-display font-bold">{name}</span>
        <span className="flex min-h-4 items-center gap-1 text-xs font-bold opacity-85">
          {status}
        </span>
      </span>
      {micOff ? (
        <span className="grid size-6 flex-none place-items-center rounded-full bg-white text-on-brand">
          <MicOff size={14} strokeWidth={2.5} aria-hidden="true" />
        </span>
      ) : null}
      {options}
      {audio ? <audio ref={player} autoPlay muted={muted} /> : null}
    </li>
  );
}
