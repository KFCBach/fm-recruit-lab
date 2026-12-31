import { useEffect, useState, type ReactNode } from 'react';
import { ImportScreen } from './screens/ImportScreen';
import { RecruitScreen } from './screens/RecruitScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { SquadScreen } from './screens/SquadScreen';
import { TacticScreen } from './screens/TacticScreen';
import { useApp } from './state';
import { Button } from './ui/controls';
import { MODE_TEXT } from './ui/format';
import { Icon } from './ui/Icon';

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
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] lg:static lg:border-0 lg:bg-transparent lg:pb-0">
      <ul className="flex lg:flex-col lg:gap-1">
        {IDS.map((id) => (
          <li key={id} className="flex-1">
            <a href={`#${id}`} aria-current={id === current ? 'page' : undefined}
              className="flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-medium text-muted transition-colors hover:text-ink aria-[current=page]:text-accent lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-lg lg:px-3 lg:text-sm lg:text-[#b9c4d6] lg:hover:bg-white/5 lg:hover:text-white lg:focus-visible:outline-white lg:aria-[current=page]:bg-white/12 lg:aria-[current=page]:text-white">
              <Icon name={id} />{SCREENS[id][0]}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function DataStatus(): ReactNode {
  const { datasets, settings } = useApp();
  const rows: [string, ReactNode][] = [
    ...([['Squad', 'squad'], ['League', 'league'], ['Shortlist', 'shortlist']] as const)
      .map(([label, id]): [string, ReactNode] => [label, datasets[id]?.players.length ?? 'None']),
    ['Rated on', MODE_TEXT[settings.mode]],
  ];
  return (
    <dl aria-label="Loaded data" className="mt-auto hidden space-y-2 border-t border-white/15 px-3 pt-4 text-sm text-[#b9c4d6] lg:block">
      {rows.map(([label, value]) => <div key={label} className="flex justify-between"><dt>{label}</dt><dd className="font-medium text-white">{value}</dd></div>)}
    </dl>
  );
}

export function App(): ReactNode {
  const screen = useScreen();
  const { notice, setNotice } = useApp();
  const Screen = SCREENS[screen][1];
  return (
    <div className="lg:grid lg:grid-cols-[14rem_minmax(0,1fr)]">
      <header className="bg-side px-4 py-3 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:gap-6 lg:overflow-y-auto lg:px-3 lg:py-5">
        <p className="text-lg font-semibold tracking-tight lg:px-3">FM Recruit Lab</p>
        <Nav current={screen} />
        <DataStatus />
      </header>
      <div className="mx-auto w-full max-w-7xl px-4 pt-6 pb-28 sm:px-8 lg:pt-8 lg:pb-12">
        {notice && (
          <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-bad bg-panel p-3 text-sm">
            <span>{notice}</span><Button onClick={() => setNotice(null)}>Dismiss</Button>
          </div>
        )}
        <main><Screen /></main>
      </div>
    </div>
  );
}
