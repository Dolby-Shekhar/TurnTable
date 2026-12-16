export default function SavedSettings({ items, loading, onApply, onDelete, onRefresh }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>Saved configurations</h2>
        <button className="icon" onClick={onRefresh} aria-label="Refresh list" title="Refresh">↻</button>
      </div>
      {loading && <p className="muted small">Loading…</p>}
      {!loading && items.length === 0 && <p className="muted small">Nothing saved yet.</p>}
      <ul className="list">
        {items.map((s) => (
          <li key={s._id} className="saved-row">
            <span className="swatch" style={{ background: s.backgroundColor }} />
            <button className="link" onClick={() => onApply(s)} title="Apply this configuration">
              <strong>{s.wireframe ? 'Wireframe' : 'Solid'}</strong>
              <small>{new Date(s.timestamp).toLocaleString()}</small>
            </button>
            <button className="icon" onClick={() => onDelete(s._id)} aria-label="Delete configuration">✕</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
