import { useCallback, useEffect, useState } from 'react';

/** One short-lived message at a time. */
export default function useToast(duration = 4500) {
  const [toast, setToast] = useState(null);

  const notify = useCallback((text, kind = 'info') => setToast({ text, kind, id: Date.now() }), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), duration);
    return () => clearTimeout(timer);
  }, [toast, duration]);

  return { toast, notify };
}
