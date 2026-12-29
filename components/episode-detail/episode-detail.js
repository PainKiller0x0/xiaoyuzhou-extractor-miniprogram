// components/episode-detail/episode-detail.js - 播客详情底部弹层展示组件
Component({
  properties: {
    isShareLanding: { type: Boolean, value: false },
    isLoadingPage: { type: Boolean, value: false },
    pageError: { type: String, value: '' },
    sourceUrl: { type: String, value: '' },
    resultUrl: { type: String, value: '' },
    podcastCover: { type: String, value: '' },
    platformLabel: { type: String, value: '播客' },
    podcastTitle: { type: String, value: '' },
    starred: { type: Boolean, value: false },
    isLoadingHighlights: { type: Boolean, value: false },
    highlightReady: { type: Boolean, value: false },
    highlightError: { type: String, value: '' },
    highlightQuote: { type: String, value: '' },
    highlightSummary: { type: String, value: '' },
    highlightTags: { type: Array, value: [] },
    highlightTagsText: { type: String, value: '' },
    isEditingHighlights: { type: Boolean, value: false },
    shownote: { type: String, value: '' },
    shownotePreview: { type: String, value: '' },
    shownoteChapters: { type: Array, value: [] },
    shownoteChaptersPreview: { type: Array, value: [] },
    shownoteHasChapters: { type: Boolean, value: false },
    shownoteCanExpand: { type: Boolean, value: false },
    shownoteExpanded: { type: Boolean, value: false },
    safeAreaBottom: { type: Number, value: 0 }
  },

  methods: {
    onCloseTap() {
      this.triggerEvent('close');
    },
    onGoHomeTap() {
      this.triggerEvent('gohome');
    },
    onRetryPageTap() {
      this.triggerEvent('retrypage');
    },
    onFeedbackTap() {
      this.triggerEvent('feedback');
    },
    onToggleStarTap() {
      this.triggerEvent('togglestar');
    },
    onRetryHighlightsTap() {
      this.triggerEvent('retryhighlights');
    },
    onShowPosterTap() {
      this.triggerEvent('openposter');
    },
    onToggleEditTap() {
      this.triggerEvent('toggleedit');
    },
    onQuoteInput(e) {
      this.triggerEvent('quoteinput', { value: e.detail.value });
    },
    onSummaryInput(e) {
      this.triggerEvent('summaryinput', { value: e.detail.value });
    },
    onTagsInput(e) {
      this.triggerEvent('tagsinput', { value: e.detail.value });
    },
    onToggleShownoteTap() {
      this.triggerEvent('toggleshownote');
    },
    onCopyTimelineTap() {
      this.triggerEvent('copytimeline');
    },
    onCopyLinkTap() {
      this.triggerEvent('copylink');
    },
    onCopyMarkdownTap() {
      this.triggerEvent('copynote');
    },
    onCopyAndNavTap() {
      this.triggerEvent('copyandnav');
    }
  }
});
