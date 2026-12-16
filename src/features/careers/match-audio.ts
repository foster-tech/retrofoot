import type { MatchEvent } from "@/domain/simulation/match";

export type MatchSound = "GOAL" | "WHISTLE";

type MatchAudioHost = {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

const activatedContexts = new WeakSet<AudioContext>();

export function matchSoundForEvent(event: MatchEvent, managedSide: MatchEvent["side"]): MatchSound | null {
  if (event.side !== managedSide) return null;
  if (event.type === "RED_CARD") return "WHISTLE";
  if (event.type === "GOAL" || (event.type === "PENALTY" && event.scored)) return "GOAL";
  return null;
}

export function matchSoundEventKey(event: MatchEvent) {
  return `${event.minute}:${event.side}:${event.type}:${event.playerId}`;
}

export function createMatchAudioContext(host?: MatchAudioHost) {
  const browserHost = host ?? (typeof window === "undefined"
    ? undefined
    : window as unknown as MatchAudioHost);
  const AudioContextConstructor = browserHost?.AudioContext ?? browserHost?.webkitAudioContext;
  if (!AudioContextConstructor) return null;
  try {
    return new AudioContextConstructor();
  } catch {
    return null;
  }
}

function primeMatchAudio(context: AudioContext) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const now = context.currentTime;
  gain.gain.setValueAtTime(0, now);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.01);
  oscillator.addEventListener("ended", () => {
    oscillator.disconnect();
    gain.disconnect();
  }, { once: true });
}

export async function activateMatchAudio(context: AudioContext | null) {
  if (!context || context.state === "closed") return false;
  if (!activatedContexts.has(context)) {
    try {
      // A fonte silenciosa criada durante o gesto do usuário libera o Web Audio no Safari/iOS.
      primeMatchAudio(context);
    } catch {
      // O resume abaixo ainda pode ativar implementações que não aceitam a fonte silenciosa.
    }
  }
  if (context.state !== "running") {
    try {
      await context.resume();
    } catch {
      return false;
    }
  }
  if (context.state !== "running") return false;
  activatedContexts.add(context);
  return true;
}

function tone(
  context: AudioContext,
  frequency: number,
  startsAt: number,
  duration: number,
  volume: number,
  endsAtFrequency = frequency,
) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(frequency, startsAt);
  oscillator.frequency.exponentialRampToValueAtTime(endsAtFrequency, startsAt + duration);
  gain.gain.setValueAtTime(0.0001, startsAt);
  gain.gain.exponentialRampToValueAtTime(volume, startsAt + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, startsAt + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(startsAt);
  oscillator.stop(startsAt + duration + 0.02);
  oscillator.addEventListener("ended", () => {
    oscillator.disconnect();
    gain.disconnect();
  }, { once: true });
}

export async function playMatchSound(context: AudioContext | null, sound: MatchSound) {
  if (!context || !await activateMatchAudio(context)) return false;
  const now = context.currentTime + 0.01;
  if (sound === "GOAL") {
    tone(context, 523.25, now, 0.48, 0.12, 659.25);
    tone(context, 659.25, now + 0.05, 0.5, 0.1, 783.99);
    tone(context, 783.99, now + 0.1, 0.52, 0.08, 1046.5);
    return true;
  }
  tone(context, 1_650, now, 0.18, 0.14, 2_150);
  tone(context, 1_750, now + 0.24, 0.25, 0.16, 2_350);
  return true;
}
