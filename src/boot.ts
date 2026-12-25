/** Checks what the game needs before anything large is downloaded, then starts it. */
const root = document.getElementById('ui')!;

function notice(lines: string[], action?: [string, () => void]): void {
  const box = document.createElement('div'); box.className = 'loading';
  for (const t of lines) { const p = document.createElement('p'); p.textContent = t; box.append(p); }
  if (action) { const b = document.createElement('button'); b.type = 'button'; b.className = 'retry'; b.textContent = action[0]; b.onclick = action[1]; box.append(b); }
  root.replaceChildren(box);
}

const start = (): void => {
  root.replaceChildren();
  import('./main').catch((e: unknown) => { console.error(e); notice(['Oyun yüklenemedi. / The game could not be loaded.', String(e)], ['Yeniden dene / Retry', () => location.reload()]); });
};

if (!document.createElement('canvas').getContext('webgl2'))
  notice(['Bu oyun WebGL2 gerektirir. Güncel bir masaüstü Chrome veya Edge kullanın ve donanım hızlandırmayı açın.', 'This game needs WebGL2. Use a current desktop Chrome or Edge with hardware acceleration turned on.']);
else if (!matchMedia('(any-pointer: fine)').matches)
  notice(['Bu oyun klavye ve fare gerektirir; mobil cihazlar desteklenmiyor.', 'This game needs a keyboard and mouse. Mobile devices are not supported. Please open it on a desktop computer (about 100 MB of data).'], ['Yine de yükle / Load anyway', start]);
else start();
