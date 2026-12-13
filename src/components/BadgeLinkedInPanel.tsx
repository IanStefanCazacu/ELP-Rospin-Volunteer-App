'use client';
import { useId, useState, useTransition } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { prepareLinkedInBadgesAction } from '../server/actions/index.ts';
import type { DomainErrorCode } from '../contracts/index.ts';
import type { BadgeLinkedInDTO, OwnShareableBadgesDTO } from '../server/achievements/sharing.ts';
import { useErrorMessage } from './useErrorMessage.ts';
import { ConnectLinkedInButton } from './ConnectLinkedInButton.tsx';
import { BadgeIcon } from './BadgeIcon.tsx';
import type { BadgeIconKey } from '../server/achievements/catalog.ts';
import { formatDateTime } from '../view-models/format.ts';

const safeLinkedIn = (url: string) => /^https:\/\/www\.linkedin\.com\//.test(url) ? url : null;

/**
 * Profile page: add earned badges to LinkedIn — one chosen badge, or all of them. LinkedIn's
 * "Add certification" form takes one certification at a time, so "all" lists one LinkedIn link
 * per badge. The member completes each form on LinkedIn; nothing is published by us.
 */
export function BadgeLinkedInPanel({ data, returnPath }: { data: OwnShareableBadgesDTO; returnPath: string }) {
  const t = useTranslations('badgeShare');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const selectId = useId();
  const [selected, setSelected] = useState('');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<DomainErrorCode | null>(null);
  const [single, setSingle] = useState<BadgeLinkedInDTO | null>(null);
  const [all, setAll] = useState<BadgeLinkedInDTO[] | null>(null);
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const nameOf = (awardId: string) => {
    const b = data.badges.find((x) => x.awardId === awardId);
    return b ? (locale === 'ro' ? b.nameRo : b.nameEn) : '';
  };

  if (data.badges.length === 0) return <p className="muted" data-testid="badge-share-empty">{t('none')}</p>;
  if (!data.hasLinkedIn) {
    return <div className="stack" data-testid="badge-share-connect">
      <p>{t('connectFirst')}</p>
      <ConnectLinkedInButton returnPath={returnPath} />
    </div>;
  }

  function addOne() {
    if (!selected) return;
    setError(null); setSingle(null); setAll(null);
    // Open the tab inside the click (so it is not blocked), then point it at LinkedIn.
    const tab = window.open('', '_blank');
    startTransition(async () => {
      const res = await prepareLinkedInBadgesAction({ awardIds: [selected] });
      if (!res.ok) { tab?.close(); setError(res.code); return; }
      const fields = (res.data as BadgeLinkedInDTO[])[0];
      const url = safeLinkedIn(fields.addToProfileUrl);
      setSingle(fields);
      if (tab && url) { tab.opener = null; tab.location.replace(url); setOpened((s) => new Set(s).add(fields.awardId)); }
      else tab?.close(); // blocked or unexpected: the link below still works
    });
  }

  function prepareAll() {
    setError(null); setSingle(null);
    startTransition(async () => {
      const res = await prepareLinkedInBadgesAction({ all: true });
      if (!res.ok) { setError(res.code); return; }
      setAll(res.data as BadgeLinkedInDTO[]);
    });
  }

  const singleUrl = single ? safeLinkedIn(single.addToProfileUrl) : null;
  return (
    <div className="stack" data-testid="badge-share">
      {!data.linksArePublic && <p className="alert alert--warning" role="note" data-testid="badge-share-local">{t('localWarning')}</p>}
      {!data.profilePublic && <p className="alert" data-testid="badge-share-private">{t('privateWarning')}</p>}

      <div className="stack">
        <div className="field">
          <label htmlFor={selectId}>{t('chooseBadge')}</label>
          <select id={selectId} value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value="">{t('choose')}</option>
            {data.badges.map((b) => <option key={b.awardId} value={b.awardId}>
              {(locale === 'ro' ? b.nameRo : b.nameEn)} · {formatDateTime(b.awardedAt, locale)}
            </option>)}
          </select>
        </div>
        <div className="button-row">
          <button type="button" className="button--primary" onClick={addOne} disabled={pending || !selected} data-testid="badge-share-one">
            {selected ? t('addOneNamed', { name: nameOf(selected) }) : t('addOne')}
          </button>
          <button type="button" onClick={prepareAll} disabled={pending} data-testid="badge-share-all">
            {t('addAll', { count: data.badges.length })}
          </button>
        </div>
      </div>

      <div role="status" aria-live="polite">
        {single && singleUrl && <p className="alert alert--success">
          {t('openedOne', { name: nameOf(single.awardId) })}{' '}
          <a href={singleUrl} target="_blank" rel="noopener noreferrer" data-testid="badge-share-one-link">{t('openAgain')}</a>
        </p>}
        {all && <p className="small muted">{t('allIntro', { count: all.length })}</p>}
      </div>
      {all && <ol className="badge-share-list" data-testid="badge-share-list">
        {all.map((f) => {
          const b = data.badges.find((x) => x.awardId === f.awardId);
          const url = safeLinkedIn(f.addToProfileUrl);
          return <li key={f.awardId} className="badge-share-list__item">
            {b && <BadgeIcon icon={b.icon as BadgeIconKey} />}
            <span className="badge-share-list__name">{nameOf(f.awardId)}</span>
            {opened.has(f.awardId) && <span className="tag">{t('opened')}</span>}
            {url && <a className="button" href={url} target="_blank" rel="noopener noreferrer"
              onClick={() => setOpened((s) => new Set(s).add(f.awardId))}
              aria-label={t('openOnLinkedInNamed', { name: nameOf(f.awardId) })}>{t('openOnLinkedIn')}</a>}
          </li>;
        })}
      </ol>}
      <div role="alert">{error && <p className="alert alert--error">{errorMessage(error)}</p>}</div>
      <p className="small muted">{t('note')}</p>
    </div>
  );
}
