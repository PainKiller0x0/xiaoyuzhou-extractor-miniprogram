// components/poster-modal/poster-modal.js - 海报 2.5 Canvas 真图高清预览弹层组件
Component({
  properties: {
    posterMode: { type: String, value: 'quote' },
    posterModes: { type: Array, value: [] },
    posterTemplate: { type: String, value: 'clean' },
    posterTemplates: { type: Array, value: [] },
    previewUrl: { type: String, value: '' },
    previewWidthRpx: { type: Number, value: 436 },
    previewHeightRpx: { type: Number, value: 760 },
    isRendering: { type: Boolean, value: false },
    isSaving: { type: Boolean, value: false },
    previewError: { type: String, value: '' },
    showQrCode: { type: Boolean, value: true },
    safeAreaBottom: { type: Number, value: 0 }
  },

  methods: {
    preventClose() {},
    onCloseTap() {
      this.triggerEvent('close');
    },
    onSelectModeTap(e) {
      const mode = e.currentTarget.dataset.mode === 'card' ? 'card' : 'quote';
      this.triggerEvent('modechange', { mode });
    },
    onSelectTemplateTap(e) {
      const template = e.currentTarget.dataset.template;
      if (template) {
        this.triggerEvent('templatechange', { template });
      }
    },
    onRetryPreviewTap() {
      this.triggerEvent('retrypreview');
    },
    onToggleQrCodeTap() {
      this.triggerEvent('qrcodetoggle');
    },
    onPreviewTap() {
      this.triggerEvent('preview');
    },
    onSaveTap() {
      this.triggerEvent('save');
    }
  }
});
