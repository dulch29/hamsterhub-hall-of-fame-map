import { useCallback, useEffect, useRef } from "react";
import type { MapEventSoundKind } from "../scene/events/types";

type AudioCtor = typeof AudioContext;

function getAudioCtor(): AudioCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & { webkitAudioContext?: AudioCtor };
  return window.AudioContext ?? w.webkitAudioContext ?? null;
}

/**
 * Lightweight procedural WebAudio SFX for Living Map Events.
 * Zero external files, CSP-safe, automatically muted when tab is hidden.
 * Uses a soft master gain bus to prevent clipping across rapid clicks.
 */
export function useEventSound() {
  const ctxRef = useRef<AudioContext | null>(null);
  const noiseBufRef = useRef<AudioBuffer | null>(null);

  useEffect(() => {
    const unlock = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      const Ctor = getAudioCtor();
      if (!Ctor) return;
      try {
        if (!ctxRef.current || ctxRef.current.state === "closed") {
          ctxRef.current = new Ctor();
          noiseBufRef.current = null;
        }
        if (ctxRef.current.state === "suspended") {
          void ctxRef.current.resume().catch(() => {});
        }
      } catch {}
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      const ctx = ctxRef.current;
      ctxRef.current = null;
      noiseBufRef.current = null;
      if (ctx && ctx.state !== "closed") {
        void ctx.close().catch(() => {});
      }
    };
  }, []);

  const ensureContext = useCallback((): AudioContext | null => {
    if (typeof document !== "undefined" && document.hidden) return null;
    const Ctor = getAudioCtor();
    if (!Ctor) return null;
    try {
      if (!ctxRef.current || ctxRef.current.state === "closed") {
        ctxRef.current = new Ctor();
        noiseBufRef.current = null;
      }
      if (ctxRef.current.state === "suspended") {
        void ctxRef.current.resume().catch(() => {});
      }
      return ctxRef.current;
    } catch {
      return null;
    }
  }, []);

  const getNoiseBuffer = useCallback((ctx: AudioContext): AudioBuffer => {
    if (noiseBufRef.current && noiseBufRef.current.sampleRate === ctx.sampleRate) {
      return noiseBufRef.current;
    }
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.35));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBufRef.current = buffer;
    return buffer;
  }, []);

  const play = useCallback(
    (kind: MapEventSoundKind) => {
      const ctx = ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.85, now);
      master.connect(ctx.destination);

      if (kind === "car-horn") {
        // 1. Subtle cozy compact-car engine purr swell
        const engineOsc = ctx.createOscillator();
        const engineFilter = ctx.createBiquadFilter();
        const engineGain = ctx.createGain();
        engineOsc.type = "triangle";
        engineOsc.frequency.setValueAtTime(108, now);
        engineOsc.frequency.exponentialRampToValueAtTime(162, now + 0.24);
        engineFilter.type = "lowpass";
        engineFilter.frequency.setValueAtTime(320, now);
        engineGain.gain.setValueAtTime(0.0001, now);
        engineGain.gain.linearRampToValueAtTime(0.028, now + 0.06);
        engineGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
        engineOsc.connect(engineFilter);
        engineFilter.connect(engineGain);
        engineGain.connect(master);
        engineOsc.start(now);
        engineOsc.stop(now + 0.28);

        // 2. Warm compact-car dual-reed double honk ("ปิ๊น-ปิ๊น!")
        const hornFormant = ctx.createBiquadFilter();
        hornFormant.type = "bandpass";
        hornFormant.frequency.setValueAtTime(1050, now);
        hornFormant.Q.setValueAtTime(1.9, now);

        const hornSmooth = ctx.createBiquadFilter();
        hornSmooth.type = "lowpass";
        hornSmooth.frequency.setValueAtTime(2200, now);

        hornFormant.connect(hornSmooth);
        hornSmooth.connect(master);

        const playHonk = (startOffset: number, duration: number, peakGain: number) => {
          const t0 = now + startOffset;
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.016);
          gain.gain.setValueAtTime(peakGain * 0.92, t0 + duration - 0.025);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
          gain.connect(hornFormant);

          for (const baseFreq of [392.0, 493.88]) {
            const osc = ctx.createOscillator();
            osc.type = "sawtooth";
            osc.frequency.setValueAtTime(baseFreq * 0.975, t0);
            osc.frequency.exponentialRampToValueAtTime(baseFreq, t0 + 0.024);
            osc.connect(gain);
            osc.start(t0);
            osc.stop(t0 + duration + 0.02);
          }
        };

        playHonk(0, 0.105, 0.052);
        playHonk(0.155, 0.135, 0.056);

        // 3. Soft road-breeze whoosh
        const noise = ctx.createBufferSource();
        noise.buffer = getNoiseBuffer(ctx);
        const breezeFilter = ctx.createBiquadFilter();
        breezeFilter.type = "bandpass";
        breezeFilter.frequency.setValueAtTime(520, now + 0.03);
        breezeFilter.frequency.exponentialRampToValueAtTime(1450, now + 0.27);
        breezeFilter.Q.setValueAtTime(1.2, now + 0.03);
        const breezeGain = ctx.createGain();
        breezeGain.gain.setValueAtTime(0.0001, now + 0.03);
        breezeGain.gain.linearRampToValueAtTime(0.018, now + 0.11);
        breezeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
        noise.connect(breezeFilter);
        breezeFilter.connect(breezeGain);
        breezeGain.connect(master);
        noise.start(now + 0.03);
        noise.stop(now + 0.3);

        // 4. Cheerful travel check-in bell chime (C5 - E5 - G5 - C6)
        const travelNotes = [523.25, 659.25, 783.99, 1046.5];
        travelNotes.forEach((freq, idx) => {
          const t0 = now + 0.3 + idx * 0.055;
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.034, t0 + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
          gain.connect(master);

          const fundamental = ctx.createOscillator();
          fundamental.type = "sine";
          fundamental.frequency.setValueAtTime(freq, t0);
          fundamental.connect(gain);
          fundamental.start(t0);
          fundamental.stop(t0 + 0.3);
        });
        return;
      }

      if (kind === "katana-slash") {
        // Re//Slash Click: Dual rapid katana air-whoosh slashes + crisp steel ring + combo chime
        [0, 0.12].forEach((offset, idx) => {
          const t0 = now + offset;
          const noise = ctx.createBufferSource();
          noise.buffer = getNoiseBuffer(ctx);
          const bp = ctx.createBiquadFilter();
          bp.type = "bandpass";
          bp.frequency.setValueAtTime(idx === 0 ? 2500 : 2900, t0);
          bp.frequency.exponentialRampToValueAtTime(620, t0 + 0.11);
          bp.Q.setValueAtTime(1.6, t0);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.06, t0 + 0.014);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);
          noise.connect(bp);
          bp.connect(g);
          g.connect(master);
          noise.start(t0);
          noise.stop(t0 + 0.14);

          // Metallic steel slice harmonic
          const ring = ctx.createOscillator();
          const rg = ctx.createGain();
          ring.type = "sine";
          ring.frequency.setValueAtTime(idx === 0 ? 1480 : 1975.5, t0);
          ring.frequency.exponentialRampToValueAtTime(idx === 0 ? 1175 : 1568, t0 + 0.14);
          rg.gain.setValueAtTime(0.0001, t0);
          rg.gain.linearRampToValueAtTime(0.032, t0 + 0.008);
          rg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
          ring.connect(rg);
          rg.connect(master);
          ring.start(t0);
          ring.stop(t0 + 0.18);
        });

        // Bright anime combo-clear chime (E5 -> B5 -> E6)
        [659.25, 987.77, 1318.51].forEach((freq, idx) => {
          const t0 = now + 0.24 + idx * 0.055;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(freq, t0);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.036, t0 + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
          osc.connect(gain);
          gain.connect(master);
          osc.start(t0);
          osc.stop(t0 + 0.24);
        });
        return;
      }

      if (kind === "rts-cannon") {
        // PROJECT NONE X Click: Physics mortar launch thump + energy swoosh + RTS victory chime
        const thump = ctx.createOscillator();
        const thumpGain = ctx.createGain();
        thump.type = "triangle";
        thump.frequency.setValueAtTime(210, now);
        thump.frequency.exponentialRampToValueAtTime(62, now + 0.13);
        thumpGain.gain.setValueAtTime(0.0001, now);
        thumpGain.gain.linearRampToValueAtTime(0.068, now + 0.01);
        thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
        thump.connect(thumpGain);
        thumpGain.connect(master);
        thump.start(now);
        thump.stop(now + 0.16);

        // Filtered impact burst swoosh
        const burst = ctx.createBufferSource();
        burst.buffer = getNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(920, now + 0.06);
        bp.frequency.exponentialRampToValueAtTime(360, now + 0.22);
        bp.Q.setValueAtTime(1.4, now + 0.06);
        const bg = ctx.createGain();
        bg.gain.setValueAtTime(0.0001, now + 0.06);
        bg.gain.linearRampToValueAtTime(0.048, now + 0.085);
        bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);
        burst.connect(bp);
        bp.connect(bg);
        bg.connect(master);
        burst.start(now + 0.06);
        burst.stop(now + 0.24);

        // Strategy victory chime (C5 -> E5 -> G5 -> C6)
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          const t0 = now + 0.18 + idx * 0.052;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(freq, t0);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.036, t0 + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
          osc.connect(gain);
          gain.connect(master);
          osc.start(t0);
          osc.stop(t0 + 0.26);
        });
        return;
      }

      if (kind === "hotpot-boing") {
        // Escape Rolling Click: Bouncy platformer meatball boing + GameJam victory chime
        const boing = ctx.createOscillator();
        const boingGain = ctx.createGain();
        boing.type = "triangle";
        boing.frequency.setValueAtTime(240, now);
        boing.frequency.exponentialRampToValueAtTime(620, now + 0.085);
        boing.frequency.exponentialRampToValueAtTime(410, now + 0.19);
        boingGain.gain.setValueAtTime(0.0001, now);
        boingGain.gain.linearRampToValueAtTime(0.062, now + 0.012);
        boingGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
        boing.connect(boingGain);
        boingGain.connect(master);
        boing.start(now);
        boing.stop(now + 0.22);

        // Cheerful GameJam victory arpeggio (F5 -> A5 -> C6 -> F6)
        [698.46, 880.0, 1046.5, 1396.91].forEach((freq, idx) => {
          const t0 = now + 0.16 + idx * 0.05;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, t0);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.034, t0 + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
          osc.connect(gain);
          gain.connect(master);
          osc.start(t0);
          osc.stop(t0 + 0.26);
        });
        return;
      }

      // "game-blip" — Retro-modern Video Game Power-Up + Coin Shimmer (The Last Host)
      // 1. Tight arcade pop punch (180Hz -> 92Hz)
      const popOsc = ctx.createOscillator();
      const popGain = ctx.createGain();
      popOsc.type = "triangle";
      popOsc.frequency.setValueAtTime(185, now);
      popOsc.frequency.exponentialRampToValueAtTime(92, now + 0.065);
      popGain.gain.setValueAtTime(0.0001, now);
      popGain.gain.linearRampToValueAtTime(0.055, now + 0.008);
      popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      popOsc.connect(popGain);
      popGain.connect(master);
      popOsc.start(now);
      popOsc.stop(now + 0.085);

      // 2. Crisp 16-bit power-up arpeggio (E5 -> G5 -> B5 -> E6) through warm lowpass
      const chipFilter = ctx.createBiquadFilter();
      chipFilter.type = "lowpass";
      chipFilter.frequency.setValueAtTime(2600, now);
      chipFilter.connect(master);

      const powerNotes = [659.25, 783.99, 987.77, 1318.51];
      powerNotes.forEach((freq, idx) => {
        const t0 = now + 0.02 + idx * 0.048;
        const duration = idx === powerNotes.length - 1 ? 0.22 : 0.075;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.042, t0 + 0.007);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
        gain.connect(chipFilter);

        const sq = ctx.createOscillator();
        sq.type = "square";
        sq.frequency.setValueAtTime(freq, t0);
        sq.connect(gain);
        sq.start(t0);
        sq.stop(t0 + duration + 0.02);
      });

      // 3. Sparkling double-coin chime (B5 -> E6)
      [987.77, 1318.51].forEach((freq, idx) => {
        const t0 = now + 0.23 + idx * 0.065;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.04, t0 + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);
        osc.connect(gain);
        gain.connect(master);
        osc.start(t0);
        osc.stop(t0 + 0.28);
      });
    },
    [ensureContext, getNoiseBuffer],
  );

  const playSpawn = useCallback(
    (kind: MapEventSoundKind) => {
      if (typeof document !== "undefined" && document.hidden) return;
      const ctx = ctxRef.current;
      // Only play ambient spawn SFX once audio has been unlocked by a user gesture (avoids autoplay errors or delayed blasts).
      if (!ctx || ctx.state !== "running") return;

      const now = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.75, now);
      master.connect(ctx.destination);

      if (kind === "car-horn") {
        // TripOra Spawn: Cute compact-car ignition crank -> warm engine catch & rev settle
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(520, now);
        lp.connect(master);

        // 1. Two quick starter crank pulses ("ชิ้ก-ชิ้ก")
        [0, 0.095].forEach((offset) => {
          const t0 = now + offset;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(112, t0);
          osc.frequency.exponentialRampToValueAtTime(148, t0 + 0.065);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.032, t0 + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.072);
          osc.connect(gain);
          gain.connect(lp);
          osc.start(t0);
          osc.stop(t0 + 0.08);
        });

        // Subtle mechanical starter whir noise
        const whir = ctx.createBufferSource();
        whir.buffer = getNoiseBuffer(ctx);
        const whirBp = ctx.createBiquadFilter();
        whirBp.type = "bandpass";
        whirBp.frequency.setValueAtTime(780, now);
        whirBp.Q.setValueAtTime(2.2, now);
        const whirGain = ctx.createGain();
        whirGain.gain.setValueAtTime(0.0001, now);
        whirGain.gain.linearRampToValueAtTime(0.014, now + 0.03);
        whirGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
        whir.connect(whirBp);
        whirBp.connect(whirGain);
        whirGain.connect(master);
        whir.start(now);
        whir.stop(now + 0.21);

        // 2. Engine catch & playful rev ("บรื้น~") settling into soft purr
        const tRev = now + 0.185;
        const revFilter = ctx.createBiquadFilter();
        revFilter.type = "lowpass";
        revFilter.frequency.setValueAtTime(340, tRev);
        revFilter.frequency.exponentialRampToValueAtTime(680, tRev + 0.14);
        revFilter.frequency.exponentialRampToValueAtTime(360, tRev + 0.36);
        revFilter.connect(master);

        const revGain = ctx.createGain();
        revGain.gain.setValueAtTime(0.0001, tRev);
        revGain.gain.linearRampToValueAtTime(0.044, tRev + 0.055);
        revGain.gain.setValueAtTime(0.036, tRev + 0.19);
        revGain.gain.exponentialRampToValueAtTime(0.0001, tRev + 0.38);
        revGain.connect(revFilter);

        const engineMain = ctx.createOscillator();
        engineMain.type = "sawtooth";
        engineMain.frequency.setValueAtTime(118, tRev);
        engineMain.frequency.exponentialRampToValueAtTime(235, tRev + 0.13);
        engineMain.frequency.exponentialRampToValueAtTime(142, tRev + 0.36);
        engineMain.connect(revGain);
        engineMain.start(tRev);
        engineMain.stop(tRev + 0.4);

        const engineSub = ctx.createOscillator();
        engineSub.type = "triangle";
        engineSub.frequency.setValueAtTime(59, tRev);
        engineSub.frequency.exponentialRampToValueAtTime(117.5, tRev + 0.13);
        engineSub.frequency.exponentialRampToValueAtTime(71, tRev + 0.36);
        engineSub.connect(revGain);
        engineSub.start(tRev);
        engineSub.stop(tRev + 0.4);
        return;
      }

      if (kind === "katana-slash") {
        // Re//Slash Spawn: Crisp katana unsheathe shimmer ("ชวิ้ง!")
        const noise = ctx.createBufferSource();
        noise.buffer = getNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(1600, now);
        bp.frequency.exponentialRampToValueAtTime(4200, now + 0.18);
        bp.Q.setValueAtTime(2.6, now);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.0001, now);
        ng.gain.linearRampToValueAtTime(0.036, now + 0.035);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
        noise.connect(bp);
        bp.connect(ng);
        ng.connect(master);
        noise.start(now);
        noise.stop(now + 0.22);

        [1760, 2637.02].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now + 0.02);
          gain.gain.setValueAtTime(0.0001, now + 0.02);
          gain.gain.linearRampToValueAtTime(idx === 0 ? 0.026 : 0.016, now + 0.035);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
          osc.connect(gain);
          gain.connect(master);
          osc.start(now + 0.02);
          osc.stop(now + 0.36);
        });
        return;
      }

      if (kind === "rts-cannon") {
        // PROJECT NONE X Spawn: Warm mini-RTS match-start horn triad (G4 -> C5 -> E5)
        const hornFilter = ctx.createBiquadFilter();
        hornFilter.type = "lowpass";
        hornFilter.frequency.setValueAtTime(1450, now);
        hornFilter.connect(master);

        [392.0, 523.25, 659.25].forEach((freq, idx) => {
          const t0 = now + idx * 0.07;
          const duration = idx === 2 ? 0.26 : 0.11;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(freq, t0);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.026, t0 + 0.014);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
          osc.connect(gain);
          gain.connect(hornFilter);
          osc.start(t0);
          osc.stop(t0 + duration + 0.02);
        });
        return;
      }

      if (kind === "hotpot-boing") {
        // Escape Rolling Spawn: Cozy boiling suki bubble-pop cascade + soft steam hiss
        [
          [320, 520, 0],
          [410, 650, 0.065],
          [360, 580, 0.13],
          [480, 740, 0.195],
        ].forEach(([fStart, fEnd, offset]) => {
          const t0 = now + offset!;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(fStart!, t0);
          osc.frequency.exponentialRampToValueAtTime(fEnd!, t0 + 0.055);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.03, t0 + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.065);
          osc.connect(gain);
          gain.connect(master);
          osc.start(t0);
          osc.stop(t0 + 0.075);
        });

        const steam = ctx.createBufferSource();
        steam.buffer = getNoiseBuffer(ctx);
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.setValueAtTime(2200, now);
        const sg = ctx.createGain();
        sg.gain.setValueAtTime(0.0001, now);
        sg.gain.linearRampToValueAtTime(0.012, now + 0.06);
        sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
        steam.connect(hp);
        hp.connect(sg);
        sg.connect(master);
        steam.start(now);
        steam.stop(now + 0.3);
        return;
      }

      // The Last Host Spawn: Soft console/game boot chime (C5 -> G5 -> C6)
      const bootNotes = [523.25, 783.99, 1046.5];
      bootNotes.forEach((freq, idx) => {
        const t0 = now + idx * 0.06;
        const duration = idx === bootNotes.length - 1 ? 0.22 : 0.09;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.032, t0 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
        osc.connect(gain);
        gain.connect(master);
        osc.start(t0);
        osc.stop(t0 + duration + 0.02);
      });
    },
    [getNoiseBuffer],
  );

  const playSecretFound = useCallback(
    (allComplete = false) => {
      const ctx = ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime + 0.14;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.75, now);
      master.connect(ctx.destination);

      // Ascending celesta secret-discovery chime (G5 -> B5 -> D6 -> G6)
      const notes = allComplete
        ? [783.99, 987.77, 1174.66, 1567.98, 1975.53]
        : [783.99, 987.77, 1174.66, 1567.98];
      notes.forEach((freq, idx) => {
        const t0 = now + idx * 0.068;
        const duration = idx === notes.length - 1 ? 0.36 : 0.18;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.038, t0 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
        osc.connect(gain);
        gain.connect(master);
        osc.start(t0);
        osc.stop(t0 + duration + 0.02);
      });
    },
    [ensureContext],
  );

  return { play, playSpawn, playSecretFound };
}
