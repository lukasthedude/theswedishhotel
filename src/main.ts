import './style.css';
import { createFlag } from './flag';

document.querySelector<HTMLElement>('#app')!.appendChild(createFlag());
