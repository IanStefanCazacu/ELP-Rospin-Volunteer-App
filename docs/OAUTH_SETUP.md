# OAuth setup: Google and LinkedIn sign-in

> **Status: live sign-in is not verified (gate G1 is pending).** Neither provider application
> exists yet. The code has been tested against a local fake OpenID Connect issuer and against
> the real Google/LinkedIn discovery documents, but no real login has happened. Gate G1 stays
> open until the project owner completes the steps below and runs the live checks in section 5.

The app signs users in with the OpenID Connect authorization-code flow (`openid-client` 6.9.1).
It requests only the `openid profile email` scopes. It does not ask for profile-write scopes or
refresh tokens, and it stores no provider tokens. After validation it keeps only the provider
subject (`sub`), plus the email and name used when an account is first created.

| Provider | Issuer | Checks used |
| --- | --- | --- |
| Google | `https://accounts.google.com` | state, nonce, PKCE S256, signed ID token (signature, issuer, audience, expiry) |
| LinkedIn | `https://www.linkedin.com/oauth` | state, nonce, client secret, signed ID token (signature, issuer, audience, expiry). LinkedIn's discovery document does not list PKCE support for web apps, so the app sends no PKCE challenge to LinkedIn. |

## 1. Choose the application origin

`APP_ORIGIN` must exactly match the address you open in the browser (scheme, host and port).
For local development use `http://localhost:3000`.

- Both providers accept `http://localhost` redirect URIs for development clients. If a provider
  ever refuses one, set up a local HTTPS origin, set `APP_ORIGIN` to it and register the
  matching redirect URIs. Do not use a public tunnel or public hosting without explicit approval.
- With an `https:` origin the cookies get the `Secure` flag and the `__Host-` prefix
  automatically.

The redirect URIs to register:

```
${APP_ORIGIN}/api/auth/callback/google      e.g. http://localhost:3000/api/auth/callback/google
${APP_ORIGIN}/api/auth/callback/linkedin    e.g. http://localhost:3000/api/auth/callback/linkedin
```

## 2. Google web client

1. Open the [Google Cloud console](https://console.cloud.google.com/). Create a project, or
   select one, for example "ROSPIN local".
2. Go to **APIs & Services → OAuth consent screen** (shown as "Google Auth Platform → Branding /
   Audience" in newer consoles):
   - User type **External**. Keep publishing status **Testing**.
   - App name "ROSPIN (local dev)", a support email and a developer contact email.
   - Scopes: add only `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile`.
   - **Test users**: add each Google account that will sign in. While the app is in Testing,
     only these accounts can log in. Do not use accounts that belong to minors.
3. Go to **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type **Web application**.
   - **Authorized redirect URIs**: `http://localhost:3000/api/auth/callback/google` (or your
     origin). It must match exactly: no trailing slash, and the right port.
   - Leave **Authorized JavaScript origins** empty. The app runs the flow server-side.
4. Copy the **Client ID** and **Client secret** into `.env` (section 4).

## 3. LinkedIn app

1. Open the [LinkedIn Developer Portal](https://www.linkedin.com/developers/apps) and select
   **Create app**. LinkedIn requires a LinkedIn Company Page to associate the app with. Use
   ROSPIN's page, or a test page you control.
2. On the **Products** tab, request **Sign In with LinkedIn using OpenID Connect**. This product
   is a hard prerequisite: until it shows as *Added*, LinkedIn login cannot work.
   ([LinkedIn OIDC documentation](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2))
3. On the **Auth** tab:
   - Under **Authorized redirect URLs for your app**, add
     `http://localhost:3000/api/auth/callback/linkedin` (or your origin).
   - Confirm that the OAuth 2.0 scopes include `openid`, `profile` and `email`.
   - Copy the **Client ID** and **Primary Client Secret**.
4. Optional: to prefill the organization in LinkedIn's "Add to profile" form, set
   `LINKEDIN_ORGANIZATION_ID` to the numeric id of ROSPIN's LinkedIn company page.

## 4. Environment variables (`.env`, never committed)

```
APP_ORIGIN="http://localhost:3000"
AUTH_SECRET="<output of: openssl rand -base64 32>"   # at least 32 characters
GOOGLE_CLIENT_ID="..."
GOOGLE_CLIENT_SECRET="..."
LINKEDIN_CLIENT_ID="..."
LINKEDIN_CLIENT_SECRET="..."
LINKEDIN_ORGANIZATION_ID=""                          # optional, numeric
```

Restart the dev server after changing `.env`. Never paste secrets into chat, issues, screenshots
or commits. Real tester identities live only in your local database. Do not export them into
seeds or fixtures.

When a provider's ID or secret is missing, `GET /api/auth/signin/<provider>` redirects to
`/sign-in?authError=PROVIDER_NOT_CONFIGURED`. When `APP_ORIGIN` or `AUTH_SECRET` is missing or
too short, the auth routes answer `503`.

## 5. Live verification (gate G1). Record the results, do not assume them.

Start the app (`npm run dev`), open `APP_ORIGIN`, and check each item:

1. **Google sign-in.** On `/sign-in`, choose Google and log in with a listed test user.
   Expected: you are redirected to `/onboarding`, because new accounts start in `PENDING_AGE`.
   The database has one `User`, one private `ProfileSettings` row in `PENDING_AGE`, one
   `google` `Identity`, one `PARTICIPANT` role, one `Session` and one `auth.account_created`
   audit row.
2. Complete onboarding as an adult. Then open a credential, or `/settings/accounts`, and choose
   **Connect LinkedIn**. Expected: after the LinkedIn consent screen you return to the same page
   with `?link=ok`. The user ID is unchanged and the same session is still valid.
   `Identity` now has a `linkedin` row for the **same** `userId`.
3. Sign out (POST), then **sign in with LinkedIn**. Expected: you land in the same account.
   **Add to profile** is available with no extra "Connect LinkedIn" step.
4. **LinkedIn-first account.** Use a different LinkedIn test member whose email is not already
   registered. Expected: a new account, and no "Connect LinkedIn" step is needed.
5. **Cancellation.** Start each flow and press *Cancel* on the provider page.
   - Sign-in: you return to `/sign-in?authError=OAUTH_CANCELLED`.
   - Link: you return to the page you started from with `?link=OAUTH_CANCELLED`.
   - In both cases the existing session and account are unchanged.
6. **Same email on the other provider.** Use a LinkedIn account whose email matches an existing
   Google-based user that has no LinkedIn link. Expected: `/sign-in?authError=EMAIL_IN_USE`, and
   no new account is created. The fix is to sign in with Google and then connect LinkedIn.
7. **Already linked elsewhere.** Try to connect a LinkedIn identity that is already attached to
   another user. Expected: `?link=IDENTITY_ALREADY_LINKED`, and nothing changes.
8. **Stale session.** More than 10 minutes after signing in, choose **Connect LinkedIn**.
   Expected: you are first sent through sign-in again with your existing provider. Back on the
   page, choose Connect LinkedIn again.
9. Confirm that no tokens, authorization codes or secrets appear in the server log, the browser
   storage or the page source. Only the HttpOnly `rospin_session` and the short-lived
   `rospin_oauth` cookies exist (both carry the `__Host-` prefix on https).

## 6. Errors the UI must handle

These are the redirect query parameters, defined in `src/server/auth/callback.ts`:

| Where | Parameter | Values |
| --- | --- | --- |
| `/sign-in` | `authError` | `PROVIDER_NOT_CONFIGURED`, `OAUTH_CANCELLED`, `OAUTH_STATE_INVALID` (expired, tampered or replayed callback: start again), `OAUTH_FAILED`, `EMAIL_IN_USE` (sign in with your existing provider, then connect this one), `EMAIL_REQUIRED` (the provider gave no verified email, which is typical for LinkedIn: sign in with Google, then connect LinkedIn), `TEMPORARY_FAILURE` |
| link return path | `link` | `ok`, `OAUTH_CANCELLED`, `OAUTH_FAILED`, `LINK_EXPIRED` (stale, replayed or wrong-session callback: start again), `IDENTITY_ALREADY_LINKED`, `TEMPORARY_FAILURE` |

Cancellations and errors never change the existing session, account, identities or credentials.
The app never opens LinkedIn's "Add to profile" form automatically after linking. The user
selects it explicitly, and the app does not claim that anything was published.

## 7. Notes for production (out of MVP scope)

- Move the Google consent screen out of Testing, which may require Google verification.
- LinkedIn products can need approval. Availability is an external dependency.
- Register the production redirect URIs and use an `https` `APP_ORIGIN`.
