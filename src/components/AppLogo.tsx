import { APP_NAME } from '../contracts/index.ts';

/** BlueLine logo: the mark (planet, blue orbit line and a comet) and the wordmark in the site font. */
export function AppLogo({ size = 40 }: { size?: number }) {
  return (
    <span className="app-logo" title={APP_NAME}>
      <img src="/brand/app-mark.svg" alt="" aria-hidden="true" width={size} height={size} className="app-logo__mark" />
      <span className="app-logo__word" aria-hidden="true">
        <span className="app-logo__accent">BLUE</span>LINE
      </span>
    </span>
  );
}
