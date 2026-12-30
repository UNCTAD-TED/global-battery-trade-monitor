import { STATE } from './config.js';

// The bundled 4:3 images use the same ISO codes as meta.json. Keep aggregates
// and unknown codes text-only. The economy's existing name is the accessible label.
export function flagUrl(iso) {
    return /^[A-Z]{3}$/.test(iso) && (STATE.eco[iso] || iso === 'LIE' || iso === 'MCO') ? `assets/flags/${iso}.svg` : null;
}

export function economyFlag(iso) {
    const url = flagUrl(iso);
    return url ? `<img class="economy-flag" src="${url}" alt="" width="16" height="12" draggable="false">` : '';
}
