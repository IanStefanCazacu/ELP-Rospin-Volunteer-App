'use client';
import { useId, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

export interface VolunteerListItem { id: string; name: string; open?: boolean; content: ReactNode }

/** Case- and diacritic-insensitive ("stefan" finds "Ștefan"). */
const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('ro');

/**
 * The event's volunteers: one collapsed row per person showing only the name; open a row for
 * contact, tier, worked time, bonuses and multipliers. Managers get a search bar to filter by name.
 * Filtering hides rows rather than unmounting them, so half-filled forms keep their values.
 */
export function VolunteerList({ items, searchable }: { items: VolunteerListItem[]; searchable: boolean }) {
  const t = useTranslations('events');
  const id = useId();
  const [query, setQuery] = useState('');
  const q = fold(query.trim());
  const matches = (item: VolunteerListItem) => !q || fold(item.name).includes(q);
  const shown = items.filter(matches).length;
  return <div className="stack">
    {searchable && items.length > 0 && <div className="field volunteer-list__search">
      <label htmlFor={id}>{t('searchVolunteers')}</label>
      <input id={id} type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" maxLength={100}
        aria-controls={`${id}-list`} data-testid="volunteer-list-search" />
      <p role="status" aria-live="polite" className="small muted">{t('volunteersShown', { shown, total: items.length })}</p>
    </div>}
    <ul className="volunteer-list" id={`${id}-list`}>
      {items.map((item) => <li key={item.id} hidden={!matches(item)}>
        <details className="volunteer-list__item card" open={item.open} data-testid="event-assignment">
          <summary className="volunteer-list__name">{item.name}</summary>
          <div className="stack volunteer-list__body">{item.content}</div>
        </details>
      </li>)}
    </ul>
  </div>;
}
