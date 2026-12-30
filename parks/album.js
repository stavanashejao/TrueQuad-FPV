// Keep only the last 16 captures in this install. No network or cloud sync.
const maxBytes = 5 * 1024 * 1024;
function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("truequad-photos", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("shots", { autoIncrement: true });
    req.onerror = req.onblocked = () => reject();
    req.onsuccess = () => resolve(req.result);
  });
}
function valid({ blob, name }) {
  return (
    blob instanceof Blob &&
    blob.type === "image/jpeg" &&
    blob.size <= maxBytes &&
    typeof name === "string" &&
    name.length <= 120 &&
    !/["'&<>]/.test(name)
  );
}
export function album(list, refresh = () => {}) {
  const ready = open()
    .then(
      (db) =>
        new Promise((resolve, reject) => {
          const req = db
            .transaction("shots")
            .objectStore("shots")
            .getAll(null, 16);
          req.onerror = () => reject();
          req.onsuccess = () => {
            const older = req.result
              .filter(valid)
              .slice(Math.max(0, req.result.length + list.length - 16));
            list.unshift(
              ...older.map(({ blob, name }) => [
                URL.createObjectURL(blob),
                name,
              ]),
            );
            resolve(db);
            if (older.length) refresh();
          };
        }),
    )
    .catch(() => null);
  return (blob, name) => {
    list.push([URL.createObjectURL(blob), name]);
    if (list.length > 16) URL.revokeObjectURL(list.shift()[0]);
    refresh();
    if (!valid({ blob, name })) return;
    ready
      .then((db) => {
        if (!db) return;
        const store = db.transaction("shots", "readwrite").objectStore("shots");
        store.add({ blob, name });
        const keys = store.getAllKeys();
        keys.onsuccess = () =>
          keys.result.slice(0, -16).forEach((k) => store.delete(k));
      })
      .catch(() => {}); // Private browsing or exhausted storage leaves session copies intact.
  };
}
