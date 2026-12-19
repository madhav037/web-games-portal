'use client';

import type { RoomStatus } from '@wgp/api-contract/rooms';
import { Lock, Mic, MicOff, Users } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import type { RoomLink } from '../../lib/room-link';
import { Button } from '../ui/button';
import { useChatSurface } from './chat-surface';
import type { VoiceEnd } from './voice/voice-call';

type VoiceModule = typeof import('./voice');
type Call = { VoiceCall: VoiceModule['VoiceCall']; stream: MediaStream };
type Step = 'idle' | 'asking' | 'blocked' | 'missing' | 'full';

export const voiceCapacity = 4;

const join = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

export function VoiceBlock({
  code,
  room,
  link,
  me,
  muted,
  onReport,
  onSuspended,
}: {
  code: string;
  room: RoomStatus;
  link: RoomLink;
  me: string | undefined;
  muted: ReadonlySet<string>;
  onReport: (memberId: string, chatName: string) => void;
  onSuspended: () => void;
}) {
  const [step, setStep] = useState<Step>('idle');
  const [call, setCall] = useState<Call>();
  const [micOff, setMicOff] = useState(false);
  const asking = useRef(0);
  const showVoice = useChatSurface()?.showVoice;
  const names = new Map(room.members.map((member) => [member.memberId, member.chatName]));
  const full =
    !call &&
    (step === 'full' || room.voice.filter((memberId) => memberId !== me).length >= voiceCapacity);

  useEffect(() => {
    if (!call) return;
    return () => {
      for (const track of call.stream.getTracks()) track.stop();
    };
  }, [call]);

  useEffect(() => {
    setStep((held) => (held === 'full' ? 'idle' : held));
  }, [room.voice]);

  const start = async () => {
    const attempt = ++asking.current;
    setStep('asking');
    const voice = await import('./voice');
    const microphone = await voice.openMicrophone();
    if (attempt !== asking.current) {
      if ('stream' in microphone) for (const track of microphone.stream.getTracks()) track.stop();
      return;
    }
    if ('refused' in microphone) return setStep(microphone.refused);
    setStep('idle');
    setCall({ VoiceCall: voice.VoiceCall, stream: microphone.stream });
  };
  const startNow = useRef(start);

  useEffect(() => {
    startNow.current = start;
  });

  useEffect(() => {
    showVoice?.(
      call
        ? { state: 'in', micOff, toggleMic: () => setMicOff((off) => !off) }
        : full
          ? { state: 'full' }
          : { state: 'join', join: () => void startNow.current() },
    );
  }, [showVoice, call, micOff, full]);

  useEffect(() => () => showVoice?.(undefined), [showVoice]);

  const notNow = () => {
    asking.current += 1;
    setStep('idle');
  };

  const suspended = useRef(onSuspended);

  useEffect(() => {
    suspended.current = onSuspended;
  });

  const end = useCallback((how: VoiceEnd) => {
    setCall(undefined);
    setMicOff(false);
    setStep(how === 'full' ? 'full' : 'idle');
    if (how === 'suspended') suspended.current();
  }, []);

  if (call) {
    const { VoiceCall } = call;
    return (
      <VoiceCall
        code={code}
        stream={call.stream}
        link={link}
        names={names}
        me={me}
        muted={muted}
        micOff={micOff}
        onMicOff={setMicOff}
        onEnd={end}
        onReport={onReport}
      />
    );
  }

  const seated = room.voice.flatMap((memberId) => names.get(memberId) ?? []);
  return (
    <div className="grid gap-3 border-b-line border-skeleton pb-3.5">
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto grid">
          <span className="font-display text-lg font-bold">Voice</span>
          <span className="text-sm font-bold text-soft">
            {seated.length === 0
              ? 'Nobody is in Voice yet'
              : `${join(seated)} ${seated.length === 1 ? 'is' : 'are'} in Voice`}
          </span>
        </p>
        {full ? null : (
          <Button variant="ink" size="sm" disabled={step === 'asking'} onClick={() => void start()}>
            <Mic size={18} strokeWidth={2.5} aria-hidden="true" />
            Join voice
          </Button>
        )}
      </div>
      {full ? (
        <MicCard title="Voice is full" tone="full">
          <p>
            {join(seated)} are in Voice; {voiceCapacity} is the most at once. Join voice comes back
            when someone leaves. The chat works as usual.
          </p>
        </MicCard>
      ) : null}
      {step === 'asking' ? (
        <MicCard title="Allow your microphone" tone="asking">
          <p>Your browser is asking to use your microphone. Choose Allow to start talking.</p>
          <span>
            <Button variant="outline" size="sm" onClick={notNow}>
              Cancel
            </Button>
          </span>
        </MicCard>
      ) : null}
      {step === 'blocked' ? (
        <MicCard title="Your microphone is blocked" tone="stop">
          <p>Your browser is set to block the microphone here. To talk:</p>
          <ol className="list-decimal pl-5">
            <li>Tap the icon beside the web address (a lock or sliders).</li>
            <li>Set Microphone to Allow.</li>
            <li>Come back and tap Try again.</li>
          </ol>
          <Retry onRetry={() => void start()} onNotNow={notNow} />
        </MicCard>
      ) : null}
      {step === 'missing' ? (
        <MicCard title="No microphone found" tone="stop">
          <p>
            We couldn&apos;t find a microphone on this device. Plug in a headset or check your sound
            settings, then try again.
          </p>
          <Retry onRetry={() => void start()} onNotNow={notNow} />
        </MicCard>
      ) : null}
      <p className="flex items-center gap-1.5 text-sm font-bold text-soft">
        <Lock size={16} strokeWidth={2.5} aria-hidden="true" />
        Voice is never recorded.
      </p>
    </div>
  );
}

function MicCard({
  title,
  tone,
  children,
}: {
  title: string;
  tone: 'asking' | 'stop' | 'full';
  children: ReactNode;
}) {
  const Icon = { asking: Mic, stop: MicOff, full: Users }[tone];
  return (
    <div
      role={tone === 'stop' ? 'alert' : 'status'}
      className={`grid gap-2 rounded-md border-l-heavy bg-ground px-3 py-2 text-sm ${tone === 'stop' ? 'border-tomato' : 'border-sun'}`}
    >
      <h3 className="flex items-center gap-2 font-display text-base font-bold">
        <Icon size={18} strokeWidth={2.5} aria-hidden="true" />
        {title}
      </h3>
      {children}
    </div>
  );
}

function Retry({ onRetry, onNotNow }: { onRetry: () => void; onNotNow: () => void }) {
  return (
    <>
      <span className="flex flex-wrap gap-2">
        <Button variant="ink" size="sm" onClick={onRetry}>
          Try again
        </Button>
        <Button variant="text" onClick={onNotNow}>
          Not now
        </Button>
      </span>
      <p className="font-bold text-soft">You can still chat and play.</p>
    </>
  );
}
