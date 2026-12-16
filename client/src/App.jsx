import { useCallback, useEffect, useRef, useState } from 'react';
import Viewer3D from './components/Viewer3D.jsx';
import ControlsPanel from './components/ControlsPanel.jsx';
import AnnotationList from './components/AnnotationList.jsx';
import SavedSettings from './components/SavedSettings.jsx';
import { deleteSettings, fetchSettings, saveSettings, uploadModel } from './api/client.js';
import { DEFAULT_MODEL, MAX_UPLOAD_MB } from './config.js';

const isModelFile = (f) => /\.(glb|gltf)$/i.test(f.name);
let nextId = 1;
const newId = () => `a${nextId++}`;

export default function App() {
  const viewerRef = useRef(null);
  const uploadSeq = useRef(0);

  // `src` is what the viewer renders; `remoteUrl` is the server URL we persist.
  const [model, setModel] = useState({ src: DEFAULT_MODEL.url, name: DEFAULT_MODEL.name, remoteUrl: null, isDefault: true });
  const [backgroundColor, setBackgroundColor] = useState('#0e1120');
  const [wireframe, setWireframe] = useState(false);
  const [environment, setEnvironment] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [tintEnabled, setTintEnabled] = useState(false);
  const [tintColor, setTintColor] = useState('#ff6b6b');
  const [annotations, setAnnotations] = useState([]);
  const [load, setLoad] = useState({ status: 'loading' });
  const [toast, setToast] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saved, setSaved] = useState({ items: [], loading: true });

  const notify = useCallback((text, kind = 'info') => {
    setToast({ text, kind, id: Date.now() });
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  // Free the memory behind a local file once it is no longer displayed.
  useEffect(() => {
    if (!model.src.startsWith('blob:')) return;
    return () => URL.revokeObjectURL(model.src);
  }, [model.src]);

  const refreshSaved = useCallback(async () => {
    setSaved((s) => ({ ...s, loading: true }));
    try {
      setSaved({ items: await fetchSettings(), loading: false });
    } catch (err) {
      setSaved({ items: [], loading: false });
      notify(err.message, 'error');
    }
  }, [notify]);
  useEffect(() => { refreshSaved(); }, [refreshSaved]);

  async function handleFile(file) {
    if (!isModelFile(file)) return notify('Please choose a .glb or .gltf file', 'error');
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return notify(`File exceeds ${MAX_UPLOAD_MB} MB`, 'error');

    // 1) Show it immediately from the local file (no network wait).
    const seq = ++uploadSeq.current;
    const localUrl = URL.createObjectURL(file);
    setModel({ src: localUrl, name: file.name, remoteUrl: null, isDefault: false });
    setAnnotations([]);
    setUploading(true);

    // 2) Upload in the background so the model has a shareable URL.
    try {
      const { url } = await uploadModel(file);
      if (seq === uploadSeq.current) {
        setModel((m) => ({ ...m, remoteUrl: url }));
        notify('Model uploaded to server', 'success');
      }
    } catch (err) {
      if (seq === uploadSeq.current) notify(`Showing locally, but upload failed: ${err.message}`, 'error');
    } finally {
      if (seq === uploadSeq.current) setUploading(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      await saveSettings({
        backgroundColor,
        wireframe,
        environment,
        tintColor: tintEnabled ? tintColor : null,
        // A model that failed to load must not be saved as this configuration's model.
        modelUrl: load.status === 'error' ? null : model.remoteUrl ?? (model.isDefault ? DEFAULT_MODEL.url : null),
        modelName: model.name.slice(0, 200),
        annotations: annotations.map(({ label, position }, i) => ({ label: label.trim() || `Hotspot ${i + 1}`, position })),
      });
      notify('Settings saved', 'success');
      refreshSaved();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  function applySaved(s) {
    setBackgroundColor(s.backgroundColor);
    setWireframe(s.wireframe);
    setEnvironment(Boolean(s.environment));
    setTintEnabled(Boolean(s.tintColor));
    if (s.tintColor) setTintColor(s.tintColor);
    if (s.modelUrl && s.modelUrl !== model.src && s.modelUrl !== model.remoteUrl) {
      uploadSeq.current++; // a pending upload must not overwrite this model
      setUploading(false);
      setModel({ src: s.modelUrl, name: s.modelName || 'saved model', remoteUrl: s.modelUrl, isDefault: s.modelUrl === DEFAULT_MODEL.url });
    }
    setAnnotations((s.annotations || []).map((a) => ({ ...a, id: newId() })));
    notify(s.modelUrl ? 'Configuration applied' : 'Applied (no model was stored with it)', 'success');
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this saved configuration?')) return;
    try {
      await deleteSettings(id);
      setSaved((s) => ({ ...s, items: s.items.filter((i) => i._id !== id) }));
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  function handleScreenshot() {
    const url = viewerRef.current?.screenshot();
    if (!url) return;
    Object.assign(document.createElement('a'), { href: url, download: 'model-view.png' }).click();
  }

  function handleDrop(e) {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  }

  const handlePick = useCallback((position) => {
    setAnnotations((list) => list.length >= 50 ? list : [...list, { id: newId(), label: `Hotspot ${list.length + 1}`, position }]);
  }, []);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round"><path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z" /><path d="M3 7l9 5 9-5M12 12v10" /></svg>
          </span>
          <h1>Turntable<small>3D Product Viewer</small></h1>
        </div>
        <span className={`status ${load.status}`}>
          {load.status === 'loading' && 'Loading model…'}
          {load.status === 'ready' && 'Ready'}
          {load.status === 'error' && 'Model failed to load'}
        </span>
      </header>

      <main className="layout">
        <aside className="sidebar">
          <ControlsPanel
            modelName={model.name}
            onFile={handleFile}
            backgroundColor={backgroundColor}
            onBackground={setBackgroundColor}
            wireframe={wireframe}
            onWireframe={setWireframe}
            environment={environment}
            onEnvironment={setEnvironment}
            tintEnabled={tintEnabled}
            tintColor={tintColor}
            onTintEnabled={setTintEnabled}
            onTint={setTintColor}
            onResetView={() => viewerRef.current?.resetView()}
            onSave={handleSave}
            saving={saving}
            busy={uploading || load.status === 'loading'}
          />
          <AnnotationList
            annotations={annotations}
            onRename={(id, label) => setAnnotations((l) => l.map((a) => (a.id === id ? { ...a, label } : a)))}
            onRemove={(id) => setAnnotations((l) => l.filter((a) => a.id !== id))}
          />
          <SavedSettings items={saved.items} loading={saved.loading} onApply={applySaved} onDelete={handleDelete} onRefresh={refreshSaved} />
        </aside>

        <section className="stage" onDragOver={(e) => e.preventDefault()} onDrop={handleDrop}>
          <div className="toolbar">
            <button className={`chip ${autoRotate ? 'on' : ''}`} onClick={() => setAutoRotate((v) => !v)} aria-pressed={autoRotate}>Auto-rotate</button>
            <button className={`chip ${showGrid ? 'on' : ''}`} onClick={() => setShowGrid((v) => !v)} aria-pressed={showGrid}>Grid</button>
            <button className="chip" onClick={() => viewerRef.current?.resetView()}>Reset view</button>
            <button className="chip" onClick={handleScreenshot}>Screenshot</button>
          </div>
          {load.status === 'loading' && (
            <div className="loading" role="status"><span className="spinner" />Loading model…</div>
          )}
          <Viewer3D
            ref={viewerRef}
            modelUrl={model.src}
            backgroundColor={backgroundColor}
            wireframe={wireframe}
            environment={environment}
            tintColor={tintEnabled ? tintColor : null}
            annotations={annotations}
            autoRotate={autoRotate}
            showGrid={showGrid}
            onPick={handlePick}
            onLoadState={(s) => { setLoad(s); if (s.status === 'error') notify(`Could not load model: ${s.message}`, 'error'); }}
          />
          <p className="hint">Drag: rotate · Right-drag: pan · Scroll: zoom · Double-click: hotspot · Drop: load</p>
        </section>
      </main>

      {toast && <div className={`toast ${toast.kind}`} role="status">{toast.text}</div>}
    </div>
  );
}
