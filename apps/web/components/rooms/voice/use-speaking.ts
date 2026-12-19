import { useEffect, useState } from 'react';

const sampleMs = 250;
const speakingLevel = 0.02;

interface Listener {
  source: MediaStreamAudioSourceNode;
  analyser: AnalyserNode;
}

function level(analyser: AnalyserNode, samples: Float32Array<ArrayBuffer>): number {
  analyser.getFloatTimeDomainData(samples);
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return Math.sqrt(sum / samples.length);
}

export function useSpeaking(streams: ReadonlyMap<string, MediaStream>): ReadonlySet<string> {
  const [context, setContext] = useState<AudioContext>();
  const [speaking, setSpeaking] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    const created = new AudioContext();
    void created.resume().catch(() => undefined);
    setContext(created);
    return () => void created.close().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!context) return;
    const listeners = new Map<string, Listener>();
    for (const [memberId, stream] of streams) {
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      listeners.set(memberId, { source, analyser });
    }
    const samples = new Float32Array(512);
    const sample = setInterval(() => {
      const now = new Set<string>();
      for (const [memberId, { analyser }] of listeners) {
        if (level(analyser, samples) > speakingLevel) now.add(memberId);
      }
      setSpeaking((held) =>
        held.size === now.size && [...now].every((id) => held.has(id)) ? held : now,
      );
    }, sampleMs);
    return () => {
      clearInterval(sample);
      for (const { source } of listeners.values()) source.disconnect();
    };
  }, [context, streams]);

  return speaking;
}
