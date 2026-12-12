'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  createCustomBadgeAction,
  grantManualBadgeAction,
  listUserBadgesForAdminAction,
  revokeManualBadgeAction,
  updateBadgeAction,
} from '../../server/actions/index.ts';
import type {
  BadgeDefinition,
  BadgeIconKey,
  BadgeRarity,
  UserBadgeRecord,
} from '../../server/achievements/catalog.ts';
import { BadgeIcon } from '../BadgeIcon.tsx';

const ICONS: BadgeIconKey[] = [
  'award', 'crown', 'star', 'sparkles', 'trophy', 'diamond', 'gem', 'shield',
  'rocket', 'planet', 'compass', 'calendar', 'flame', 'clock', 'sunrise', 'moon',
];
const RARITIES: BadgeRarity[] = ['common', 'rare', 'epic', 'legendary'];

type UserBadgeItem = UserBadgeRecord & { badge: BadgeDefinition };

export function BadgeManager({
  initialBadges,
  users,
  locale,
}: {
  initialBadges: BadgeDefinition[];
  users: Array<{ id: string; name: string }>;
  locale: 'ro' | 'en';
}) {
  const [badges, setBadges] = useState<BadgeDefinition[]>(initialBadges);
  const [userSearch, setUserSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState(users[0]?.id ?? '');
  const [userBadges, setUserBadges] = useState<UserBadgeItem[]>([]);
  const [awardBadgeId, setAwardBadgeId] = useState(
    initialBadges.find((b) => b.awardType === 'manual')?.id ?? '',
  );
  const [awardReason, setAwardReason] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Create custom badge form state
  const [showCreate, setShowCreate] = useState(false);
  const [newNameRo, setNewNameRo] = useState('');
  const [newNameEn, setNewNameEn] = useState('');
  const [newDescRo, setNewDescRo] = useState('');
  const [newDescEn, setNewDescEn] = useState('');
  const [newIcon, setNewIcon] = useState<BadgeIconKey>('award');
  const [newRarity, setNewRarity] = useState<BadgeRarity>('epic');

  // Edit badge state
  const [editingBadge, setEditingBadge] = useState<BadgeDefinition | null>(null);

  const manualBadges = badges.filter((b) => b.awardType === 'manual');
  const filteredUsers = users.filter((u) =>
    u.name.toLowerCase().includes(userSearch.trim().toLowerCase()) ||
    u.id.toLowerCase().includes(userSearch.trim().toLowerCase()),
  );

  async function refreshUserBadges(uid: string) {
    if (!uid) return;
    const res = await listUserBadgesForAdminAction({ targetUserId: uid });
    if (res.ok) {
      setUserBadges(res.data as UserBadgeItem[]);
    }
  }

  useEffect(() => {
    void refreshUserBadges(selectedUserId);
  }, [selectedUserId]);

  async function handleGrant(e: FormEvent) {
    e.preventDefault();
    if (!selectedUserId || !awardBadgeId) return;
    setBusy(true);
    setFeedback(null);
    const res = await grantManualBadgeAction({
      targetUserId: selectedUserId,
      badgeId: awardBadgeId,
      reason: awardReason.trim() || undefined,
    });
    setBusy(false);
    if (!res.ok) {
      setFeedback(locale === 'ro' ? 'Eroare la acordarea insignei.' : 'Failed to award badge.');
      return;
    }
    setAwardReason('');
    setFeedback(locale === 'ro' ? 'Insigna a fost acordată!' : 'Badge awarded!');
    await refreshUserBadges(selectedUserId);
  }

  async function handleRevoke(badgeId: string) {
    if (!selectedUserId) return;
    setBusy(true);
    setFeedback(null);
    const res = await revokeManualBadgeAction({ targetUserId: selectedUserId, badgeId });
    setBusy(false);
    if (res.ok) {
      setFeedback(locale === 'ro' ? 'Insigna a fost retrasă.' : 'Badge revoked.');
      await refreshUserBadges(selectedUserId);
    }
  }

  async function handleCreateCustom(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await createCustomBadgeAction({
      nameRo: newNameRo,
      nameEn: newNameEn,
      descriptionRo: newDescRo,
      descriptionEn: newDescEn,
      icon: newIcon,
      rarity: newRarity,
    });
    setBusy(false);
    if (!res.ok) {
      setFeedback(locale === 'ro' ? 'Date invalide pentru insignă.' : 'Invalid badge fields.');
      return;
    }
    const created = res.data as BadgeDefinition;
    setBadges((prev) => [...prev, created]);
    setAwardBadgeId(created.id);
    setShowCreate(false);
    setNewNameRo('');
    setNewNameEn('');
    setNewDescRo('');
    setNewDescEn('');
    setFeedback(locale === 'ro' ? 'Insignă personalizată creată!' : 'Custom badge created!');
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingBadge) return;
    setBusy(true);
    const res = await updateBadgeAction({
      badgeId: editingBadge.id,
      nameRo: editingBadge.nameRo,
      nameEn: editingBadge.nameEn,
      descriptionRo: editingBadge.descriptionRo,
      descriptionEn: editingBadge.descriptionEn,
      icon: editingBadge.icon,
      rarity: editingBadge.rarity,
    });
    setBusy(false);
    if (res.ok) {
      const updated = res.data as BadgeDefinition;
      setBadges((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      setEditingBadge(null);
      setFeedback(locale === 'ro' ? 'Insignă actualizată.' : 'Badge updated.');
    }
  }

  return (
    <div className="stack">
      {feedback ? (
        <div className="alert alert--info" role="status">
          <p className="small" style={{ margin: 0 }}>{feedback}</p>
        </div>
      ) : null}

      {/* 1. User Inspection & Manual Badge Awarding */}
      <div className="admin-badge-panel stack">
        <h3>{locale === 'ro' ? 'Acordă & Inspectează Insigne Utilizator' : 'Award & Inspect User Badges'}</h3>

        <div className="grid">
          <div className="field">
            <label htmlFor="badge-user-search">
              {locale === 'ro' ? 'Caută utilizator' : 'Search user'}
            </label>
            <input
              id="badge-user-search"
              type="text"
              placeholder={locale === 'ro' ? 'Nume sau ID...' : 'Name or ID...'}
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="badge-user-select">
              {locale === 'ro' ? 'Utilizator selectat' : 'Selected user'}
            </label>
            <select
              id="badge-user-select"
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
            >
              {filteredUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.id})
                </option>
              ))}
            </select>
          </div>
        </div>

        <form onSubmit={handleGrant} className="stack">
          <div className="grid">
            <div className="field">
              <label htmlFor="manual-badge-select">
                {locale === 'ro' ? 'Insignă manuală de acordat' : 'Manual badge to award'}
              </label>
              <select
                id="manual-badge-select"
                value={awardBadgeId}
                onChange={(e) => setAwardBadgeId(e.target.value)}
              >
                {manualBadges.map((b) => (
                  <option key={b.id} value={b.id}>
                    {locale === 'ro' ? b.nameRo : b.nameEn} ({b.rarity})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="manual-badge-reason">
                {locale === 'ro'
                  ? 'Descriere / mesaj personalizat (afișat sub insignă)'
                  : 'Short description / message (shown below badge)'}
              </label>
              <input
                id="manual-badge-reason"
                type="text"
                maxLength={240}
                placeholder={
                  locale === 'ro'
                    ? 'Ex: Pentru coordonarea workshop-ului CubeSat...'
                    : 'e.g. For leading the CubeSat workshop...'
                }
                value={awardReason}
                onChange={(e) => setAwardReason(e.target.value)}
              />
            </div>
          </div>

          <div className="button-row">
            <button type="submit" className="button button--primary" disabled={busy || !selectedUserId}>
              {locale === 'ro' ? 'Acordă Insigna' : 'Award Badge'}
            </button>
          </div>
        </form>

        {/* User's current badges */}
        <div>
          <p className="small muted" style={{ marginBottom: '0.5rem' }}>
            {locale === 'ro'
              ? `Insigne deținute de utilizator (${userBadges.length}):`
              : `User's earned badges (${userBadges.length}):`}
          </p>
          {userBadges.length === 0 ? (
            <p className="small muted">{locale === 'ro' ? 'Nicio insignă încă.' : 'No badges yet.'}</p>
          ) : (
            <ul className="plain-list">
              {userBadges.map((ub) => (
                <li key={ub.id} className="admin-user-badge-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <BadgeIcon icon={ub.badge.icon} className="small-badge-icon" />
                    <div>
                      <strong>{locale === 'ro' ? ub.badge.nameRo : ub.badge.nameEn}</strong>{' '}
                      <span className="tag">{ub.awardSource}</span>
                      {ub.reason ? (
                        <div className="small muted">“{ub.reason}”</div>
                      ) : null}
                      {ub.awardSource === 'manual' && ub.awardedByAdminName ? (
                        <div className="small muted">
                          {locale === 'ro' ? 'Acordat de' : 'Awarded by'}: {ub.awardedByAdminName} ·{' '}
                          {new Date(ub.awardedAt).toLocaleDateString()}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  {ub.awardSource === 'manual' ? (
                    <button
                      type="button"
                      className="small"
                      disabled={busy}
                      onClick={() => handleRevoke(ub.badgeId)}
                    >
                      {locale === 'ro' ? 'Retrage' : 'Revoke'}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* 2. Create Custom Badge */}
      <div className="button-row">
        <button type="button" onClick={() => setShowCreate((v) => !v)}>
          {showCreate
            ? locale === 'ro' ? 'Anulează' : 'Cancel'
            : locale === 'ro' ? '+ Creează Insignă Personalizată' : '+ Create Custom Badge'}
        </button>
      </div>

      {showCreate ? (
        <form onSubmit={handleCreateCustom} className="admin-badge-panel stack">
          <h3>{locale === 'ro' ? 'Insignă Nouă (Manuală)' : 'New Custom Badge (Manual)'}</h3>
          <div className="grid">
            <div className="field">
              <label htmlFor="new-name-en">Name (EN)</label>
              <input id="new-name-en" type="text" required value={newNameEn} onChange={(e) => setNewNameEn(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="new-name-ro">Nume (RO)</label>
              <input id="new-name-ro" type="text" required value={newNameRo} onChange={(e) => setNewNameRo(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="new-desc-en">Description (EN)</label>
              <input id="new-desc-en" type="text" required value={newDescEn} onChange={(e) => setNewDescEn(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="new-desc-ro">Descriere (RO)</label>
              <input id="new-desc-ro" type="text" required value={newDescRo} onChange={(e) => setNewDescRo(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="new-icon">Icon</label>
              <select id="new-icon" value={newIcon} onChange={(e) => setNewIcon(e.target.value as BadgeIconKey)}>
                {ICONS.map((ic) => <option key={ic} value={ic}>{ic}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="new-rarity">Rarity</label>
              <select id="new-rarity" value={newRarity} onChange={(e) => setNewRarity(e.target.value as BadgeRarity)}>
                {RARITIES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
          </div>
          <div className="button-row">
            <button type="submit" className="button button--primary" disabled={busy}>
              {locale === 'ro' ? 'Salvează Insigna' : 'Save Badge'}
            </button>
          </div>
        </form>
      ) : null}

      {/* 3. Edit Badge Modal / Inline */}
      {editingBadge ? (
        <form onSubmit={handleSaveEdit} className="admin-badge-panel stack">
          <h3>{locale === 'ro' ? 'Editează Insigna' : 'Edit Badge'}: {editingBadge.code}</h3>
          <div className="grid">
            <div className="field">
              <label>Name (EN)</label>
              <input type="text" required value={editingBadge.nameEn} onChange={(e) => setEditingBadge({ ...editingBadge, nameEn: e.target.value })} />
            </div>
            <div className="field">
              <label>Nume (RO)</label>
              <input type="text" required value={editingBadge.nameRo} onChange={(e) => setEditingBadge({ ...editingBadge, nameRo: e.target.value })} />
            </div>
            <div className="field">
              <label>Description (EN)</label>
              <input type="text" required value={editingBadge.descriptionEn} onChange={(e) => setEditingBadge({ ...editingBadge, descriptionEn: e.target.value })} />
            </div>
            <div className="field">
              <label>Descriere (RO)</label>
              <input type="text" required value={editingBadge.descriptionRo} onChange={(e) => setEditingBadge({ ...editingBadge, descriptionRo: e.target.value })} />
            </div>
            <div className="field">
              <label>Icon</label>
              <select value={editingBadge.icon} onChange={(e) => setEditingBadge({ ...editingBadge, icon: e.target.value as BadgeIconKey })}>
                {ICONS.map((ic) => <option key={ic} value={ic}>{ic}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Rarity</label>
              <select value={editingBadge.rarity} onChange={(e) => setEditingBadge({ ...editingBadge, rarity: e.target.value as BadgeRarity })}>
                {RARITIES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
          </div>
          <div className="button-row">
            <button type="submit" className="button button--primary" disabled={busy}>
              {locale === 'ro' ? 'Salvează' : 'Save'}
            </button>
            <button type="button" onClick={() => setEditingBadge(null)}>
              {locale === 'ro' ? 'Anulează' : 'Cancel'}
            </button>
          </div>
        </form>
      ) : null}

      {/* 4. All Badges Table */}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{locale === 'ro' ? 'Insignă' : 'Badge'}</th>
              <th>{locale === 'ro' ? 'Categorie' : 'Category'}</th>
              <th>{locale === 'ro' ? 'Raritate' : 'Rarity'}</th>
              <th>{locale === 'ro' ? 'Acordare' : 'Award Type'}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {badges.map((b) => (
              <tr key={b.id}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                    <BadgeIcon icon={b.icon} className="small-badge-icon" />
                    <div>
                      <strong>{locale === 'ro' ? b.nameRo : b.nameEn}</strong>
                      <div className="small muted">{locale === 'ro' ? b.descriptionRo : b.descriptionEn}</div>
                    </div>
                  </div>
                </td>
                <td>{b.category}</td>
                <td><span className="tag">{b.rarity}</span></td>
                <td>
                  <span className={`tag${b.awardType === 'manual' ? ' tag--warning' : ''}`}>
                    {b.awardType}
                  </span>
                </td>
                <td className="num">
                  <button type="button" className="small" onClick={() => setEditingBadge(b)}>
                    {locale === 'ro' ? 'Editează' : 'Edit'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
