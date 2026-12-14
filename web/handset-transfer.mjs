// One file per job. The phone has to buffer downloads until the user chooses Save.
export const downloadLimit = 64 * 1024 * 1024;

export function fileNameAllowed(name) {
  return (
    typeof name === 'string' &&
    !!name &&
    !/[\u0000-\u001f\u007f<>:"/\\|?*\u202a-\u202e\u2066-\u2069]|[ .]$/u.test(name) &&
    !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name)
  );
}

export function childPath(parent, name) {
  if (!parent || !fileNameAllowed(name)) throw Error('Invalid file path');
  return parent.replace(/[\\/]$/, '') + (parent.includes('\\') ? '\\' : '/') + name;
}

// Ferry writes name.download before renaming. Check both names, including
// hidden files, immediately before upload. Never offer to replace an entry.
export function uploadAvailable(name, entries) {
  const key = (s) => s.normalize('NFC').toLowerCase();
  const target = key(name);
  return (
    fileNameAllowed(name) &&
    !entries.some((e) => {
      const existing = key(e.name);
      return existing === target || existing === target + '.download';
    })
  );
}

export function downloadBuffer(size) {
  if (!Number.isSafeInteger(size) || size < 0 || size > downloadLimit) throw Error('Invalid size');
  let received = 0,
    started = false;
  const chunks = [];
  return {
    begin(entries) {
      if (started || entries.length !== 1 || entries[0].name || Number(entries[0].size) !== size) {
        throw Error('Expected a single file');
      }
      started = true;
    },
    write(index, chunk) {
      if (!started || index !== 0 || received + chunk.length > size) throw Error('Invalid block');
      chunks.push(chunk);
      received += chunk.length;
    },
    blob() {
      if (!started || size !== received) throw Error('Incomplete download');
      return new Blob(chunks, { type: 'application/octet-stream' });
    },
  };
}
