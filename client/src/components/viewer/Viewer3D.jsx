import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { ViewerEngine } from '../../three/ViewerEngine.js';

/**
 * Thin React shell around ViewerEngine. Props are mirrored into the engine via
 * effects; `onLoadState` reports loading / ready / error back to the page.
 */
const Viewer3D = forwardRef(function Viewer3D(
  { modelUrl, backgroundColor, wireframe, environment, tintColor, annotations, autoRotate, showGrid, pickMode, onPick, onLoadState },
  ref,
) {
  const containerRef = useRef(null);
  const engineRef = useRef(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  useImperativeHandle(ref, () => ({
    resetView: () => engineRef.current?.resetView(),
    screenshot: () => engineRef.current?.screenshot(),
    setView: (name) => engineRef.current?.setView(name),
  }), []);

  useEffect(() => {
    let engine;
    try {
      engine = new ViewerEngine(containerRef.current, { onPick: (p) => onPickRef.current?.(p) });
    } catch {
      onLoadState?.({ status: 'error', message: 'WebGL is not available in this browser' });
      return;
    }
    engineRef.current = engine;
    return () => {
      engineRef.current = null;
      engine.dispose();
    };
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !modelUrl) return;
    let cancelled = false;
    onLoadState?.({ status: 'loading' });
    engine
      .loadModel(modelUrl, (progress) => !cancelled && onLoadState?.({ status: 'loading', progress }))
      .then(() => !cancelled && onLoadState?.({ status: 'ready' }))
      .catch((err) => {
        if (cancelled) return;
        engine.loadFallback(); // never leave the previous model under the new name
        onLoadState?.({ status: 'error', message: err.message });
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelUrl]);

  useEffect(() => engineRef.current?.setBackground(backgroundColor), [backgroundColor]);
  useEffect(() => engineRef.current?.setWireframe(wireframe), [wireframe]);
  useEffect(() => engineRef.current?.setEnvironment(environment), [environment]);
  useEffect(() => engineRef.current?.setTint(tintColor), [tintColor]);
  useEffect(() => engineRef.current?.setAnnotations(annotations), [annotations]);
  useEffect(() => engineRef.current?.setAutoRotate(autoRotate), [autoRotate]);
  useEffect(() => engineRef.current?.setGrid(showGrid), [showGrid]);
  useEffect(() => engineRef.current?.setPickMode(pickMode), [pickMode]);

  return <div className="viewer-canvas" ref={containerRef} />;
});

export default Viewer3D;
