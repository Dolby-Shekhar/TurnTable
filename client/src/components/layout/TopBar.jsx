export default function TopBar({ modelName, status, uploading }) {
  return (
    <header className="topbar">
      <div className="brand">
        <span className="cube" aria-hidden="true"><i /><i /><i /><i /><i /><i /></span>
        <h1>Turntable</h1>
      </div>
      <p className="model-name" title={modelName}>{modelName}</p>
      <span className={`status ${status}`} role="status">
        {status === 'loading' && 'Loading model'}
        {status === 'ready' && (uploading ? 'Uploading' : 'Ready')}
        {status === 'error' && 'Model failed to load'}
      </span>
    </header>
  );
}
