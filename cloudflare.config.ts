export default {
  worker: {
    name: 'gesture-synth',
    compatibilityDate: '2026-06-01',
    workersDev: false,
    previewUrls: false,
    triggers: [
      { type: 'fetch', pattern: 'gesture_synth.gb10vip.com/*', zone: 'gb10vip.com' },
    ],
  },
};
