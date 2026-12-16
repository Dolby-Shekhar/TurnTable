import { useState } from 'react';
import Viewer3D from './Viewer3D.jsx';

const VIEWS = [['hero', 'Angle'], ['front', 'Front'], ['side', 'Side'], ['top', 'Top']];

/** The 3D canvas with everything that floats on top of it. */
export default function Stage({ viewerRef, viewer, load, onFile, spinning, onToggleSpin, onTogglePlatform, onTogglePick, onScreenshot }) {
  const [dragging, setDragging] = useState(false);

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFile(file);
  }

  return (
    <section
      className={`stage ${dragging ? 'dragging' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false); }}
      onDrop={handleDrop}
    >
      <Viewer3D ref={viewerRef} {...viewer} />

      <div className="views" role="group" aria-label="Camera view">
        {VIEWS.map(([id, label]) => (
          <button key={id} className="chip" onClick={() => viewerRef.current?.setView(id)}>{label}</button>
        ))}
      </div>

      <div className="dock" role="group" aria-label="Viewer tools">
        <button className={`chip ${spinning ? 'on' : ''}`} onClick={onToggleSpin} aria-pressed={spinning}>Spin</button>
        <button className={`chip ${viewer.showGrid ? 'on' : ''}`} onClick={onTogglePlatform} aria-pressed={viewer.showGrid}>Platform</button>
        <button className={`chip ${viewer.pickMode ? 'on' : ''}`} onClick={onTogglePick} aria-pressed={viewer.pickMode}>Add hotspot</button>
        <button className="chip" onClick={onScreenshot}>Screenshot</button>
      </div>

      <p className="hint">{viewer.pickMode ? 'Click or tap the model to place a hotspot' : 'Drag to rotate, scroll to zoom, right-drag to pan'}</p>

      {load.status === 'loading' && (
        <div className="veil" role="status">
          <span className="orbit" aria-hidden="true"><i /><i /><i /></span>
          {load.progress ? `Loading model, ${load.progress}%` : 'Loading model'}
        </div>
      )}
      {dragging && <div className="dropzone">Drop to place it on the turntable</div>}
    </section>
  );
}
