import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { listLocalReports, type LocalReport } from '../../offline/database';
export default function LocalReports({ account }: { account: string | null }) {
  const [rows,setRows] = useState<LocalReport[]>([]);
  const [error,setError] = useState(false);
  useEffect(() => {
    setRows([]); setError(false);
    if (!account) return;
    const subscription = liveQuery(() => listLocalReports(account)).subscribe({next:setRows,error:() => setError(true)});
    return () => subscription.unsubscribe();
  },[account]);
  return <section className="panel" aria-labelledby="queue-title"><h2 id="queue-title">My report queue</h2>
  {!account ? <p>Sign in to view reports stored for your account.</p> : error ? <p role="alert">Unable to read the local database.</p> : !rows.length ? <p>No reports saved for this account.</p> : <ul className="report-list">{rows.filter(r => r.accountId===account).map(row => <li key={row.clientReportId}><div><strong>Report {row.clientReportId.slice(0,8)}</strong><p className="muted">{new Date(row.createdAt).toLocaleString()}</p></div><span className={'status '+row.syncStatus}>{row.syncStatus==='synced' ? 'Received' : row.syncStatus==='failed' ? 'Needs attention' : row.syncStatus==='syncing' ? 'Sending' : 'Pending delivery'}</span>{row.lastError && <p className="muted">{row.lastError}</p>}</li>)}</ul>}
  <p className="muted">Local queue status is not a server verification decision. Signing out does not delete queued reports.</p></section>;
}
