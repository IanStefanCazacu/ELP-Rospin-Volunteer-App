'use client';
import { useRef, useState, useTransition, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { prepareLinkedInAction } from '../server/actions/index.ts';
import type { DomainErrorCode, LinkedInFieldsDTO } from '../contracts/index.ts';
import { useErrorMessage } from './useErrorMessage.ts';
import { ConnectLinkedInButton } from './ConnectLinkedInButton.tsx';
import { CopyField } from './CopyField.tsx';

/**
 * Owner-only sharing controls (plan §8). The server enforces owner + linked LinkedIn again on
 * prepare; this component never claims the entry was published on LinkedIn.
 */
export function CredentialSharePanel({ credentialId, initialState, returnPath }: {
  credentialId: string;
  initialState: 'needs-linkedin' | 'can-prepare';
  returnPath: string;
}) {
  const t = useTranslations('credential');
  const tc = useTranslations('common');
  const errorMessage = useErrorMessage();
  const [state, setState] = useState(initialState);
  const [fields, setFields] = useState<LinkedInFieldsDTO | null>(null);
  const [error, setError] = useState<DomainErrorCode | null>(null);
  const [pending, startTransition] = useTransition();
  const fieldsHeadingRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (fields) fieldsHeadingRef.current?.focus();
  }, [fields]);

  function prepare() {
    setError(null);
    startTransition(async () => {
      const res = await prepareLinkedInAction({ credentialId });
      if (res.ok) {
        setFields(res.data);
      } else if (res.code === 'PROVIDER_LINK_REQUIRED') {
        setState('needs-linkedin');
      } else {
        setError(res.code);
      }
    });
  }

  if (state === 'needs-linkedin') {
    return (
      <div className="stack" data-testid="share-needs-linkedin">
        <p>{t('needsLinkedIn')}</p>
        <ConnectLinkedInButton returnPath={returnPath} />
      </div>
    );
  }

  const addUrlSafe = fields && /^https:\/\//.test(fields.addToProfileUrl) ? fields.addToProfileUrl : null;
  return (
    <div className="stack" data-testid="share-linked">
      <p>{t('linkedState')}</p>
      {!fields ? (
        <button type="button" className="button--primary" onClick={prepare} disabled={pending} aria-disabled={pending} data-testid="prepare-linkedin">
          {pending ? t('preparing') : t('prepare')}
        </button>
      ) : (
        <div className="stack" data-testid="linkedin-fields">
          <p ref={fieldsHeadingRef} tabIndex={-1} role="status">{t('prepared')}</p>
          <p className="muted">{t('fieldsIntro')}</p>
          <CopyField label={t('fieldName')} value={fields.name} testId="copy-name" />
          <CopyField label={t('fieldOrganization')} value={fields.organization} testId="copy-organization" />
          <CopyField label={t('fieldIssueDate')} value={fields.issueDate} testId="copy-issue-date" />
          <CopyField label={t('fieldCredentialId')} value={fields.credentialId} testId="copy-credential-id" />
          <CopyField label={t('fieldCredentialUrl')} value={fields.credentialUrl} testId="copy-credential-url" />
          {addUrlSafe ? (
            <p>
              <a className="button button--primary" href={addUrlSafe} target="_blank" rel="noopener noreferrer" data-testid="add-to-profile">
                {t('addToProfile')} <span className="visually-hidden">{tc('newTab')}</span>
              </a>
            </p>
          ) : null}
          <p className="muted small">{t('manualNote')}</p>
        </div>
      )}
      <div role="alert" className="status">
        {error ? <p className="alert alert--error">{errorMessage(error)}</p> : null}
      </div>
    </div>
  );
}
