import { useCallback, useEffect, useRef } from "react";
import type { MapEventActionCue, MapEventSoundKind } from "../scene/events/types";

type AudioCtor = typeof AudioContext;

function getAudioCtor(): AudioCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & { webkitAudioContext?: AudioCtor };
  return window.AudioContext ?? w.webkitAudioContext ?? null;
}

type SampleKey = MapEventActionCue | "car-horn" | "secret-found";

interface SampleSpec {
  url: string;
  gain: number;
  pitchJitter?: number;
  maxDuration?: number;
  fadeIn?: number;
  fadeOut?: number;
}

const SAMPLE_MANIFEST: Record<SampleKey, SampleSpec> = {
  "katana-swing-1": { url: "/audio/events/katana-swing-1.mp3", gain: 0.72, pitchJitter: 0.08 },
  "katana-swing-2": { url: "/audio/events/katana-swing-2.mp3", gain: 0.72, pitchJitter: 0.08 },
  "katana-finisher": { url: "/audio/events/katana-finisher.mp3", gain: 0.78, pitchJitter: 0.05 },
  "monster-swap": { url: "/audio/events/monster-swap.mp3", gain: 0.6, maxDuration: 0.9, fadeOut: 0.14, pitchJitter: 0.07 },
  "car-horn": { url: "/audio/events/car-horn.mp3", gain: 0.22, maxDuration: 1.15, fadeOut: 0.14, pitchJitter: 0.04 },
  "car-drive-purr": { url: "/audio/events/car-engine.mp3", gain: 0.15, maxDuration: 0.95, fadeIn: 0.08, fadeOut: 0.22, pitchJitter: 0.05 },
  "car-arrive": { url: "/audio/events/car-arrive.wav", gain: 0.48, pitchJitter: 0.03 },
  "game-tap": { url: "/audio/events/game-tap.mp3", gain: 0.46, pitchJitter: 0.12 },
  "game-panic": { url: "/audio/events/game-panic.mp3", gain: 0.5, pitchJitter: 0.08 },
  "game-victory": { url: "/audio/events/game-victory.mp3", gain: 0.64, maxDuration: 1.8, fadeOut: 0.2, pitchJitter: 0.03 },
  "buffalo-charge": { url: "/audio/events/buffalo-charge.mp3", gain: 0.62, maxDuration: 1.0, fadeIn: 0.05, fadeOut: 0.18, pitchJitter: 0.05 },
  "buffalo-ram": { url: "/audio/events/buffalo-ram.mp3", gain: 0.76, maxDuration: 0.85, fadeOut: 0.12, pitchJitter: 0.06 },
  "tower-collapse": { url: "/audio/events/tower-collapse.mp3", gain: 0.72, maxDuration: 1.35, fadeOut: 0.22, pitchJitter: 0.05 },
  "meatball-jump": { url: "/audio/events/meatball-jump.mp3", gain: 0.64, pitchJitter: 0.11 },
  "secret-found": { url: "/audio/events/secret-found.mp3", gain: 0.68, pitchJitter: 0 },
};

const CLICK_SAMPLE_BY_KIND: Record<MapEventSoundKind, SampleKey> = {
  "car-horn": "car-horn",
  "katana-slash": "katana-finisher",
  "rts-cannon": "buffalo-ram",
  "hotpot-boing": "meatball-jump",
  "game-blip": "game-tap",
};

const PRELOAD_BY_KIND: Record<MapEventSoundKind, SampleKey[]> = {
  "car-horn": ["car-horn", "car-drive-purr", "car-arrive"],
  "katana-slash": ["katana-finisher", "katana-swing-1", "katana-swing-2", "monster-swap"],
  "rts-cannon": ["buffalo-ram", "buffalo-charge", "tower-collapse"],
  "hotpot-boing": ["meatball-jump"],
  "game-blip": ["game-tap", "game-panic", "game-victory"],
};

const MAX_ACTIVE_VOICES = 4;
const STOP_FADE_SEC = 0.12;

interface EventAudioSession {
  id: number;
  gain: GainNode;
  sources: Set<AudioBufferSourceNode>;
}

/**
 * Sample-backed WebAudio SFX engine for Living Map Events:
 * - Plays real CC0 / studio-crafted local audio files from `/audio/events/` (100% CSP-safe).
 * - Lazy-loads & caches decoded AudioBuffers only when an event is clicked & zoomed in.
 * - Micro pitch variation (+/- jitter) keeps repeated actions lively and natural.
 * - `stopActive()` smoothly fades out active event audio over 120ms on close/unzoom
 *   and cancels any in-flight fetches from the closed session.
 */
export function useEventSound() {
  const ctxRef = useRef<AudioContext | null>(null);
  const compRef = useRef<DynamicsCompressorNode | null>(null);
  const bufferCacheRef = useRef<Map<SampleKey, AudioBuffer>>(new Map());
  const inflightRef = useRef<Map<SampleKey, Promise<AudioBuffer | null>>>(new Map());
  const sessionRef = useRef<EventAudioSession | null>(null);
  const sessionSeqRef = useRef(0);

  const ensureBus = useCallback((): { ctx: AudioContext; dest: AudioNode } | null => {
    if (typeof document !== "undefined" && document.hidden) return null;
    const Ctor = getAudioCtor();
    if (!Ctor) return null;
    try {
      if (!ctxRef.current || ctxRef.current.state === "closed") {
        const ctx = new Ctor();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-14, ctx.currentTime);
        comp.knee.setValueAtTime(16, ctx.currentTime);
        comp.ratio.setValueAtTime(5, ctx.currentTime);
        comp.attack.setValueAtTime(0.004, ctx.currentTime);
        comp.release.setValueAtTime(0.12, ctx.currentTime);
        comp.connect(ctx.destination);
        ctxRef.current = ctx;
        compRef.current = comp;
        bufferCacheRef.current.clear();
        inflightRef.current.clear();
        sessionRef.current = null;
      }
      return { ctx: ctxRef.current, dest: compRef.current ?? ctxRef.current.destination };
    } catch {
      return null;
    }
  }, []);

  const ensureSession = useCallback(
    (ctx: AudioContext, dest: AudioNode): EventAudioSession => {
      if (sessionRef.current) return sessionRef.current;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(1.0, ctx.currentTime);
      gain.connect(dest);
      const next: EventAudioSession = {
        id: ++sessionSeqRef.current,
        gain,
        sources: new Set(),
      };
      sessionRef.current = next;
      return next;
    },
    [],
  );

  const loadSample = useCallback((ctx: AudioContext, key: SampleKey): Promise<AudioBuffer | null> => {
    const cached = bufferCacheRef.current.get(key);
    if (cached) return Promise.resolve(cached);
    const pending = inflightRef.current.get(key);
    if (pending) return pending;

    const spec = SAMPLE_MANIFEST[key];
    const req = fetch(spec.url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr && ctx.state !== "closed" ? ctx.decodeAudioData(arr) : null))
      .then((decoded) => {
        if (decoded) {
          bufferCacheRef.current.set(key, decoded);
        }
        return decoded;
      })
      .catch(() => null)
      .finally(() => {
        inflightRef.current.delete(key);
      });

    inflightRef.current.set(key, req);
    return req;
  }, []);

  const stopActive = useCallback(() => {
    const session = sessionRef.current;
    sessionRef.current = null;
    sessionSeqRef.current += 1;
    if (!session) return;

    const ctx = ctxRef.current;
    if (!ctx || ctx.state === "closed") {
      session.sources.clear();
      return;
    }

    const now = ctx.currentTime;
    try {
      session.gain.gain.cancelScheduledValues(now);
      const currentGain = Math.max(0.0001, session.gain.gain.value);
      session.gain.gain.setValueAtTime(currentGain, now);
      session.gain.gain.exponentialRampToValueAtTime(0.0001, now + STOP_FADE_SEC);
    } catch {
      // Ignore audio automation errors on closing contexts
    }

    const sources = [...session.sources];
    session.sources.clear();
    window.setTimeout(() => {
      for (const src of sources) {
        try {
          src.stop();
          src.disconnect();
        } catch {
          // Already stopped
        }
      }
      try {
        session.gain.disconnect();
      } catch {
        // Already disconnected
      }
    }, Math.round((STOP_FADE_SEC + 0.02) * 1000));
  }, []);

  useEffect(() => {
    const unlock = () => {
      const bus = ensureBus();
      if (!bus) return;
      if (bus.ctx.state === "suspended") {
        void bus.ctx.resume().catch(() => {});
      }
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    window.addEventListener("click", unlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("click", unlock);
      stopActive();
      const ctx = ctxRef.current;
      ctxRef.current = null;
      compRef.current = null;
      bufferCacheRef.current.clear();
      inflightRef.current.clear();
      if (ctx && ctx.state !== "closed") {
        void ctx.close().catch(() => {});
      }
    };
  }, [ensureBus, stopActive]);

  const withRunningContext = useCallback(
    (allowResume: boolean, fn: (ctx: AudioContext, dest: AudioNode) => void) => {
      const bus = ensureBus();
      if (!bus) return;
      if (bus.ctx.state === "running") {
        fn(bus.ctx, bus.dest);
        return;
      }
      if (!allowResume) return;
      void bus.ctx
        .resume()
        .then(() => {
          if (bus.ctx.state === "running") {
            fn(bus.ctx, bus.dest);
          }
        })
        .catch(() => {});
    },
    [ensureBus],
  );

  const triggerBuffer = useCallback(
    (
      ctx: AudioContext,
      targetNode: AudioNode,
      buffer: AudioBuffer,
      spec: SampleSpec,
      session: EventAudioSession | null,
      gainScale = 1.0,
    ) => {
      if (ctx.state !== "running") return;
      if (session && session.sources.size >= MAX_ACTIVE_VOICES) {
        const oldest = session.sources.values().next().value;
        if (oldest) {
          session.sources.delete(oldest);
          try {
            oldest.stop();
            oldest.disconnect();
          } catch {
            // Already ended
          }
        }
      }

      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const jitter = spec.pitchJitter ?? 0;
      const rate = jitter > 0 ? 1 + (Math.random() * 2 - 1) * jitter : 1;
      src.playbackRate.setValueAtTime(rate, now);

      const env = ctx.createGain();
      const peak = Math.max(0.001, spec.gain * gainScale);
      const naturalDur = buffer.duration / rate;
      const playDur = spec.maxDuration ? Math.min(naturalDur, spec.maxDuration) : naturalDur;

      if (spec.fadeIn && spec.fadeIn > 0) {
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(peak, now + Math.min(spec.fadeIn, playDur * 0.4));
      } else {
        env.gain.setValueAtTime(peak, now);
      }

      if (spec.fadeOut && spec.fadeOut > 0 && playDur > spec.fadeOut) {
        const fadeStart = now + Math.max(0.01, playDur - spec.fadeOut);
        env.gain.setValueAtTime(peak, fadeStart);
        env.gain.exponentialRampToValueAtTime(0.0001, now + playDur);
      }

      src.connect(env);
      env.connect(targetNode);

      if (session) {
        session.sources.add(src);
      }
      src.onended = () => {
        if (session) {
          session.sources.delete(src);
        }
        try {
          src.disconnect();
          env.disconnect();
        } catch {
          // Already disconnected
        }
      };

      if (spec.maxDuration && spec.maxDuration < naturalDur) {
        src.start(now, 0, spec.maxDuration * rate);
      } else {
        src.start(now);
      }
    },
    [],
  );

  const playSampleInSession = useCallback(
    (key: SampleKey, allowResume: boolean) => {
      withRunningContext(allowResume, (ctx, dest) => {
        const session = ensureSession(ctx, dest);
        const expectedId = session.id;
        const spec = SAMPLE_MANIFEST[key];
        void loadSample(ctx, key).then((buffer) => {
          if (!buffer) return;
          if (!sessionRef.current || sessionRef.current.id !== expectedId) return;
          triggerBuffer(ctx, session.gain, buffer, spec, session);
        });
      });
    },
    [withRunningContext, ensureSession, loadSample, triggerBuffer],
  );

  const play = useCallback(
    (kind: MapEventSoundKind) => {
      // Fade out any previous event's audio before starting the newly clicked event
      stopActive();
      const clickKey = CLICK_SAMPLE_BY_KIND[kind];
      playSampleInSession(clickKey, true);
      // Warm up the other cues for this focused event so animation beats play with zero latency
      withRunningContext(true, (ctx) => {
        for (const key of PRELOAD_BY_KIND[kind]) {
          if (key !== clickKey) {
            void loadSample(ctx, key);
          }
        }
      });
    },
    [stopActive, playSampleInSession, withRunningContext, loadSample],
  );

  const playAction = useCallback(
    (cue: MapEventActionCue) => {
      playSampleInSession(cue, false);
    },
    [playSampleInSession],
  );

  const playSecretFound = useCallback(
    (allDiscovered: boolean) => {
      // Secret chime plays on the main compressor bus (outside event session) so it is never cut off
      withRunningContext(true, (ctx, dest) => {
        const spec = SAMPLE_MANIFEST["secret-found"];
        void loadSample(ctx, "secret-found").then((buffer) => {
          if (!buffer) return;
          triggerBuffer(ctx, dest, buffer, spec, null, allDiscovered ? 1.15 : 1.0);
        });
      });
    },
    [withRunningContext, loadSample, triggerBuffer],
  );

  return { play, playAction, playSecretFound, stopActive };
}
