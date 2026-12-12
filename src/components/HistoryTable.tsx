import type { ServerT } from '../i18n/server.ts';
import type { HistoryRow } from '../view-models/history.ts';

/** Ledger history; reversed awards and correction rows are labelled in text, not only by style. */
export function HistoryTable({ rows, t }: { rows: HistoryRow[]; t: ServerT }) {
  if (rows.length === 0) return <p className="muted">{t('history.empty')}</p>;
  return (
    <div className="table-wrap">
      <table className="table-stack" data-testid="history">
        <caption className="visually-hidden">{t('history.caption')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('history.colDate')}</th>
            <th scope="col">{t('history.colActivity')}</th>
            <th scope="col" className="num">{t('history.colPoints')}</th>
            <th scope="col">{t('history.colStatus')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={r.kind === 'reversed' ? 'row-reversed' : undefined} data-kind={r.kind}>
              <td data-label={t('history.colDate')}>{r.date}</td>
              <td data-label={t('history.colActivity')}>
                <span>{t(`sources.${r.sourceKey}`)}</span> <code>{r.sourceId}</code>
              </td>
              <td data-label={t('history.colPoints')} className={`num points${r.isNegative ? ' points-negative' : ''}`}>{r.points}</td>
              <td data-label={t('history.colStatus')}>
                {r.kind === 'award' ? <span className="tag tag--success">{t('history.award')}</span> : null}
                {r.kind === 'reversed' ? (
                  <><span className="tag tag--warning">{t('history.reversed')}</span> <span className="small">{t('history.reversedNote')}</span></>
                ) : null}
                {r.kind === 'correction' ? (
                  <><span className="tag tag--danger">{t('history.correction')}</span> <span className="small">{t('history.correctionNote')}</span></>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
