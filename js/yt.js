// Petit emballage autour de l'API IFrame YouTube.
let ready;
export function ytReady() {
  if (!ready) {
    ready = new Promise((res, rej) => {
      if (window.YT && window.YT.Player) return res();
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { prev && prev(); res(); };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = () => rej(new Error('YouTube injoignable'));
      document.head.appendChild(s);
    });
  }
  return ready;
}

export class YTPlayer {
  constructor(el, { controls = 0 } = {}) {
    this.el = el;
    this.noCaptions = !controls; // dans le jeu (pas dans l'éditeur)
    this.controls = controls;
    this.p = null;
    this.onError = null;
    this.onState = null;
  }
  async init() {
    await ytReady();
    await new Promise((res) => {
      this.p = new YT.Player(this.el, {
        width: '100%',
        height: '100%',
        playerVars: { origin: location.origin, enablejsapi: 1, cc_load_policy: 0, hl: 'fr', controls: this.controls, rel: 0, modestbranding: 1, playsinline: 1, iv_load_policy: 3, disablekb: this.controls ? 0 : 1, fs: 0 },
        events: {
          onReady: () => res(),
          onStateChange: (e) => {
            if (e.data === 1 && this.noCaptions) this.hideCaptions();
            this.onState && this.onState(e.data);
          },
          onError: (e) => this.onError && this.onError(e.data),
        },
      });
    });
    return this;
  }
  // Les sous-titres auto de YouTube donneraient les réponses : on les coupe pendant le jeu.
  hideCaptions() {
    try { this.p.unloadModule('captions'); } catch {}
    try { this.p.unloadModule('cc'); } catch {}
  }
  load(id, start = 0) { this.p.loadVideoById({ videoId: id, startSeconds: start }); }
  cue(id) { this.p.cueVideoById(id); }
  play() { this.p && this.p.playVideo(); }
  pause() { this.p && this.p.pauseVideo && this.p.pauseVideo(); }
  seek(t) { this.p.seekTo(t, true); }
  time() { return (this.p && this.p.getCurrentTime && this.p.getCurrentTime()) || 0; }
  duration() { return (this.p && this.p.getDuration && this.p.getDuration()) || 0; }
  playing() { return this.state() === 1; }
  state() { return this.p && this.p.getPlayerState ? this.p.getPlayerState() : -1; }
  setVolume(v) { this.p && this.p.setVolume && this.p.setVolume(v); }
  destroy() { try { this.p && this.p.destroy(); } catch {} }
}
