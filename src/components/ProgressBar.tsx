/** Accessible progress bar: the text alternative is supplied by the caller (translated). */
export function ProgressBar({ percent, valueText, labelledBy }: { percent: number; valueText: string; labelledBy: string }) {
  const p = Math.min(100, Math.max(0, Math.round(percent)));
  return (
    <div
      className="progress"
      role="progressbar"
      aria-labelledby={labelledBy}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={p}
      aria-valuetext={valueText}
    >
      <div className="progress__bar" style={{ width: `${p}%` }} />
    </div>
  );
}
