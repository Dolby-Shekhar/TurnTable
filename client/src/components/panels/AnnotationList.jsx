export default function AnnotationList({ annotations, onRename, onRemove }) {
  if (annotations.length === 0) {
    return <p className="empty">No hotspots yet. Choose “Add hotspot” and tap the model, or double-click it.</p>;
  }
  return (
    <ul className="list">
      {annotations.map((a, i) => (
        <li key={a.id} className="item">
          <span className="badge">{i + 1}</span>
          <input value={a.label} maxLength={80} onChange={(e) => onRename(a.id, e.target.value)} aria-label={`Hotspot ${i + 1} label`} />
          <button className="icon" onClick={() => onRemove(a.id)} aria-label={`Delete hotspot ${i + 1}`}>✕</button>
        </li>
      ))}
    </ul>
  );
}
