/* Cyber Empire - portal adapter. Poki is wired; everything no-ops when the SDK
   is absent (local file, GitHub Pages, ad blocker). */
(function () {
  var CE = (window.CE = window.CE || {});
  var playing = false;
  var P = (CE.Portal = {
    name: 'web', ads: false,
    init: function (done) {
      var finish = function () { done && done(); };
      if (window.PokiSDK && typeof window.PokiSDK.init === 'function') {
        this.name = 'poki'; this.ads = true;
        try {
          window.PokiSDK.init().then(function () { finish(); }).catch(function () { finish(); });
        } catch (e) { finish(); }
        return;
      }
      finish();
    },
    loadingFinished: function () {
      if (this.name === 'poki' && window.PokiSDK && window.PokiSDK.gameLoadingFinished) {
        try { window.PokiSDK.gameLoadingFinished(); } catch (e) {}
      }
    },
    gameplayStart: function () {
      if (playing) return;
      playing = true;
      if (this.name === 'poki' && window.PokiSDK && window.PokiSDK.gameplayStart) {
        try { window.PokiSDK.gameplayStart(); } catch (e) {}
      }
    },
    gameplayStop: function () {
      if (!playing) return;
      playing = false;
      if (this.name === 'poki' && window.PokiSDK && window.PokiSDK.gameplayStop) {
        try { window.PokiSDK.gameplayStop(); } catch (e) {}
      }
    },
    commercialBreak: function () {
      var self = this;
      this.gameplayStop();
      if (self.name === 'poki' && window.PokiSDK && window.PokiSDK.commercialBreak) {
        var wasMuted = CE.Audio.muted;
        try {
          return window.PokiSDK.commercialBreak(function () { CE.Audio.setMuted(true); }).then(function () {
            CE.Audio.setMuted(wasMuted);
          }).catch(function () { CE.Audio.setMuted(wasMuted); });
        } catch (e) { return Promise.resolve(); }
      }
      return Promise.resolve();
    }
  });
})();
