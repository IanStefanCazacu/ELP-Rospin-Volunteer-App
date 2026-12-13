/** Space Race logo: the mark (planet, orbit and a racing comet) and the wordmark in the site font. */
export function SpaceRaceLogo({ size = 40 }: { size?: number }) {
  return (
    <span className="space-race-logo">
      <img src="/brand/space-race-mark.svg" alt="" aria-hidden="true" width={size} height={size} className="space-race-logo__mark" />
      <span className="space-race-logo__word" aria-hidden="true">
        SPACE <span className="space-race-logo__accent">RACE</span>
      </span>
    </span>
  );
}
