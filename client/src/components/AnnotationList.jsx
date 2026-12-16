export default function AnnotationList({ annotations, onRename, onRemove }) {
  return (
    <section className="card">
      <h2>Hotspots</h2>
      {annotations.length === 0 ? (
        <p className="muted small">Double-click the model to drop a hotspot.</p>
      ) : (
        <ul className="list">
          {annotations.map((a, i) => (
            <li key={a.id} className="hotspot-row">
              <span className="badge">{i + 1}</span>
              <input value={a.label} maxLength={80} onChange={(e) => onRename(a.id, e.target.value)} aria-label={`Hotspot ${i + 1} label`} />
              <button className="icon" onClick={() => onRemove(a.id)} aria-label={`Delete hotspot ${i + 1}`}>✕</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
