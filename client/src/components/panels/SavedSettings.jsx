import { useState } from 'react';

export default function SavedSettings({ items, loading, onApply, onDelete, onRefresh }) {
  const [confirming, setConfirming] = useState(null);

  return (
    <>
      <button className="icon refresh" onClick={onRefresh}>Refresh list</button>
      {loading && <p className="empty">Loading…</p>}
      {!loading && items.length === 0 && <p className="empty">Nothing saved yet. Set up a view and choose “Save settings”.</p>}
      <ul className="list">
        {items.map((s) => (
          <li key={s._id} className="item">
            <span className="swatch" style={{ '--c': s.backgroundColor }} />
            <button className="link" onClick={() => onApply(s)} title="Apply this configuration">
              <strong>{s.modelName || (s.wireframe ? 'Wireframe view' : 'Solid view')}</strong>
              <small>{new Date(s.timestamp).toLocaleString()}</small>
            </button>
            {confirming === s._id ? (
              <button className="icon danger" autoFocus onClick={() => onDelete(s._id)} onBlur={() => setConfirming(null)}>Delete?</button>
            ) : (
              <button className="icon" onClick={() => setConfirming(s._id)} aria-label="Delete configuration">✕</button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
