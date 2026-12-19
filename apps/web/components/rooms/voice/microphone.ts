export type Microphone = { stream: MediaStream } | { refused: 'blocked' | 'missing' };

const missing = new Set(['NotFoundError', 'OverconstrainedError', 'NotReadableError']);

export async function openMicrophone(): Promise<Microphone> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    return { stream };
  } catch (error) {
    return {
      refused: error instanceof DOMException && missing.has(error.name) ? 'missing' : 'blocked',
    };
  }
}
