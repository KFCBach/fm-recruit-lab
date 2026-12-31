import { STATS } from '@fmrl/data';
import type { Dataset, DatasetKind, DataSource, Player, Settings } from '@fmrl/engine';
import { useState, type DragEvent, type ReactNode } from 'react';
import { useApp } from '../state';
import { fileSource, sampleSource } from '../storage/sources';
import { Button, Notes, PageTitle } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { clubText, dateText, feeText, wageText } from '../ui/format';

const KINDS: readonly { id: DatasetKind; title: string; help: string }[] = [
  { id: 'squad', title: 'My squad', help: 'Needed. Your first-team list.' },
  { id: 'league', title: 'League', help: 'Sets the level and averages your team is compared with.' },
  { id: 'shortlist', title: 'Shortlist', help: 'The players to recommend from, free agents included.' },
];
const PREVIEW_ROWS = 50;

function missingNotes({ report }: Dataset, mode: Settings['mode']): string[] {
  const [stats, attributes] = [mode !== 'scouted', mode !== 'moneyball'];
  const list = (names: string[]): string => names.join(', ');
  return [
    ...(stats && !report.missingStats ? ['Import this file again to read its match stats.'] : []),
    ...(stats && report.missingStats?.length ? [`Stat columns not in this file: ${list(report.missingStats)}.`] : []),
    ...(attributes && report.missingAttributes.length > 0 ? [`Attributes not in this file, counted as unscouted: ${list(report.missingAttributes)}.`] : []),
    ...(report.missingFields.length > 0 ? [`Columns not in this file: ${list(report.missingFields)}.`] : []),
    ...report.warnings,
  ];
}

const scouted = (p: Player): string => {
  const all = Object.values(p.attributes);
  return `${all.filter((a) => a.known).length}/${all.length}`;
};

function Preview({ dataset }: { dataset: Dataset }): ReactNode {
  return (
    <details className="mt-3">
      <summary className="cursor-pointer py-3 text-sm font-medium text-accent">Preview players</summary>
      <div className="max-h-96 overflow-auto rounded-md border border-line">
        <table className="data-table">
          <thead className="sticky top-0 bg-sunken"><tr>{['Player', 'Position', 'Age', 'Club', 'Value', 'Wage', 'Contract ends', 'Scouted'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {dataset.players.slice(0, PREVIEW_ROWS).map((p) => (
              <tr key={p.uid}>
                <td>{p.name}</td><td>{p.positionsRaw || '?'}</td><td>{p.age ?? '?'}</td><td>{clubText(p)}</td>
                <td>{feeText(p)}</td><td>{wageText(p)}</td><td>{p.contractExpiry ? dateText(p.contractExpiry) : '?'}</td><td>{scouted(p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {dataset.players.length > PREVIEW_ROWS && <p className="mt-1 text-xs text-muted">First {PREVIEW_ROWS} of {dataset.players.length} players.</p>}
    </details>
  );
}

function DropZone({ id, title, help }: (typeof KINDS)[number]): ReactNode {
  const { datasets, importData, removeData, settings } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const dataset = datasets[id];
  const load = async (source: DataSource): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await importData(id, source);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This file could not be read.');
    }
    setBusy(false);
  };
  const drop = (e: DragEvent): void => {
    e.preventDefault();
    setOver(false);
    const file = e.dataTransfer.files[0];
    if (file) void load(fileSource(file));
  };
  return (
    <section className="panel" aria-label={title}>
      <div className="flex items-start justify-between gap-3">
        <div><h2 className="text-lg">{title}</h2><p className="text-sm text-muted">{help}</p></div>
        {dataset && <Button onClick={() => removeData(id)} aria-label={`Remove ${title}`}>Remove</Button>}
      </div>
      <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}
        className={`mt-3 flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed transition-colors hover:border-accent p-3 text-center text-sm focus-within:border-accent ${over ? 'border-accent bg-sunken' : 'border-line'}`}>
        <input type="file" accept=".csv,.html,.htm,.txt" className="sr-only" disabled={busy}
          onChange={(e) => { const file = e.target.files?.[0]; if (file) void load(fileSource(file)); e.target.value = ''; }} />
        {!busy && <span className="mb-2 text-accent"><Icon name="import" /></span>}
        {busy ? 'Reading…' : <span><span className="font-medium text-accent">{dataset ? 'Replace the file' : 'Choose a CSV or HTML file'}</span> or drop it here</span>}
      </label>
      {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
      {dataset && (
        <div className="mt-3">
          <p className="mb-2 text-sm"><strong className="block text-2xl">{dataset.players.length} players</strong> from {dataset.fileName}</p>
          <Notes items={missingNotes(dataset, settings.mode)} />
          <Preview dataset={dataset} />
        </div>
      )}
      {!dataset && <Button className="mt-3" disabled={busy} onClick={() => void load(sampleSource(id))}>Use sample</Button>}
    </section>
  );
}

const VIEWS_URL = 'https://github.com/ElectroHugin/FM-View-Exporter/tree/HEAD/views/fm27';
const STAT_MENUS = [...new Set(STATS.map((s) => s.menu))];

function ColumnGuide(): ReactNode {
  return (
    <details className="panel mt-4">
      <summary className="cursor-pointer py-2.5 font-medium">Columns to add in FM27</summary>
      <ol className="mt-2 max-w-prose list-decimal space-y-2 pl-5 text-sm">
        <li>Import the <a className="text-accent underline" href={VIEWS_URL} target="_blank" rel="noreferrer">ready-made view</a> for your squad, Player Database and shortlist screens. It has every attribute, plus position, age, club, value and wage.</li>
        <li>On each screen, right-click a column header, choose <em>Insert Column</em> and add <strong>Contract &gt; General &gt; Contract Expiry Date</strong>.</li>
        <li>To count match stats too, add the {STATS.length} columns below the same way. Then save the view, so you only do this once.</li>
      </ol>
      <div className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {STAT_MENUS.map((menu) => (
          <section key={menu}>
            <h3 className="mb-1 font-medium">{menu}</h3>
            <ul className="list-disc pl-5 text-muted">{STATS.filter((s) => s.menu === menu).map((s) => <li key={s.id}>{s.column}</li>)}</ul>
          </section>
        ))}
      </div>
      <p className="mt-3 text-sm text-muted">On the Player Database, <em>Stats (General) &gt; General</em> is called <em>Stats &gt; General</em>. Free agents often have no stats: that is fine, they are rated on attributes.</p>
    </details>
  );
}

export function ImportScreen(): ReactNode {
  const { datasets } = useApp();
  return (
    <>
      <PageTitle title="Import players">
        Export lists from Football Manager 27 with FM27 Exporter (F8) or FM View Exporter (F9), then add them here. Files stay in this browser.
      </PageTitle>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">{KINDS.map((k) => <DropZone key={k.id} {...k} />)}</div>
      <ColumnGuide />
      {datasets.squad && <p className="mt-6"><a href="#tactic" className="font-medium text-accent underline">Next: choose your tactic</a></p>}
    </>
  );
}
