import { useRef } from 'react';

export default function ControlsPanel({
  modelName, onFile, backgroundColor, onBackground, wireframe, onWireframe,
  environment, onEnvironment, tintEnabled, tintColor, onTintEnabled, onTint,
  onResetView, onSave, saving, busy,
}) {
  const fileInput = useRef(null);

  return (
    <section className="card">
      <h2>Model</h2>
      <input
        ref={fileInput}
        type="file"
        accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
        hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }}
      />
      <button className="btn primary" onClick={() => fileInput.current?.click()}>Upload GLB / GLTF</button>
      <p className="muted small" title={modelName}>Current: {modelName}</p>

      <h2>Scene</h2>
      <label className="row">
        <span>Background</span>
        <input type="color" value={backgroundColor} onChange={(e) => onBackground(e.target.value)} />
      </label>
      <label className="row">
        <span>Wireframe</span>
        <input type="checkbox" className="switch" checked={wireframe} onChange={(e) => onWireframe(e.target.checked)} />
      </label>

      <h2>Bonus</h2>
      <label className="row">
        <span>Environment lighting</span>
        <input type="checkbox" className="switch" checked={environment} onChange={(e) => onEnvironment(e.target.checked)} />
      </label>
      <label className="row">
        <span>Material tint</span>
        <span className="inline">
          <input type="checkbox" className="switch" checked={tintEnabled} onChange={(e) => onTintEnabled(e.target.checked)} />
          <input type="color" value={tintColor} disabled={!tintEnabled} onChange={(e) => onTint(e.target.value)} />
        </span>
      </label>

      <div className="actions">
        <button className="btn" onClick={onResetView}>Reset view</button>
        <button className="btn primary" onClick={onSave} disabled={saving || busy}>{saving ? 'Saving…' : busy ? 'Please wait…' : 'Save settings'}</button>
      </div>
    </section>
  );
}
