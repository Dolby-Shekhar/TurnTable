import { useRef } from 'react';

export default function UploadButton({ modelName, onFile, uploading }) {
  const fileInput = useRef(null);

  return (
    <>
      <input
        ref={fileInput}
        type="file"
        accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
        hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }}
      />
      <button className="upload" onClick={() => fileInput.current?.click()} title={`Current: ${modelName}`}>
        <strong>{uploading ? 'Uploading…' : 'Upload a model'}</strong>
        <small>GLB or GLTF up to 50 MB, or drop it on the stage</small>
      </button>
    </>
  );
}
