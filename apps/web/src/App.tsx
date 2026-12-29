import { useEffect, useState, type ReactNode } from 'react';
import { ImportScreen } from './screens/ImportScreen';
import { RecruitScreen } from './screens/RecruitScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { SquadScreen } from './screens/SquadScreen';
import { TacticScreen } from './screens/TacticScreen';
import { useApp } from './state';
import { Button } from './ui/controls';

const SCREENS = {
  import: ['Import', ImportScreen], tactic: ['Tactic', TacticScreen], squad: ['Squad', SquadScreen],
  recruit: ['Recruit', RecruitScreen], settings: ['Settings', SettingsScreen],
} as const;
type ScreenId = keyof typeof SCREENS;
const IDS = Object.keys(SCREENS) as ScreenId[];

const readHash = (): ScreenId => {
  const id = window.location.hash.slice(1).split('/')[0];
  return IDS.find((s) => s === id) ?? 'import';
};

function useScreen(): ScreenId {
  const [screen, setScreen] = useState(readHash);
  useEffect(() => {
    const update = (): void => { setScreen(readHash()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return screen;
}

function Nav({ current }: { current: ScreenId }): ReactNode {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] sm:static sm:border-0 sm:bg-transparent sm:pb-0">
      <ul className="flex">
        {IDS.map((id) => (
          <li key={id} className="flex-1">
            <a href={`#${id}`} aria-current={id === current ? 'page' : undefined}
              className="flex min-h-12 items-center justify-center border-t-2 border-transparent px-3 text-sm font-medium text-muted hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-accent sm:border-t-0 sm:border-b-2">
              {SCREENS[id][0]}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function App(): ReactNode {
  const screen = useScreen();
  const { notice, setNotice } = useApp();
  const Screen = SCREENS[screen][1];
  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 sm:pb-12">
      <header className="flex items-center justify-between gap-4 py-3">
        <p className="font-display text-xl font-semibold">FM Recruit Lab</p>
        <Nav current={screen} />
      </header>
      {notice && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-bad bg-panel p-3 text-sm">
          <span>{notice}</span><Button onClick={() => setNotice(null)}>Dismiss</Button>
        </div>
      )}
      <main><Screen /></main>
    </div>
  );
}
