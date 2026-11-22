/** Legacy Dictation sessions advertise two replays in their session view. */
export function listeningReplayLimit(kind: string, config: { replay_limit?: number }) {
  return config.replay_limit ?? (kind === 'dictation' ? 2 : 1);
}

/** EASY is an untimed familiarization mode, including resumed legacy sessions. */
export function isRelaxedDictation(difficulty?: string) {
  return difficulty?.toUpperCase() === 'EASY';
}
