'use client';
import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import type { EventAdminDTO, EventSettingsDTO, ImportanceTierDTO } from '../../contracts/index.ts';
import { grantEventManagerAction, updateEventSettingsAction, updateImportanceTierAction } from '../../server/actions/index.ts';
import { EventField, useEventMutation } from './EventForms.tsx';

export function EventSettingsForm({ settings }: { settings: EventSettingsDTO }) {
  const t = useTranslations('events'); const m = useEventMutation();
  const fields = [
    { name: 'pointsPerHour', min: 1, max: 60, value: settings.pointsPerHour },
    { name: 'maxBonusPoints', min: 1, max: 10000, value: settings.maxBonusPoints },
    { name: 'managerDailyBonusCap', min: 1, max: 100000, value: settings.managerDailyBonusCap },
    { name: 'maxMultiplierBps', min: 1.0001, max: 3, value: settings.maxMultiplierBps / 10000 },
    { name: 'maxMultiplierHours', min: 1, max: 24, value: settings.maxMultiplierHours },
  ] as const;
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    m.run(updateEventSettingsAction, Object.fromEntries(fields.map((field) => [field.name, field.name === 'maxMultiplierBps' ? Math.round(Number(f.get(field.name)) * 10000) : Number(f.get(field.name))])));
  }
  return <form onSubmit={submit} data-testid="event-settings-form"><div className="grid">{fields.map((field) => <EventField key={field.name} label={t(field.name)}>{(id) => <input id={id} type="number" name={field.name} min={field.min} max={field.max} step={field.name === 'maxMultiplierBps' ? 0.0001 : 1} defaultValue={field.value} required />}</EventField>)}</div><button disabled={m.pending}>{t('settingsSave')}</button>{m.feedback}</form>;
}
export function ImportanceTierForm({ tier }: { tier?: ImportanceTierDTO }) {
  const t = useTranslations('events'); const m = useEventMutation(); const [enabled, setEnabled] = useState(tier?.enabled ?? true);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    m.run(updateImportanceTierAction, { ...(tier ? { id: tier.id } : {}), code: f.get('code'), labelRo: f.get('labelRo'), labelEn: f.get('labelEn'), multiplierBps: Math.round(Number(f.get('factor')) * 10000), enabled });
  }
  return <form onSubmit={submit} data-testid="importance-tier-form"><div className="grid">
    <EventField label={t('tierCode')}>{(id) => <input id={id} name="code" type="text" minLength={2} maxLength={40} pattern="[a-z][a-z0-9_]{1,39}" defaultValue={tier?.code ?? ''} readOnly={!!tier} required />}</EventField>
    <EventField label={t('tierRo')}>{(id) => <input id={id} name="labelRo" type="text" lang="ro" maxLength={80} defaultValue={tier?.labelRo ?? ''} required />}</EventField>
    <EventField label={t('tierEn')}>{(id) => <input id={id} name="labelEn" type="text" lang="en" maxLength={80} defaultValue={tier?.labelEn ?? ''} required />}</EventField>
    <EventField label={t('tierFactor')}>{(id) => <input id={id} name="factor" type="number" min={0.1} max={3} step={0.0001} defaultValue={tier ? tier.multiplierBps / 10000 : 1} required />}</EventField>
  </div><label className="checkbox"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />{t('enabled')}</label><button disabled={m.pending}>{t('tierSave')}</button>{m.feedback}</form>;
}
export function GrantEventManagerForm({ users }: { users: EventAdminDTO['users'] }) {
  const t = useTranslations('events'); const m = useEventMutation();
  return <form onSubmit={(e) => { e.preventDefault(); m.run(grantEventManagerAction, { userId: new FormData(e.currentTarget).get('userId') }); }} data-testid="event-manager-form">
    <EventField label={t('member')}>{(id) => <select id={id} name="userId" defaultValue="" required><option value="">{t('choose')}</option>{users.filter((u) => !u.isEventManager).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}</EventField><button disabled={m.pending || users.every((u) => u.isEventManager)}>{t('grant')}</button>{m.feedback}
    <ul className="plain-list">{users.filter((u) => u.isEventManager).map((u) => <li key={u.id}>{u.name} <span className="tag">{t('alreadyManager')}</span></li>)}</ul>
  </form>;
}
