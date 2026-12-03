const SAVE_KEY = 'quanpu.island.progress.v1';

export function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY)) ?? {};
  } catch {
    return {};
  }
}

export function saveProgress({ player, lit, completed, unsealed, combat }) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ player, lit, completed, unsealed, health: combat?.health }));
  } catch {
    // The game remains playable when storage is unavailable.
  }
}
