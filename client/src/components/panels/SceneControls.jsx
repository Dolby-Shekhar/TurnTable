const BACKDROPS = [
  ['#161c33', 'Midnight'],
  ['#2b2f38', 'Graphite'],
  ['#3b2443', 'Plum'],
  ['#0f3b40', 'Teal'],
  ['#e8ebf2', 'Studio white'],
];

export default function SceneControls({
  backgroundColor, onBackground, wireframe, onWireframe,
  environment, onEnvironment, tintEnabled, tintColor, onTintEnabled, onTint,
}) {
  return (
    <>
      <div className="backdrops">
        <span>Backdrop</span>
        <div>
          {BACKDROPS.map(([hex, name]) => (
            <button
              key={hex}
              className="sphere"
              style={{ '--c': hex }}
              onClick={() => onBackground(hex)}
              aria-label={name}
              aria-pressed={backgroundColor === hex}
              title={name}
            />
          ))}
          <input type="color" value={backgroundColor} onChange={(e) => onBackground(e.target.value)} aria-label="Custom backdrop colour" />
        </div>
      </div>
      <label className="row">
        <span>Wireframe</span>
        <input type="checkbox" className="switch" checked={wireframe} onChange={(e) => onWireframe(e.target.checked)} />
      </label>
      <label className="row">
        <span>Environment lighting</span>
        <input type="checkbox" className="switch" checked={environment} onChange={(e) => onEnvironment(e.target.checked)} />
      </label>
      <div className="row">
        <span>Material tint</span>
        <span className="inline">
          <input type="color" value={tintColor} disabled={!tintEnabled} onChange={(e) => onTint(e.target.value)} aria-label="Tint colour" />
          <input type="checkbox" className="switch" checked={tintEnabled} onChange={(e) => onTintEnabled(e.target.checked)} aria-label="Enable material tint" />
        </span>
      </div>
    </>
  );
}
