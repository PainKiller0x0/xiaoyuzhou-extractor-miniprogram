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
    audioActivated: { type: Boolean, value: false },
    audioPlaying: { type: Boolean, value: false },
    audioLoading: { type: Boolean, value: false },
    audioCurrentSec: { type: Number, value: 0 },
    audioDurationSec: { type: Number, value: 0 },
    audioCurrentText: { type: String, value: '00:00' },
    audioDurationText: { type: String, value: '--:--' },
    showNoteFormatMenu: { type: Boolean, value: false },
    noteExportFormat: { type: String, value: 'markdown' },
    safeAreaBottom: { type: Number, value: 0 }
  },

  methods: {
    preventBubble() {},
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
    onToggleAudioTap() {
      this.triggerEvent('toggleaudio');
    },
    onAudioSliderChanging(e) {
      this.triggerEvent('audiosliderchanging', { value: e.detail.value });
    },
    onAudioSliderChange(e) {
      this.triggerEvent('audiosliderchange', { value: e.detail.value });
    },
    onSeekChapterTap(e) {
      const time = e.currentTarget.dataset.time;
      if (time) this.triggerEvent('seekchapter', { time });
    },
    onCopyLinkTap() {
      this.triggerEvent('copylink');
    },
    onNoteLongPress() {
      // 防止长按松手后冒泡/连续触发短按复制
      this._suppressNextNoteTap = true;
      if (this._suppressTimer) clearTimeout(this._suppressTimer);
      this._suppressTimer = setTimeout(() => {
        this._suppressNextNoteTap = false;
      }, 600);
      this.triggerEvent('noteformatmenu');
    },
    onCopyMarkdownTap() {
      if (this._suppressNextNoteTap) {
        this._suppressNextNoteTap = false;
        if (this._suppressTimer) clearTimeout(this._suppressTimer);
        return;
      }
      this.triggerEvent('copynote');
    },
    onCloseNoteMenuTap() {
      this.triggerEvent('closenotemenu');
    },
    onSelectNoteFormatTap(e) {
      const format = e.currentTarget.dataset.format === 'flomo' ? 'flomo' : 'markdown';
      this.triggerEvent('selectnoteformat', { format });
    },
    onCopyAndNavTap() {
      this.triggerEvent('copyandnav');
    }
  }
});
