import type { Player, TrackedPlayer } from '@fmrl/engine';
import { clubText } from './ui/format';

/** Adds the player to a list, moves them from the other one, or removes them if already there. */
export function toggleTracked(tracked: readonly TrackedPlayer[], player: Player, list: TrackedPlayer['list']): TrackedPlayer[] {
  const others = tracked.filter((t) => t.uid !== player.uid);
  if (tracked.some((t) => t.uid === player.uid && t.list === list)) return others;
  const detail = [player.age, player.positionsRaw, clubText(player)].filter(Boolean).join(', ');
  return [...others, { uid: player.uid, name: player.name, detail, list }];
}
