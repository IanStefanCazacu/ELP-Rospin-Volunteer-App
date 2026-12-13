import { APP_NAME } from '../contracts/index.ts';

/** Header logo: the ROSPIN logo, a divider, and the app's wordmark (BLUELINE) in the site font. */
export function AppLogo({ size = 40 }: { size?: number }) {
  const height = Math.round(size * 1.1);
  return (
    <span className="app-logo" title={APP_NAME}>
      <img src="/brand/rospin-logo-white.png" alt="ROSPIN" width={Math.round(height * 300 / 90)} height={height} className="app-logo__mark" />
      <span className="app-logo__divider" aria-hidden="true" />
      <span className="app-logo__word" aria-hidden="true">
        <span className="app-logo__accent">BLUE</span>LINE
      </span>
    </span>
  );
}
