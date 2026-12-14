import type { MatchEvent } from "@/domain/simulation/match";

export type MatchSound = "GOAL" | "WHISTLE";

export function matchSoundForEvent(event: MatchEvent, managedSide: MatchEvent["side"]): MatchSound | null {
  if (event.side !== managedSide) return null;
  if (event.type === "RED_CARD") return "WHISTLE";
  if (event.type === "GOAL" || (event.type === "PENALTY" && event.scored)) return "GOAL";
  return null;
}

export function matchSoundEventKey(event: MatchEvent) {
  return `${event.minute}:${event.side}:${event.type}:${event.playerId}`;
}

export function createMatchAudioContext() {
  return typeof window === "undefined" || typeof window.AudioContext === "undefined"
    ? null
    : new window.AudioContext();
}

export async function activateMatchAudio(context: AudioContext | null) {
  if (context?.state === "suspended") await context.resume();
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
  if (!context || context.state === "closed") return;
  await activateMatchAudio(context);
  if (context.state !== "running") return;
  const now = context.currentTime + 0.01;
  if (sound === "GOAL") {
    tone(context, 523.25, now, 0.48, 0.025, 659.25);
    tone(context, 659.25, now + 0.05, 0.5, 0.022, 783.99);
    tone(context, 783.99, now + 0.1, 0.52, 0.02, 1046.5);
    return;
  }
  tone(context, 1_650, now, 0.18, 0.045, 2_150);
  tone(context, 1_750, now + 0.24, 0.25, 0.05, 2_350);
}
