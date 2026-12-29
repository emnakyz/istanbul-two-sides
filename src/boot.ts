/** Checks what the game needs before anything large is downloaded, then starts it. */
import { device, kindOf } from './core/device';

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

const caps = device(), line = (navigator as Navigator & { connection?: { saveData?: boolean; type?: string } }).connection;
if (kindOf(caps) !== 'desktop') document.documentElement.classList.add('touch');
if (!caps.gl)
  notice(['Bu oyun WebGL2 gerektirir. Güncel bir Chrome, Edge ya da Safari kullanın ve donanım hızlandırmayı açın.', 'This game needs WebGL2. Use a current Chrome, Edge or Safari with hardware acceleration turned on.']);
else if (!caps.gl.hdr)
  notice(['Bu cihazın ekran kartı oyunun ışık hesabını desteklemiyor; görüntü bozuk olabilir.', 'The graphics chip of this device lacks a feature the lighting needs; the picture may be wrong.'], ['Yine de yükle / Load anyway', start]);
else if (line?.saveData || line?.type === 'cellular')
  notice(['Oyun ilk açılışta yaklaşık 70 MB indirir. Mobil veri yerine Wi-Fi önerilir.', 'The first start downloads about 70 MB. Wi-Fi is recommended.'], ['Başla / Start', start]);
else start();
