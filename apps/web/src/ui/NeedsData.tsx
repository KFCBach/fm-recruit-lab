import type { ReactNode } from 'react';
import { useApp } from '../state';

/** Explains what is missing before a report can be shown. */
export function NeedsData(): ReactNode {
  const { datasets, tacticProblems, analysing, analysisError } = useApp();
  if (!datasets.squad) {
    return (
      <p className="panel">
        There is no squad to assess yet. <a className="text-accent underline" href="#import">Import your squad</a> or load the sample data to see this page.
      </p>
    );
  }
  if (tacticProblems.length > 0) {
    return (
      <div className="panel">
        <p>The tactic needs a fix before it can be scored. <a className="text-accent underline" href="#tactic">Open the tactic</a></p>
        <ul className="mt-2 list-disc pl-5 text-sm text-muted">{tacticProblems.map((p) => <li key={p}>{p}</li>)}</ul>
      </div>
    );
  }
  if (!analysing && analysisError) return <p role="alert" className="panel">{analysisError}</p>;
  return <p className="text-muted" role="status">Working out your best XI…</p>;
}
