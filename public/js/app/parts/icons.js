import { html } from '../../vendor/htm-preact.js';

const icon = (path) => html`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${path} /></svg>`;
export const Previous = () => icon('M15 5l-7 7 7 7');
export const Next = () => icon('M9 5l7 7-7 7');
export const Plus = () => icon('M12 5v14M5 12h14');
export const Minus = () => icon('M5 12h14');
