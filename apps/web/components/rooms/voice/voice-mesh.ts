import type { IncomingSignal, OutgoingSignal } from '../../../lib/room-socket';

export interface PeerView {
  memberId: string;
  connected: boolean;
  micOff: boolean;
  audio: MediaStream | undefined;
}

interface Peer {
  connection: RTCPeerConnection;
  channel: RTCDataChannel | undefined;
  steps: Promise<void>;
  view: PeerView;
  restartsLeft: number;
}

export interface MeshOptions {
  stream: MediaStream;
  iceServers: RTCIceServer[];
  iceTransportPolicy: RTCIceTransportPolicy;
  send(signal: OutgoingSignal): void;
  onChange(peers: PeerView[]): void;
}

const failedWaitMs = 15_000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export class VoiceMesh {
  private readonly peers = new Map<string, Peer>();
  private micOff = false;

  constructor(private readonly options: MeshOptions) {}

  has(memberId: string): boolean {
    return this.peers.has(memberId);
  }

  call(memberId: string): void {
    const peer = this.connect(memberId, 1);
    this.useChannel(peer, peer.connection.createDataChannel('voice'));
    this.step(peer, async () => {
      await peer.connection.setLocalDescription();
      this.sendDescription(memberId, peer.connection);
    });
  }

  receive({ from, kind, data }: IncomingSignal): void {
    if (!isRecord(data)) return;
    if (kind === 'candidate') {
      const peer = this.peers.get(from);
      if (peer) this.step(peer, () => peer.connection.addIceCandidate(data as RTCIceCandidateInit));
      return;
    }
    if (data.type !== kind || typeof data.sdp !== 'string') return;
    const description = { type: kind, sdp: data.sdp };
    const peer = this.peers.get(from) ?? (kind === 'offer' ? this.connect(from, 0) : undefined);
    if (!peer) return;
    const { connection } = peer;
    this.step(peer, async () => {
      await connection.setRemoteDescription(description);
      if (kind !== 'offer') return;
      await connection.setLocalDescription();
      this.sendDescription(from, connection);
    });
  }

  drop(memberId: string): void {
    this.peers.get(memberId)?.connection.close();
    if (this.peers.delete(memberId)) this.changed();
  }

  keepOnly(memberIds: string[]): void {
    for (const memberId of [...this.peers.keys()]) {
      if (!memberIds.includes(memberId)) this.drop(memberId);
    }
  }

  setMicOff(off: boolean): void {
    this.micOff = off;
    for (const track of this.options.stream.getAudioTracks()) track.enabled = !off;
    for (const peer of this.peers.values()) this.tellMicState(peer.channel);
  }

  close(): void {
    for (const peer of this.peers.values()) peer.connection.close();
    this.peers.clear();
    this.changed();
  }

  private connect(memberId: string, restartsLeft: number): Peer {
    const { stream, iceServers, iceTransportPolicy, send } = this.options;
    const connection = new RTCPeerConnection({ iceServers, iceTransportPolicy });
    const peer: Peer = {
      connection,
      channel: undefined,
      steps: Promise.resolve(),
      view: { memberId, connected: false, micOff: false, audio: undefined },
      restartsLeft,
    };
    this.peers.set(memberId, peer);
    for (const track of stream.getTracks()) connection.addTrack(track, stream);
    connection.onicecandidate = ({ candidate }) => {
      if (candidate) send({ v: 1, to: memberId, kind: 'candidate', data: candidate.toJSON() });
    };
    connection.ontrack = ({ streams, track }) =>
      this.update(peer, { audio: streams[0] ?? new MediaStream([track]) });
    connection.onconnectionstatechange = () => {
      this.update(peer, { connected: connection.connectionState === 'connected' });
      if (connection.connectionState !== 'failed') return;
      this.restart(peer);
      setTimeout(() => {
        if (connection.connectionState === 'failed' && this.peers.get(memberId) === peer) {
          this.drop(memberId);
        }
      }, failedWaitMs);
    };
    connection.ondatachannel = ({ channel }) => this.useChannel(peer, channel);
    this.changed();
    return peer;
  }

  private restart(peer: Peer): void {
    if (peer.restartsLeft === 0) return;
    peer.restartsLeft -= 1;
    const { connection, view } = peer;
    connection.restartIce();
    this.step(peer, async () => {
      await connection.setLocalDescription();
      this.sendDescription(view.memberId, connection);
    });
  }

  private useChannel(peer: Peer, channel: RTCDataChannel): void {
    peer.channel = channel;
    channel.onopen = () => this.tellMicState(channel);
    channel.onmessage = ({ data }: MessageEvent<unknown>) => {
      try {
        const message: unknown = typeof data === 'string' ? JSON.parse(data) : null;
        if (isRecord(message) && typeof message.micOff === 'boolean') {
          this.update(peer, { micOff: message.micOff });
        }
      } catch {
        return;
      }
    };
  }

  private tellMicState(channel: RTCDataChannel | undefined): void {
    if (channel?.readyState === 'open') channel.send(JSON.stringify({ micOff: this.micOff }));
  }

  private sendDescription(to: string, connection: RTCPeerConnection): void {
    const description = connection.localDescription;
    if (!description) return;
    this.options.send({
      v: 1,
      to,
      kind: description.type === 'offer' ? 'offer' : 'answer',
      data: description.toJSON(),
    });
  }

  private step(peer: Peer, run: () => Promise<void>): void {
    peer.steps = peer.steps.then(run).catch(() => undefined);
  }

  private update(peer: Peer, change: Partial<PeerView>): void {
    if (this.peers.get(peer.view.memberId) !== peer) return;
    peer.view = { ...peer.view, ...change };
    this.changed();
  }

  private changed(): void {
    this.options.onChange([...this.peers.values()].map((peer) => peer.view));
  }
}
