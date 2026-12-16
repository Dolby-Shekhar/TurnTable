import { useCallback, useEffect, useState } from 'react';
import { deleteSettings, fetchSettings } from '../api/client.js';

/** The list of saved configurations: load, refresh and delete. */
export default function useSavedSettings(notify) {
  const [saved, setSaved] = useState({ items: [], loading: true });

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

  async function removeSaved(id) {
    try {
      await deleteSettings(id);
      setSaved((s) => ({ ...s, items: s.items.filter((i) => i._id !== id) }));
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  return { saved, refreshSaved, removeSaved };
}
