import { useCallback, useEffect, useRef, useState } from 'react';
import TopBar from './components/layout/TopBar.jsx';
import Stage from './components/viewer/Stage.jsx';
import UploadButton from './components/panels/UploadButton.jsx';
import SceneControls from './components/panels/SceneControls.jsx';
import AnnotationList from './components/panels/AnnotationList.jsx';
import SavedSettings from './components/panels/SavedSettings.jsx';
import useToast from './hooks/useToast.js';
import useSavedSettings from './hooks/useSavedSettings.js';
import { saveSettings, uploadModel } from './api/client.js';
import { DEFAULT_MODEL, MAX_UPLOAD_MB } from './config.js';

const isModelFile = (f) => /\.(glb|gltf)$/i.test(f.name);
let nextId = 1;
const newId = () => `a${nextId++}`;

export default function App() {
  const viewerRef = useRef(null);
  const uploadSeq = useRef(0);

  // `src` is what the viewer renders; `remoteUrl` is the server URL we persist.
  const [model, setModel] = useState({ src: DEFAULT_MODEL.url, name: DEFAULT_MODEL.name, remoteUrl: null, isDefault: true });
  const [backgroundColor, setBackgroundColor] = useState('#161c33');
  const [wireframe, setWireframe] = useState(false);
  const [environment, setEnvironment] = useState(true);
  const [autoRotate, setAutoRotate] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [showGrid, setShowGrid] = useState(true);
  const [tintEnabled, setTintEnabled] = useState(false);
  const [tintColor, setTintColor] = useState('#ff6b6b');
  const [annotations, setAnnotations] = useState([]);
  const [tab, setTab] = useState('scene');
  const [pickMode, setPickMode] = useState(false);
  const [load, setLoad] = useState({ status: 'loading' });
  const { toast, notify } = useToast();
  const { saved, refreshSaved, removeSaved } = useSavedSettings(notify);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Free the memory behind a local file once it is no longer displayed.
  useEffect(() => {
    if (!model.src.startsWith('blob:')) return;
    return () => URL.revokeObjectURL(model.src);
  }, [model.src]);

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

  function handleScreenshot() {
    const url = viewerRef.current?.screenshot();
    if (!url) return;
    Object.assign(document.createElement('a'), { href: url, download: 'model-view.png' }).click();
  }

  function handleLoadState(state) {
    setLoad(state);
    if (state.status === 'error') notify(`Could not load model: ${state.message}`, 'error');
  }

  const handlePick = useCallback((position) => {
    setTab('hotspots');
    setAnnotations((list) => list.length >= 50 ? list : [...list, { id: newId(), label: `Hotspot ${list.length + 1}`, position }]);
  }, []);

  const loading = load.status === 'loading';
  const tabs = [
    ['scene', 'Scene'],
    ['hotspots', 'Hotspots', annotations.length],
    ['saved', 'Saved', saved.items.length],
  ];

  return (
    <div className="app">
      <TopBar modelName={model.name} status={load.status} uploading={uploading} />

      <main className="layout">
        <Stage
          viewerRef={viewerRef}
          viewer={{
            modelUrl: model.src,
            backgroundColor,
            wireframe,
            environment,
            tintColor: tintEnabled ? tintColor : null,
            annotations,
            autoRotate: autoRotate && !pickMode,
            showGrid,
            pickMode,
            onPick: handlePick,
            onLoadState: handleLoadState,
          }}
          load={load}
          onFile={handleFile}
          onToggleSpin={() => setAutoRotate((v) => !v)}
          spinning={autoRotate}
          onTogglePlatform={() => setShowGrid((v) => !v)}
          onTogglePick={() => setPickMode((v) => !v)}
          onScreenshot={handleScreenshot}
        />

        <aside className="sidebar">
          <UploadButton modelName={model.name} onFile={handleFile} uploading={uploading} />

          <nav className="tabs" style={{ '--i': tabs.findIndex(([id]) => id === tab) }} role="tablist">
            {tabs.map(([id, label, count]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
                {label}{count > 0 && <span className="count">{count}</span>}
              </button>
            ))}
          </nav>

          <div className="panel" key={tab} role="tabpanel">
            {tab === 'scene' && (
              <SceneControls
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
              />
            )}
            {tab === 'hotspots' && (
              <AnnotationList
                annotations={annotations}
                onRename={(id, label) => setAnnotations((l) => l.map((a) => (a.id === id ? { ...a, label } : a)))}
                onRemove={(id) => setAnnotations((l) => l.filter((a) => a.id !== id))}
              />
            )}
            {tab === 'saved' && (
              <SavedSettings items={saved.items} loading={saved.loading} onApply={applySaved} onDelete={removeSaved} onRefresh={refreshSaved} />
            )}
          </div>

          <div className="actions">
            <button className="btn" onClick={() => viewerRef.current?.resetView()}>Reset view</button>
            <button className="btn primary" onClick={handleSave} disabled={saving || uploading || loading}>
              {saving ? 'Saving…' : uploading || loading ? 'Please wait…' : 'Save settings'}
            </button>
          </div>
        </aside>
      </main>

      {toast && <div key={toast.id} className={`toast ${toast.kind}`} role="status">{toast.text}</div>}
    </div>
  );
}
