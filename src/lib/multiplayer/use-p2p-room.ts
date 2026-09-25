/**
 * React binding for P2PRoom. Room id and self id are captured once on mount.
 * `name` can change later — polls read it off the same options object.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { P2PRoom, type P2PRoomOptions, type PeerInfo } from "./p2p";

export interface UseP2PRoomOptions {
  room: string;
  name?: string;
}

export interface P2PRoomHandle {
  selfId: string;
  room: string;
  peers: PeerInfo[];
  joined: boolean;
  broadcast: (data: unknown) => void;
  send: (data: unknown, peerId?: string) => void;
  onMessage: (
    fn: (from: string, data: unknown, channel: "state" | "reliable") => void,
  ) => () => void;
}

export function useP2PRoom(options: UseP2PRoomOptions): P2PRoomHandle {
  const [selfId] = useState(() => `p-${Math.random().toString(36).slice(2, 10)}`);
  const [room] = useState(() => options.room);
  const [peers, setPeers] = useState<PeerInfo[]>([]);
  const [joined, setJoined] = useState(false);
  const roomRef = useRef<P2PRoom | null>(null);
  const optsRef = useRef<P2PRoomOptions | null>(null);
  const listeners = useRef(
    new Set<(from: string, data: unknown, channel: "state" | "reliable") => void>(),
  );

  useEffect(() => {
    const opts: P2PRoomOptions = {
      room,
      selfId,
      name: options.name ?? "",
      onPeersChanged: setPeers,
      onMessage: (from, data, channel) => {
        for (const fn of listeners.current) fn(from, data, channel);
      },
      onConnected: () => setJoined(true),
    };
    optsRef.current = opts;
    const p2p = new P2PRoom(opts);
    roomRef.current = p2p;
    void p2p.join();
    return () => {
      roomRef.current = null;
      optsRef.current = null;
      p2p.close();
    };
    // Name is applied via the effect below so a rename does not drop the mesh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, selfId]);

  useEffect(() => {
    if (optsRef.current) optsRef.current.name = options.name ?? "";
  }, [options.name]);

  const broadcast = useCallback((data: unknown) => roomRef.current?.broadcast(data), []);
  const send = useCallback(
    (data: unknown, peerId?: string) => roomRef.current?.send(data, peerId),
    [],
  );
  const onMessage = useCallback(
    (fn: (from: string, data: unknown, channel: "state" | "reliable") => void) => {
      listeners.current.add(fn);
      return () => {
        listeners.current.delete(fn);
      };
    },
    [],
  );

  return { selfId, room, peers, joined, broadcast, send, onMessage };
}
