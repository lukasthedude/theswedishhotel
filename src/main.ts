import './style.css';
import './sweden.css';
import './flag-press.css';
import { attachPress, createFlag, placeFlag, playIntro } from './flag';
import { followColorScheme } from './scheme';
import { attachSwedenMap, createSwedenMap, placeMap } from './sweden';

followColorScheme();

const flag = createFlag();
const map = createSwedenMap();
// The map comes first, so it sits behind the flag.
document.querySelector<HTMLElement>('#app')!.append(map, flag);

const place = () => {
  placeFlag(flag, window.innerWidth, window.innerHeight);
  placeMap(map, flag, window.innerHeight);
};
place();
playIntro(flag);
attachPress(flag);
attachSwedenMap(flag, map);
window.addEventListener('resize', place);
// Re-place if the flag's own size changes (e.g. a different --u).
new ResizeObserver(place).observe(flag);
