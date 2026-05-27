export function QualityIndicator({ quality, confidence }) {
  const score = Math.round(((confidence ?? quality?.score ?? 0) || 0) * 100);
  const flags = quality?.flags ?? [];
  const label = score >= 72 ? "Good signal" : score >= 45 ? "Usable signal" : "Weak signal";

  return (
    <div className="quality-card">
      <div className="quality-header">
        <span>{label}</span>
        <strong>{score}%</strong>
      </div>
      <div className="quality-track">
        <div className="quality-fill" style={{ width: `${score}%` }} />
      </div>
      <div className="quality-flags">
        {flags.length ? flags.map((flag) => <span key={flag}>{humanize(flag)}</span>) : <span>Stable framing</span>}
      </div>
    </div>
  );
}

function humanize(flag) {
  return flag.toLowerCase().replaceAll("_", " ");
}
