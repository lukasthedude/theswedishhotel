import './style.css';
import { createFlag, placeFlag } from './flag';
import { followColorScheme } from './scheme';

followColorScheme();

const flag = createFlag();
document.querySelector<HTMLElement>('#app')!.appendChild(flag);

const place = () => placeFlag(flag, window.innerWidth, window.innerHeight);
place();
window.addEventListener('resize', place);
// Re-place if the flag's own size changes (e.g. a different --u).
new ResizeObserver(place).observe(flag);
