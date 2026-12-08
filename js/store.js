import { CATALOGUE } from './catalogue.js?v=mxf39cva';
import { isReady } from './lyrics.js?v=mxf39cva';

const K_LIB = 'noplb.lib';
const K_CUSTOM = 'noplb.custom';
const K_MAESTRO = 'noplb.maestro';

const read = (k, d) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; }
};
const write = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn('Sauvegarde impossible', e); }
};

export const store = {
  lib: () => read(K_LIB, {}),
  getSong(id) { return this.lib()[id] || {}; },
  saveSong(id, data) {
    const l = this.lib();
    l[id] = { ...(l[id] || {}), ...data };
    write(K_LIB, l);
  },
  custom: () => read(K_CUSTOM, []),
  addCustom(song) { write(K_CUSTOM, [...this.custom().filter((s) => s.id !== song.id), song]); },
  removeCustom(id) {
    write(K_CUSTOM, this.custom().filter((s) => s.id !== id));
    const l = this.lib(); delete l[id]; write(K_LIB, l);
  },
  maestro: () => read(K_MAESTRO, null),
  setMaestro: (m) => write(K_MAESTRO, m),
  exportAll() {
    return { app: 'noubliez-pas-les-barres', version: 1, date: new Date().toISOString(), lib: this.lib(), custom: this.custom() };
  },
  importAll(obj) {
    if (!obj || typeof obj !== 'object' || !obj.lib) throw new Error('Fichier non reconnu');
    write(K_LIB, { ...this.lib(), ...obj.lib });
    const ids = new Set((obj.custom || []).map((s) => s.id));
    write(K_CUSTOM, [...this.custom().filter((s) => !ids.has(s.id)), ...(obj.custom || [])]);
  },
};

export function allSongs() {
  return [...CATALOGUE, ...store.custom()].map((s) => {
    const data = store.getSong(s.id);
    return { ...s, yt: data.yt || s.yt, data, ready: isReady(data) };
  });
}

export const readySongs = () => allSongs().filter((s) => s.ready);
