// pages/index/index.js - v0.8.2 极简首页 + 同页底部秒弹详情 + 迷你试听条 + 笔记双模式 + Canvas 真图高清海报
const {
  API_BASE,
  CLIENT_VERSION,
  TONGYI_ARTICLE_URL,
  cleanPodcastTitle,
  getPlatformInfo,
  extractEpisodeUrl,
  formatAudioTime,
  parseTimestampToSeconds,
  buildShownoteState,
  getSafeAreaMetricsSync,
  parseTagsText
} = require('../../utils/podcast');
const {
  getHistoryList,
  saveHistoryItem,
  isItemStarred,
  toggleHistoryStar,
  removeHistoryItem,
  clearHistory,
  getCachedExtractResult,
  setCachedExtractResult
} = require('../../utils/storage');
const { buildMarkdownNote, buildFlomoNote } = require('../../utils/export');
const {
  POSTER_TEMPLATES,
  POSTER_MODES,
  drawPosterToTempFile,
  savePosterToAlbum
} = require('../../utils/poster');

const POSTER_PREVIEW_MAX_W = 460;
const POSTER_PREVIEW_MAX_H = 740;
const AUDIO_RATES = [1, 1.25, 1.5, 2];
const NOTE_FORMAT_KEY = 'zxy_note_export_format';

Page({
  data: {
    // 首页状态
    inputValue: '',
    lastInputValue: '',
    isLoading: false,
    statusMessage: '',
    errorType: '',
    platformLabel: '',
    safeAreaBottom: 0,
    containerPaddingBottom: 240,
    showPasteButton: true,
    historyList: [],
    starredCount: 0,
    displayedHistory: [],
    historyTab: 'all',
    historyKeyword: '',
    showHistoryPopup: false,

    // 同页详情弹层状态
    showResultSheet: false,
    isShareLanding: false,
    isLoadingDetail: false,
    pageError: '',
    pageErrorCode: '',
    sourceUrl: '',
    resultUrl: '',
    podcastTitle: '',
    podcastCover: '',
    podcastName: '',
    detailPlatform: '',
    detailPlatformLabel: '播客',
    detailStarred: false,
    shownote: '',
    shownotePreview: '',
    shownoteChapters: [],
    shownoteChaptersPreview: [],
    shownoteHasChapters: false,
    shownoteCanExpand: false,
    shownoteExpanded: false,
    highlightQuote: '',
    highlightSummary: '',
    highlightTags: [],
    highlightTagsText: '',
    highlightReady: false,
    highlightError: '',
    isLoadingHighlights: false,
    isEditingHighlights: false,

    // 海报 2.6 真图预览弹层状态
    showPosterPanel: false,
    posterTemplate: 'clean',
    posterTemplates: POSTER_TEMPLATES,
    posterMode: 'quote',
    posterModes: POSTER_MODES,
    posterShowQrCode: true,
    posterPreviewUrl: '',
    posterPreviewWidthRpx: 436,
    posterPreviewHeightRpx: 740,
    isRenderingPosterPreview: false,
    isSavingPoster: false,
    posterPreviewError: '',

    // 迷你试听条状态（直连源站 CDN，不走服务器流量）
    audioActivated: false,
    audioPlaying: false,
    audioLoading: false,
    audioCurrentSec: 0,
    audioDurationSec: 0,
    audioCurrentText: '00:00',
    audioDurationText: '--:--',
    audioRate: 1,
    audioRateLabel: '1x'
  },

  onLoad(options = {}) {
    // 实例级状态（不参与视图渲染）
    this._detailSessionId = 0;
    this._posterCache = {};
    this._posterRenderSeq = 0;
    this._audioCtx = null;
    this._audioSrc = '';
    this._isDraggingSlider = false;
    this._pendingSeekSec = null;
    this._lastReportedSec = -1;
    this._lastReportedDur = -1;

    // 同步读取安全区与历史记录，避免首帧闪跳
    const metrics = getSafeAreaMetricsSync(80);
    const list = getHistoryList();
    const starredCount = list.filter((item) => item.starred).length;
    this.setData({
      safeAreaBottom: metrics.safeAreaBottom,
      containerPaddingBottom: metrics.containerPaddingBottom,
      historyList: list,
      starredCount,
      displayedHistory: list
    });

    // 兼容带参分享卡片直接落地首页并秒弹对应单集详情
    if (options && options.url) {
      let decodedUrl = '';
      try {
        decodedUrl = decodeURIComponent(options.url);
      } catch (e) {
        decodedUrl = options.url;
      }
      const normalizedUrl = extractEpisodeUrl(decodedUrl) || decodedUrl;
      if (normalizedUrl) {
        this.openResultBySourceUrl(normalizedUrl, { isShareLanding: true });
      }
    }
  },

  onShow() {
    const shouldShowPaste = !this.data.isLoading && !this.data.inputValue.trim();
    const patch = { showPasteButton: shouldShowPaste };
    const list = getHistoryList();
    const starredCount = list.filter((item) => item.starred).length;
    patch.historyList = list;
    patch.starredCount = starredCount;
    patch.displayedHistory = this.filterHistoryList(list, this.data.historyTab, this.data.historyKeyword);
    const detailKey = this.data.sourceUrl || this.data.resultUrl;
    if (this.data.showResultSheet && detailKey) {
      patch.detailStarred = isItemStarred(detailKey);
    }
    this.setData(patch);
  },

  onUnload() {
    this.destroyAudioContext();
  },

  filterHistoryList(list, tab, keyword) {
    const base = tab === 'starred' ? list.filter((item) => item.starred) : list;
    const kw = String(keyword || '').trim().toLowerCase();
    if (!kw) return base;
    return base.filter((item) => {
      const haystack = `${item.title || ''} ${item.podcastName || ''} ${item.platformLabel || ''}`.toLowerCase();
      return haystack.includes(kw);
    });
  },

  refreshHistoryState(nextList) {
    const list = Array.isArray(nextList) ? nextList : getHistoryList();
    const starredCount = list.filter((item) => item.starred).length;
    const displayedHistory = this.filterHistoryList(list, this.data.historyTab, this.data.historyKeyword);

    this.setData({
      historyList: list,
      starredCount,
      displayedHistory
    });
  },

  buildHistoryPatch(nextList) {
    const list = Array.isArray(nextList) ? nextList : getHistoryList();
    return {
      historyList: list,
      starredCount: list.filter((item) => item.starred).length,
      displayedHistory: this.filterHistoryList(list, this.data.historyTab, this.data.historyKeyword)
    };
  },

  // --- 首页输入与提取 ---
  onInput(e) {
    const value = e.detail.value;
    this.setData({
      inputValue: value,
      showPasteButton: !value.trim(),
      statusMessage: '',
      errorType: ''
    });
  },

  onClearInputTap() {
    this.setData({
      inputValue: '',
      showPasteButton: true,
      statusMessage: '',
      errorType: ''
    });
  },

  onPasteLinkTap() {
    wx.getClipboardData({
      success: (res) => {
        const clipboardData = (res.data || '').trim();
        if (!clipboardData) {
          wx.showToast({ title: '剪贴板没有内容', icon: 'none' });
          return;
        }
        const extractedUrl = extractEpisodeUrl(clipboardData);
        if (extractedUrl) {
          // 识别到合法三平台单集链接后自动直提，省去用户再次点击提取
          this.setData({
            inputValue: extractedUrl,
            showPasteButton: false,
            statusMessage: '',
            errorType: ''
          }, () => {
            this.onExtractTap();
          });
          return;
        }
        this.setData({
          inputValue: clipboardData,
          showPasteButton: false,
          statusMessage: '',
          errorType: ''
        }, () => {
          wx.showToast({ title: '已粘贴，未识别到播客链接', icon: 'none', duration: 1300 });
        });
      },
      fail: () => {
        wx.showToast({ title: '无法获取剪贴板内容', icon: 'none' });
      }
    });
  },

  onExtractTap() {
    const rawInput = this.data.inputValue.trim();
    const urlToExtract = extractEpisodeUrl(rawInput);
    if (!urlToExtract) {
      this.setData({
        statusMessage: '链接格式不正确，请输入有效的小宇宙、喜马拉雅或 Apple 播客单集链接。',
        errorType: 'INVALID_LINK'
      });
      return;
    }

    const platformInfo = getPlatformInfo(urlToExtract);
    const starred = isItemStarred(urlToExtract);
    const cachedResult = getCachedExtractResult(urlToExtract, { ignoreTtl: starred });
    if (cachedResult && cachedResult.m4aUrl) {
      // 命中本地缓存时，单次 setData 同时清空输入框、置顶历史并秒弹底部详情
      const nextList = saveHistoryItem({
        title: cleanPodcastTitle(cachedResult.title),
        url: cachedResult.m4aUrl,
        sourceUrl: urlToExtract,
        cover: cachedResult.cover,
        podcastName: cachedResult.podcastName,
        platform: cachedResult.platform || platformInfo.platform,
        platformLabel: cachedResult.platformLabel || platformInfo.platformLabel
      });
      this.openCachedDetail(cachedResult, urlToExtract, platformInfo, starred, Object.assign({
        inputValue: '',
        showPasteButton: true,
        statusMessage: '',
        errorType: '',
        showHistoryPopup: false,
        isShareLanding: false
      }, this.buildHistoryPatch(nextList)));
      return;
    }

    this.setData({
      inputValue: urlToExtract,
      lastInputValue: urlToExtract,
      isLoading: true,
      statusMessage: `正在分析${platformInfo.platformLabel}链接，请稍候...`,
      errorType: '',
      showPasteButton: false,
      platformLabel: platformInfo.platformLabel
    });

    wx.request({
      url: `${API_BASE}/api/extractM4a`,
      method: 'POST',
      data: { episodeUrl: urlToExtract },
      header: { 'content-type': 'application/json' },
      success: (res) => {
        const { success, m4aUrl, title, error, errorCode, cover, shownote, podcastName, platform } = res.data || {};
        if (!success || !m4aUrl) {
          this.setData({
            statusMessage: error || '发生未知错误，请稍后重试。',
            errorType: errorCode || 'UNKNOWN_ERROR'
          });
          wx.showToast({ title: '提取失败', icon: 'error', duration: 1800 });
          return;
        }

        const resolvedPlatform = platform || platformInfo.platform;
        const resolvedInfo = getPlatformInfo(resolvedPlatform || urlToExtract);
        const resolvedLabel = resolvedInfo.platformLabel || platformInfo.platformLabel;
        const cleanTitle = cleanPodcastTitle(title);

        const cacheData = {
          m4aUrl,
          title: cleanTitle,
          cover: cover || '',
          shownote: shownote || '',
          podcastName: podcastName || '',
          platform: resolvedPlatform,
          platformLabel: resolvedLabel,
          highlightReady: false,
          highlightQuote: '',
          highlightSummary: '',
          highlightTags: []
        };
        setCachedExtractResult(urlToExtract, cacheData);

        const nextList = saveHistoryItem({
          title: cleanTitle,
          url: m4aUrl,
          sourceUrl: urlToExtract,
          cover: cover || '',
          podcastName: podcastName || '',
          platform: resolvedPlatform,
          platformLabel: resolvedLabel
        });

        this.openCachedDetail(cacheData, urlToExtract, platformInfo, isItemStarred(urlToExtract), Object.assign({
          inputValue: '',
          showPasteButton: true,
          statusMessage: '',
          errorType: '',
          showHistoryPopup: false,
          isShareLanding: false
        }, this.buildHistoryPatch(nextList)));
      },
      fail: () => {
        this.setData({
          statusMessage: '服务连接失败，请检查网络或稍后再试。',
          errorType: 'NETWORK_ERROR'
        });
        wx.showToast({ title: '请求失败', icon: 'error', duration: 1800 });
      },
      complete: () => {
        this.setData({ isLoading: false });
      }
    });
  },

  onRetryTap() {
    if (!this.data.lastInputValue) return;
    this.setData({
      inputValue: this.data.lastInputValue,
      statusMessage: '',
      errorType: ''
    }, () => this.onExtractTap());
  },

  onResetErrorTap() {
    this.setData({
      inputValue: '',
      statusMessage: '',
      errorType: '',
      showPasteButton: true
    });
  },

  onFeedbackTap() {
    const preset = [
      '【自动带入】提取失败，请帮忙查看。',
      `平台：${this.data.platformLabel || '未知'}`,
      `输入：${this.data.inputValue || this.data.lastInputValue || '无'}`,
      `错误类型：${this.data.errorType || '无'}`,
      `错误提示：${this.data.statusMessage || '无'}`
    ].join('\n');
    wx.navigateTo({
      url: `/pages/feedback/feedback?preset=${encodeURIComponent(preset)}`
    });
  },

  // --- 同页详情弹层核心调度 ---
  resetPosterState() {
    this._posterCache = {};
    this._posterRenderSeq += 1;
    return {
      showPosterPanel: false,
      posterShowQrCode: true,
      posterPreviewUrl: '',
      posterPreviewWidthRpx: 436,
      posterPreviewHeightRpx: 740,
      isRenderingPosterPreview: false,
      isSavingPoster: false,
      posterPreviewError: ''
    };
  },

  openCachedDetail(cached, sourceUrl, platformInfo, starred, extraPatch = {}) {
    this.stopAndResetAudio();
    const sessionId = ++this._detailSessionId;
    const resolvedInfo = getPlatformInfo(cached.platform || sourceUrl);
    const cleanTitle = cleanPodcastTitle(cached.title);
    const tags = Array.isArray(cached.highlightTags) ? cached.highlightTags : [];
    const shownoteState = buildShownoteState(cached.shownote || '');

    // 单次 setData 完成详情数据填充与底部弹层弹出
    this.setData(Object.assign(
      {},
      this.resetPosterState(),
      extraPatch,
      shownoteState,
      {
        showResultSheet: true,
        isLoadingDetail: false,
        pageError: '',
        pageErrorCode: '',
        sourceUrl,
        resultUrl: cached.m4aUrl,
        podcastTitle: cleanTitle,
        podcastCover: cached.cover || '',
        podcastName: cached.podcastName || '',
        detailPlatform: cached.platform || resolvedInfo.platform || platformInfo.platform,
        detailPlatformLabel: cached.platformLabel || resolvedInfo.platformLabel || platformInfo.platformLabel,
        detailStarred: Boolean(starred),
        highlightReady: Boolean(cached.highlightReady),
        highlightError: '',
        highlightQuote: cached.highlightQuote || '',
        highlightSummary: cached.highlightSummary || '',
        highlightTags: tags,
        highlightTagsText: tags.join('，'),
        isLoadingHighlights: false,
        isEditingHighlights: false
      }
    ), () => {
      if (!cached.highlightReady && shownoteState.shownote) {
        this.getHighlights(cleanTitle, shownoteState.shownote, sessionId);
      }
    });
  },

  openResultBySourceUrl(sourceUrl, options = {}) {
    const platformInfo = getPlatformInfo(sourceUrl);
    const starred = isItemStarred(sourceUrl);
    const cached = getCachedExtractResult(sourceUrl, { ignoreTtl: starred });
    const extraPatch = Object.assign({
      showHistoryPopup: false,
      isShareLanding: Boolean(options.isShareLanding)
    }, options.extraPatch || {});

    if (cached && cached.m4aUrl) {
      this.openCachedDetail(cached, sourceUrl, platformInfo, starred, extraPatch);
      return;
    }

    this.stopAndResetAudio();
    const sessionId = ++this._detailSessionId;
    this.setData(Object.assign(
      {},
      this.resetPosterState(),
      extraPatch,
      buildShownoteState(''),
      {
        showResultSheet: true,
        isLoadingDetail: true,
        pageError: '',
        pageErrorCode: '',
        sourceUrl,
        resultUrl: '',
        podcastTitle: '',
        podcastCover: '',
        podcastName: '',
        detailPlatform: platformInfo.platform,
        detailPlatformLabel: platformInfo.platformLabel,
        detailStarred: starred,
        highlightReady: false,
        highlightError: '',
        highlightQuote: '',
        highlightSummary: '',
        highlightTags: [],
        highlightTagsText: '',
        isLoadingHighlights: false,
        isEditingHighlights: false
      }
    ));
    this.fetchEpisodeFromServer(sourceUrl, platformInfo, sessionId);
  },

  fetchEpisodeFromServer(sourceUrl, platformInfo, sessionId) {
    wx.request({
      url: `${API_BASE}/api/extractM4a`,
      method: 'POST',
      data: { episodeUrl: sourceUrl },
      header: { 'content-type': 'application/json' },
      success: (res) => {
        if (sessionId !== this._detailSessionId) return;
        const { success, m4aUrl, title, error, errorCode, cover, shownote, podcastName, platform } = res.data || {};
        if (!success || !m4aUrl) {
          this.setData({
            pageError: error || '解析失败，请稍后重试。',
            pageErrorCode: errorCode || 'PARSE_FAILED'
          });
          return;
        }

        const resolvedPlatform = platform || platformInfo.platform;
        const resolvedInfo = getPlatformInfo(resolvedPlatform || sourceUrl);
        const resolvedLabel = resolvedInfo.platformLabel || platformInfo.platformLabel;
        const cleanTitle = cleanPodcastTitle(title);
        const shownoteState = buildShownoteState(shownote || '');

        this.setData(Object.assign({
          resultUrl: m4aUrl,
          podcastTitle: cleanTitle,
          podcastCover: cover || '',
          podcastName: podcastName || '',
          detailPlatform: resolvedPlatform,
          detailPlatformLabel: resolvedLabel,
          highlightReady: false,
          highlightError: ''
        }, shownoteState), () => {
          this.persistDetailCache();
          const nextList = saveHistoryItem({
            title: cleanTitle,
            url: m4aUrl,
            sourceUrl,
            cover: cover || '',
            podcastName: podcastName || '',
            platform: resolvedPlatform,
            platformLabel: resolvedLabel
          });
          this.refreshHistoryState(nextList);
          this.setData({ detailStarred: isItemStarred(sourceUrl) });

          if (shownoteState.shownote) {
            this.getHighlights(cleanTitle, shownoteState.shownote, sessionId);
          }
        });
      },
      fail: () => {
        if (sessionId !== this._detailSessionId) return;
        this.setData({
          pageError: '服务连接失败，请检查网络后重试。',
          pageErrorCode: 'NETWORK_ERROR'
        });
      },
      complete: () => {
        if (sessionId !== this._detailSessionId) return;
        this.setData({ isLoadingDetail: false });
      }
    });
  },

  getHighlights(title, shownote, sessionId) {
    this.setData({
      isLoadingHighlights: true,
      highlightError: ''
    });

    wx.request({
      url: `${API_BASE}/api/getHighlights`,
      method: 'POST',
      data: { title, shownote, version: CLIENT_VERSION },
      header: { 'content-type': 'application/json' },
      success: (res) => {
        if (sessionId !== this._detailSessionId) return;
        const { success, highlights } = res.data || {};
        if (success && highlights && (highlights.quote || highlights.summary)) {
          const tags = Array.isArray(highlights.tags) ? highlights.tags : [];
          // 新高光到来时重置海报缓存，避免展示旧内容
          this._posterCache = {};
          this.setData({
            highlightQuote: highlights.quote || '',
            highlightSummary: highlights.summary || '',
            highlightTags: tags,
            highlightTagsText: tags.join('，'),
            highlightReady: true,
            highlightError: '',
            isEditingHighlights: false
          }, () => {
            this.persistDetailCache();
          });
        } else {
          // AI 亮点失败不阻断底部音频与笔记操作栏
          this.setData({
            highlightError: '亮点卡片生成失败，可点击重试'
          });
        }
      },
      fail: () => {
        if (sessionId !== this._detailSessionId) return;
        this.setData({
          highlightError: '亮点卡片服务连接失败，可点击重试'
        });
      },
      complete: () => {
        if (sessionId !== this._detailSessionId) return;
        this.setData({ isLoadingHighlights: false });
      }
    });
  },

  persistDetailCache() {
    if (!this.data.sourceUrl || !this.data.resultUrl) return;
    setCachedExtractResult(this.data.sourceUrl, {
      m4aUrl: this.data.resultUrl,
      title: this.data.podcastTitle,
      cover: this.data.podcastCover,
      shownote: this.data.shownote,
      podcastName: this.data.podcastName,
      platform: this.data.detailPlatform,
      platformLabel: this.data.detailPlatformLabel,
      highlightReady: this.data.highlightReady,
      highlightQuote: this.data.highlightQuote,
      highlightSummary: this.data.highlightSummary,
      highlightTags: this.data.highlightTags || []
    });
  },

  onCloseResultSheet() {
    this.stopAndResetAudio();
    this.setData({
      showResultSheet: false,
      showPosterPanel: false
    });
  },

  onResultSheetAfterLeave() {
    // 兼容用户侧滑/返回键关闭弹层，统一停止试听并作废过期请求
    this.stopAndResetAudio();
    this._detailSessionId += 1;
    this._posterRenderSeq += 1;
    if (this.data.showResultSheet || this.data.showPosterPanel || this.data.isShareLanding) {
      this.setData({
        showResultSheet: false,
        showPosterPanel: false,
        isShareLanding: false,
        isRenderingPosterPreview: false
      });
    }
  },

  onRetryDetailTap() {
    if (!this.data.sourceUrl) return;
    const sessionId = ++this._detailSessionId;
    this.setData({
      isLoadingDetail: true,
      pageError: '',
      pageErrorCode: '',
      highlightReady: false,
      highlightError: ''
    });
    this.fetchEpisodeFromServer(this.data.sourceUrl, getPlatformInfo(this.data.sourceUrl), sessionId);
  },

  onRetryHighlightsTap() {
    if (this.data.shownote && !this.data.isLoadingHighlights) {
      this.getHighlights(this.data.podcastTitle, this.data.shownote, this._detailSessionId);
    }
  },

  onDetailFeedbackTap() {
    const preset = [
      '【自动带入】播客解析失败，请帮忙查看。',
      `平台：${this.data.detailPlatformLabel || '未知'}`,
      `链接：${this.data.sourceUrl || '无'}`,
      `错误类型：${this.data.pageErrorCode || '无'}`,
      `错误提示：${this.data.pageError || '无'}`
    ].join('\n');
    wx.navigateTo({ url: `/pages/feedback/feedback?preset=${encodeURIComponent(preset)}` });
  },

  onToggleDetailStar() {
    const key = this.data.sourceUrl || this.data.resultUrl;
    if (!key) return;
    // keepExistingTime 保留原始提取时间，防止收藏操作把时间戳清空
    saveHistoryItem({
      title: this.data.podcastTitle,
      url: this.data.resultUrl,
      sourceUrl: this.data.sourceUrl,
      cover: this.data.podcastCover,
      podcastName: this.data.podcastName,
      platform: this.data.detailPlatform,
      platformLabel: this.data.detailPlatformLabel
    }, { keepExistingTime: true });
    const { list, starred } = toggleHistoryStar(key);
    this.setData(Object.assign({ detailStarred: starred }, this.buildHistoryPatch(list)));
    this.persistDetailCache();
    wx.showToast({ title: starred ? '已加入收藏' : '已取消收藏', icon: 'none', duration: 1000 });
  },

  onToggleShownote() {
    this.setData({ shownoteExpanded: !this.data.shownoteExpanded });
  },

  onCopyTimeline() {
    const chapters = this.data.shownoteChapters || [];
    if (chapters.length === 0) return;
    const title = this.data.podcastTitle ? `《${this.data.podcastTitle}》时间轴大纲` : '播客时间轴大纲';
    const text = [title, ...chapters.map((item) => `${item.time} ${item.text}`)].join('\n');
    wx.setClipboardData({
      data: text,
      success: () => wx.showToast({ title: '已复制时间轴', icon: 'success', duration: 1400 })
    });
  },

  // --- 本期高光在线编辑 ---
  onToggleHighlightEdit() {
    if (this.data.isEditingHighlights) {
      const tags = parseTagsText(this.data.highlightTagsText);
      // 编辑完成后清空当前海报缓存，确保重新绘制最新文案
      this._posterCache = {};
      this.setData({
        highlightTags: tags,
        highlightTagsText: tags.join('，'),
        highlightReady: true,
        isEditingHighlights: false,
        posterPreviewUrl: ''
      }, () => {
        this.persistDetailCache();
      });
    } else {
      this.setData({
        highlightTagsText: (this.data.highlightTags || []).join('，'),
        isEditingHighlights: true
      });
    }
  },

  onHighlightQuoteInput(e) {
    this.setData({ highlightQuote: e.detail.value });
  },

  onHighlightSummaryInput(e) {
    this.setData({ highlightSummary: e.detail.value });
  },

  onHighlightTagsInput(e) {
    const value = e.detail.value;
    this.setData({
      highlightTagsText: value,
      highlightTags: parseTagsText(value)
    });
  },

  // --- 迷你试听条引擎（基于 BackgroundAudioManager 流式播放，支持长播客与拖动定位） ---
  ensureAudioContext() {
    if (this._audioCtx && this._audioBound) return this._audioCtx;
    const bam = wx.getBackgroundAudioManager();
    this._audioCtx = bam;
    if (this._audioBound) return bam;
    this._audioBound = true;

    const isActive = () => Boolean(this._audioSrc && this.data.audioActivated);

    const syncDurationPatch = (patch) => {
      if (bam.duration > 0) {
        const dur = Math.floor(bam.duration);
        if (dur !== this._lastReportedDur) {
          this._lastReportedDur = dur;
          patch.audioDurationSec = dur;
          patch.audioDurationText = formatAudioTime(dur);
        }
      }
      return patch;
    };

    const consumePendingSeek = () => {
      if (typeof this._pendingSeekSec !== 'number') return;
      const seekTarget = this._pendingSeekSec;
      this._pendingSeekSec = null;
      if (Math.abs((bam.currentTime || 0) - seekTarget) > 3) {
        try {
          bam.seek(seekTarget);
        } catch (e) {}
      }
    };

    bam.onWaiting(() => {
      if (!isActive()) return;
      this.setData({ audioLoading: true });
    });

    bam.onCanplay(() => {
      if (!isActive()) return;
      const patch = syncDurationPatch({ audioLoading: false });
      this.setData(patch);
      consumePendingSeek();
    });

    bam.onPlay(() => {
      if (!isActive()) return;
      try {
        // 防止切源或首次起播时倍速复位
        bam.playbackRate = this.data.audioRate || 1;
      } catch (e) {}
      consumePendingSeek();
      const patch = syncDurationPatch({ audioPlaying: true, audioLoading: false });
      this.setData(patch);
    });

    bam.onPause(() => {
      if (!isActive()) return;
      this.setData({ audioPlaying: false, audioLoading: false });
    });

    bam.onStop(() => {
      if (!isActive()) return;
      this.setData({ audioPlaying: false, audioLoading: false });
    });

    bam.onEnded(() => {
      if (!isActive()) return;
      this._lastReportedSec = 0;
      this.setData({
        audioPlaying: false,
        audioLoading: false,
        audioCurrentSec: 0,
        audioCurrentText: '00:00'
      });
    });

    bam.onTimeUpdate(() => {
      if (!isActive() || this._isDraggingSlider) return;
      const cur = Math.floor(bam.currentTime || 0);
      const dur = bam.duration > 0 ? Math.floor(bam.duration) : 0;
      // 按秒节流，避免高频 setData 占用渲染线程
      if (cur === this._lastReportedSec && dur === this._lastReportedDur) return;
      const patch = {};
      if (cur !== this._lastReportedSec) {
        this._lastReportedSec = cur;
        patch.audioCurrentSec = cur;
        patch.audioCurrentText = formatAudioTime(cur);
      }
      if (dur > 0 && dur !== this._lastReportedDur) {
        this._lastReportedDur = dur;
        patch.audioDurationSec = dur;
        patch.audioDurationText = formatAudioTime(dur);
      }
      if (Object.keys(patch).length > 0) {
        this.setData(patch);
      }
    });

    bam.onError((err) => {
      if (!isActive()) return;
      console.warn('[试听播放器] 音频播放异常', err);
      this._pendingSeekSec = null;
      this.setData({ audioPlaying: false, audioLoading: false });
      wx.showToast({ title: '音频加载失败', icon: 'none', duration: 1500 });
    });

    return bam;
  },

  startBackgroundAudio(src, startSec = 0) {
    const bam = this.ensureAudioContext();
    this._audioSrc = src;
    this._lastReportedSec = startSec > 0 ? startSec : -1;
    this._lastReportedDur = -1;
    this._pendingSeekSec = startSec > 0 ? startSec : null;

    // 必须先设置元数据再赋值 src，赋值 src 会自动开始流式播放
    bam.title = this.data.podcastTitle || '播客试听';
    bam.epname = this.data.podcastName || this.data.detailPlatformLabel || '摘星译';
    bam.singer = this.data.detailPlatformLabel || '摘星译';
    if (this.data.podcastCover) {
      bam.coverImgUrl = this.data.podcastCover;
    }
    try {
      bam.startTime = startSec > 0 ? startSec : 0;
    } catch (e) {}
    try {
      bam.playbackRate = this.data.audioRate || 1;
    } catch (e) {}
    bam.src = src;
  },

  stopAndResetAudio() {
    this._pendingSeekSec = null;
    this._isDraggingSlider = false;
    this._lastReportedSec = -1;
    this._lastReportedDur = -1;
    const hadSrc = Boolean(this._audioSrc);
    this._audioSrc = '';
    if (this._audioCtx && hadSrc) {
      try {
        this._audioCtx.stop();
      } catch (e) {}
    }
    if (this.data.audioActivated || this.data.audioPlaying || this.data.audioLoading) {
      this.setData({
        audioActivated: false,
        audioPlaying: false,
        audioLoading: false,
        audioCurrentSec: 0,
        audioDurationSec: 0,
        audioCurrentText: '00:00',
        audioDurationText: '--:--',
        audioRate: 1,
        audioRateLabel: '1x'
      });
    }
  },

  destroyAudioContext() {
    // BackgroundAudioManager 为全局单例，无需调用 destroy()
    this.stopAndResetAudio();
  },

  onToggleAudio() {
    const src = this.data.resultUrl;
    if (!src) {
      wx.showToast({ title: '暂无可试听音频', icon: 'none' });
      return;
    }
    const bam = this.ensureAudioContext();
    if (this._audioSrc === src && this.data.audioActivated) {
      if (this.data.audioPlaying) {
        bam.pause();
      } else {
        bam.play();
      }
      return;
    }

    this.setData({
      audioActivated: true,
      audioLoading: true,
      audioPlaying: false,
      audioCurrentSec: 0,
      audioDurationSec: 0,
      audioCurrentText: '00:00',
      audioDurationText: '--:--'
    });
    this.startBackgroundAudio(src, 0);
  },

  onAudioSliderChanging(e) {
    this._isDraggingSlider = true;
    const sec = Math.max(0, Math.floor((e.detail && e.detail.value) || 0));
    this.setData({
      audioCurrentSec: sec,
      audioCurrentText: formatAudioTime(sec)
    });
  },

  onAudioSliderChange(e) {
    this._isDraggingSlider = false;
    const sec = Math.max(0, Math.floor((e.detail && e.detail.value) || 0));
    this._lastReportedSec = sec;
    this.setData({
      audioCurrentSec: sec,
      audioCurrentText: formatAudioTime(sec)
    });
    if (!this._audioCtx || !this._audioSrc) return;
    try {
      this._audioCtx.seek(sec);
    } catch (err) {
      this._pendingSeekSec = sec;
    }
  },

  onCycleAudioRate() {
    const current = this.data.audioRate || 1;
    const idx = AUDIO_RATES.indexOf(current);
    const nextRate = AUDIO_RATES[(idx + 1) % AUDIO_RATES.length];
    const nextLabel = `${nextRate}x`;
    this.setData({ audioRate: nextRate, audioRateLabel: nextLabel });
    if (this._audioCtx) {
      try {
        this._audioCtx.playbackRate = nextRate;
      } catch (e) {}
    }
    wx.showToast({ title: `倍速 ${nextLabel}`, icon: 'none', duration: 900 });
  },

  onSeekChapter(e) {
    const timeStr = e.detail && e.detail.time;
    const sec = parseTimestampToSeconds(timeStr);
    if (sec === null) return;
    const src = this.data.resultUrl;
    if (!src) return;

    const bam = this.ensureAudioContext();
    this._lastReportedSec = sec;
    const isSameSrc = this._audioSrc === src && this.data.audioActivated;
    this.setData({
      audioActivated: true,
      audioCurrentSec: sec,
      audioCurrentText: formatAudioTime(sec),
      audioLoading: !isSameSrc
    });

    if (!isSameSrc) {
      this.startBackgroundAudio(src, sec);
    } else {
      try {
        bam.seek(sec);
      } catch (err) {
        this._pendingSeekSec = sec;
      }
      if (!this.data.audioPlaying) {
        bam.play();
      }
    }
    wx.showToast({ title: `跳至 ${timeStr}`, icon: 'none', duration: 1000 });
  },

  // --- 多出口操作栏（笔记支持短按直出 + 长按切换 Markdown / Flomo 并记忆偏好） ---
  getNoteExportFormat() {
    try {
      const saved = wx.getStorageSync(NOTE_FORMAT_KEY);
      return saved === 'flomo' ? 'flomo' : 'markdown';
    } catch (e) {
      return 'markdown';
    }
  },

  copyNoteByFormat(format) {
    const payload = {
      title: this.data.podcastTitle,
      platformLabel: this.data.detailPlatformLabel,
      podcastName: this.data.podcastName,
      sourceUrl: this.data.sourceUrl,
      resultUrl: this.data.resultUrl,
      highlightQuote: this.data.highlightQuote,
      highlightSummary: this.data.highlightSummary,
      highlightTags: this.data.highlightTags,
      shownote: this.data.shownote
    };
    const isFlomo = format === 'flomo';
    const text = isFlomo ? buildFlomoNote(payload) : buildMarkdownNote(payload);
    wx.setClipboardData({
      data: text,
      success: () => wx.showToast({
        title: isFlomo ? '已复制精简卡' : '已复制笔记',
        icon: 'success',
        duration: 1400
      })
    });
  },

  onCopyLinkOnly() {
    if (!this.data.resultUrl) return;
    wx.setClipboardData({
      data: this.data.resultUrl,
      success: () => wx.showToast({ title: '已复制音频直链', icon: 'success', duration: 1400 })
    });
  },

  onCopyMarkdownNote() {
    this.copyNoteByFormat(this.getNoteExportFormat());
  },

  onNoteFormatMenu() {
    wx.showActionSheet({
      itemList: [
        '完整 Markdown（Obsidian / Notion）',
        '精简卡片（Flomo / 备忘录）'
      ],
      success: (res) => {
        const format = res.tapIndex === 1 ? 'flomo' : 'markdown';
        try {
          wx.setStorageSync(NOTE_FORMAT_KEY, format);
        } catch (e) {}
        this.copyNoteByFormat(format);
      }
    });
  },

  onCopyAndNavigateTap() {
    if (!this.data.resultUrl) return;
    wx.setClipboardData({
      data: this.data.resultUrl,
      success: () => {
        wx.showToast({ title: '已复制，即将跳转', icon: 'success', duration: 1200 });
        wx.navigateTo({
          url: `/pages/go-to-tongyi/go-to-tongyi?url=${encodeURIComponent(TONGYI_ARTICLE_URL)}`
        });
      }
    });
  },

  // --- 海报 2.6 Canvas 真图高清预览（纯本地渲染 + 会话缓存 + 二维码开关） ---
  getPosterCacheKey(mode, template, showQrCode) {
    const tags = Array.isArray(this.data.highlightTags) ? this.data.highlightTags.join(',') : '';
    const qrFlag = typeof showQrCode === 'boolean' ? showQrCode : this.data.posterShowQrCode;
    return [
      mode,
      template,
      qrFlag ? 'qr1' : 'qr0',
      this.data.podcastCover || '',
      this.data.podcastTitle || '',
      this.data.highlightQuote || '',
      this.data.highlightSummary || '',
      tags
    ].join('|');
  },

  renderPosterFile(mode, template, showQrCode) {
    const qrFlag = typeof showQrCode === 'boolean' ? showQrCode : this.data.posterShowQrCode;
    return new Promise((resolve, reject) => {
      wx.createSelectorQuery()
        .select('#posterCanvas')
        .fields({ node: true, size: true })
        .exec(async (res) => {
          if (!res || !res[0] || !res[0].node) {
            reject(new Error('未找到 Canvas 节点'));
            return;
          }
          try {
            const output = await drawPosterToTempFile({
              canvas: res[0].node,
              themeId: template,
              mode,
              podcastCover: this.data.podcastCover,
              podcastTitle: this.data.podcastTitle,
              highlightQuote: this.data.highlightQuote,
              highlightSummary: this.data.highlightSummary,
              highlightTags: this.data.highlightTags,
              showQrCode: qrFlag
            });
            resolve(output);
          } catch (err) {
            reject(err);
          }
        });
    });
  },

  computePreviewSize(width, height) {
    const safeW = width || 750;
    const safeH = height || 1334;
    const scale = Math.min(POSTER_PREVIEW_MAX_W / safeW, POSTER_PREVIEW_MAX_H / safeH);
    return {
      previewWidthRpx: Math.round(safeW * scale),
      previewHeightRpx: Math.round(safeH * scale)
    };
  },

  async refreshPosterPreview(mode, template, showQrCode) {
    const targetMode = mode || this.data.posterMode;
    const targetTemplate = template || this.data.posterTemplate;
    const targetQr = typeof showQrCode === 'boolean' ? showQrCode : this.data.posterShowQrCode;
    const cacheKey = this.getPosterCacheKey(targetMode, targetTemplate, targetQr);
    const cached = this._posterCache[cacheKey];

    if (cached && cached.tempFilePath) {
      // 命中会话缓存，0ms 秒切高清真图
      this._posterRenderSeq += 1;
      this.setData({
        posterMode: targetMode,
        posterTemplate: targetTemplate,
        posterShowQrCode: targetQr,
        posterPreviewUrl: cached.tempFilePath,
        posterPreviewWidthRpx: cached.previewWidthRpx,
        posterPreviewHeightRpx: cached.previewHeightRpx,
        isRenderingPosterPreview: false,
        posterPreviewError: ''
      });
      return cached;
    }

    const seq = ++this._posterRenderSeq;
    this.setData({
      posterMode: targetMode,
      posterTemplate: targetTemplate,
      posterShowQrCode: targetQr,
      isRenderingPosterPreview: true,
      posterPreviewError: ''
    });

    try {
      const output = await this.renderPosterFile(targetMode, targetTemplate, targetQr);
      const { previewWidthRpx, previewHeightRpx } = this.computePreviewSize(output.width, output.height);
      const entry = {
        tempFilePath: output.tempFilePath,
        width: output.width,
        height: output.height,
        previewWidthRpx,
        previewHeightRpx
      };
      this._posterCache[cacheKey] = entry;
      if (seq !== this._posterRenderSeq || !this.data.showPosterPanel) return entry;
      this.setData({
        posterPreviewUrl: entry.tempFilePath,
        posterPreviewWidthRpx: previewWidthRpx,
        posterPreviewHeightRpx: previewHeightRpx,
        isRenderingPosterPreview: false,
        posterPreviewError: ''
      });
      return entry;
    } catch (err) {
      console.error('海报预览生成失败', err);
      if (seq !== this._posterRenderSeq || !this.data.showPosterPanel) return null;
      this.setData({
        isRenderingPosterPreview: false,
        posterPreviewError: '海报预览生成失败'
      });
      return null;
    }
  },

  onShowPosterPanel() {
    const mode = this.data.posterMode || 'quote';
    const template = this.data.posterTemplate || 'clean';
    const showQrCode = this.data.posterShowQrCode;
    const cacheKey = this.getPosterCacheKey(mode, template, showQrCode);
    const cached = this._posterCache[cacheKey];

    if (cached && cached.tempFilePath) {
      this.setData({
        showPosterPanel: true,
        posterPreviewUrl: cached.tempFilePath,
        posterPreviewWidthRpx: cached.previewWidthRpx,
        posterPreviewHeightRpx: cached.previewHeightRpx,
        isRenderingPosterPreview: false,
        posterPreviewError: ''
      });
      return;
    }

    this.setData({
      showPosterPanel: true,
      posterPreviewUrl: '',
      posterPreviewError: ''
    }, () => {
      this.refreshPosterPreview(mode, template, showQrCode);
    });
  },

  onClosePosterPanel() {
    this._posterRenderSeq += 1;
    this.setData({
      showPosterPanel: false,
      isRenderingPosterPreview: false
    });
  },

  onSelectPosterMode(e) {
    const mode = (e.detail && e.detail.mode === 'card') ? 'card' : 'quote';
    if (mode === this.data.posterMode && this.data.posterPreviewUrl) return;
    this.refreshPosterPreview(mode, this.data.posterTemplate, this.data.posterShowQrCode);
  },

  onSelectPosterTemplate(e) {
    const template = e.detail && e.detail.template;
    if (!template) return;
    if (template === this.data.posterTemplate && this.data.posterPreviewUrl) return;
    this.refreshPosterPreview(this.data.posterMode, template, this.data.posterShowQrCode);
  },

  onTogglePosterQrCode() {
    this.refreshPosterPreview(this.data.posterMode, this.data.posterTemplate, !this.data.posterShowQrCode);
  },

  onRetryPosterPreview() {
    this.refreshPosterPreview(this.data.posterMode, this.data.posterTemplate, this.data.posterShowQrCode);
  },

  async ensureCurrentPosterFile() {
    const cacheKey = this.getPosterCacheKey(this.data.posterMode, this.data.posterTemplate, this.data.posterShowQrCode);
    const cached = this._posterCache[cacheKey];
    if (cached && cached.tempFilePath) {
      return cached;
    }
    return this.refreshPosterPreview(this.data.posterMode, this.data.posterTemplate, this.data.posterShowQrCode);
  },

  async onPreviewPosterTap() {
    if (this.data.isSavingPoster) return;
    let entry = this._posterCache[this.getPosterCacheKey(this.data.posterMode, this.data.posterTemplate, this.data.posterShowQrCode)];
    if (!entry || !entry.tempFilePath) {
      wx.showLoading({ title: '正在生成海报...' });
      entry = await this.ensureCurrentPosterFile();
      wx.hideLoading();
    }
    if (!entry || !entry.tempFilePath) {
      wx.showToast({ title: '海报生成失败，请重试', icon: 'none' });
      return;
    }
    // 保留海报面板开启，方便看完大图直接切风格或保存
    wx.previewImage({ urls: [entry.tempFilePath], current: entry.tempFilePath });
  },

  async onSavePosterTap() {
    if (this.data.isSavingPoster) return;
    this.setData({ isSavingPoster: true });
    let entry = this._posterCache[this.getPosterCacheKey(this.data.posterMode, this.data.posterTemplate, this.data.posterShowQrCode)];
    if (!entry || !entry.tempFilePath) {
      wx.showLoading({ title: '正在生成海报...' });
      entry = await this.ensureCurrentPosterFile();
      wx.hideLoading();
    }
    try {
      if (!entry || !entry.tempFilePath) {
        wx.showToast({ title: '海报生成失败，请重试', icon: 'none' });
        return;
      }
      await savePosterToAlbum(entry.tempFilePath);
    } catch (err) {
      console.error('海报保存失败', err);
      wx.showToast({ title: '保存失败，请重试', icon: 'none' });
    } finally {
      this.setData({ isSavingPoster: false });
    }
  },

  // --- 剪藏夹交互 ---
  onShowHistory() {
    if (!this.data.showHistoryPopup) {
      this.setData({ showHistoryPopup: true });
    }
  },

  onCloseHistory() {
    const patch = { showHistoryPopup: false };
    if (this.data.historyKeyword) {
      patch.historyKeyword = '';
      patch.displayedHistory = this.filterHistoryList(this.data.historyList, this.data.historyTab, '');
    }
    this.setData(patch);
  },

  preventClose() {},

  onSwitchHistoryTab(e) {
    const tab = e.currentTarget.dataset.tab === 'starred' ? 'starred' : 'all';
    const list = this.data.historyList;
    this.setData({
      historyTab: tab,
      displayedHistory: this.filterHistoryList(list, tab, this.data.historyKeyword)
    });
  },

  onHistorySearchInput(e) {
    const keyword = e.detail.value || '';
    this.setData({
      historyKeyword: keyword,
      displayedHistory: this.filterHistoryList(this.data.historyList, this.data.historyTab, keyword)
    });
  },

  onClearHistorySearch() {
    this.setData({
      historyKeyword: '',
      displayedHistory: this.filterHistoryList(this.data.historyList, this.data.historyTab, '')
    });
  },

  onOpenHistoryItem(e) {
    const { key } = e.currentTarget.dataset;
    const item = this.data.historyList.find((x) => x.key === key);
    if (!item) return;

    if (item.sourceUrl) {
      this.openResultBySourceUrl(item.sourceUrl, { isShareLanding: false });
      return;
    }

    // 兼容早期仅保存了音频直链的历史记录，直接同页秒弹
    this.stopAndResetAudio();
    this._detailSessionId += 1;
    this.setData(Object.assign(
      {},
      this.resetPosterState(),
      buildShownoteState(''),
      {
        showHistoryPopup: false,
        showResultSheet: true,
        isShareLanding: false,
        isLoadingDetail: false,
        pageError: '',
        pageErrorCode: '',
        sourceUrl: '',
        resultUrl: item.url,
        podcastTitle: cleanPodcastTitle(item.title),
        podcastCover: item.cover || '',
        podcastName: item.podcastName || '',
        detailPlatform: item.platform || '',
        detailPlatformLabel: item.platformLabel || '播客',
        detailStarred: Boolean(item.starred),
        highlightReady: false,
        highlightError: '',
        highlightQuote: '',
        highlightSummary: '',
        highlightTags: [],
        highlightTagsText: '',
        isLoadingHighlights: false,
        isEditingHighlights: false
      }
    ));
  },

  onQuickCopyItem(e) {
    const url = e.currentTarget.dataset.url;
    if (!url) return;
    wx.setClipboardData({
      data: url,
      success: () => wx.showToast({ title: '已复制音频直链', icon: 'success', duration: 1300 })
    });
  },

  onToggleStarItem(e) {
    const key = e.currentTarget.dataset.key;
    if (!key) return;
    const { list, starred } = toggleHistoryStar(key);
    const patch = this.buildHistoryPatch(list);
    if (this.data.showResultSheet && (this.data.sourceUrl === key || this.data.resultUrl === key)) {
      patch.detailStarred = starred;
    }
    this.setData(patch);
    wx.showToast({ title: starred ? '已加入收藏' : '已取消收藏', icon: 'none', duration: 1000 });
  },

  onDeleteHistoryItem(e) {
    const key = e.currentTarget.dataset.key;
    if (!key) return;
    const nextList = removeHistoryItem(key);
    this.refreshHistoryState(nextList);
    wx.showToast({ title: '已删除', icon: 'none', duration: 900 });
  },

  onClearHistory() {
    if (this.data.historyList.length === 0) return;

    if (this.data.starredCount > 0) {
      wx.showModal({
        title: '清空剪藏夹',
        content: `检测到 ${this.data.starredCount} 条已收藏记录，是否保留收藏仅清空普通历史？`,
        confirmText: '保留收藏',
        cancelText: '全部清空',
        success: (res) => {
          if (res.confirm) {
            this.refreshHistoryState(clearHistory({ keepStarred: true }));
            wx.showToast({ title: '已保留收藏并清空历史', icon: 'none' });
          } else if (res.cancel) {
            this.refreshHistoryState(clearHistory({ keepStarred: false }));
            this.setData({ showHistoryPopup: false, historyKeyword: '' });
            wx.showToast({ title: '已全部清空', icon: 'none' });
          }
        }
      });
      return;
    }

    wx.showModal({
      title: '清空记录',
      content: '确定要清空所有提取记录吗？',
      confirmColor: '#e74c3c',
      success: (res) => {
        if (res.confirm) {
          this.refreshHistoryState(clearHistory({ keepStarred: false }));
          this.setData({ showHistoryPopup: false, historyKeyword: '' });
          wx.showToast({ title: '已清空', icon: 'none' });
        }
      }
    });
  },

  // --- 带参分享（单页路由直达并秒弹对应单集详情） ---
  onShareAppMessage() {
    if (this.data.showResultSheet && this.data.sourceUrl) {
      const title = this.data.podcastTitle
        ? `【${this.data.podcastTitle}】高光与音频已整理好 - 摘星译`
        : '摘星译：播客音频提取与高光笔记工具';
      return {
        title,
        path: `/pages/index/index?url=${encodeURIComponent(this.data.sourceUrl)}&fromShare=1`
      };
    }
    return {
      title: '摘星译：支持小宇宙、喜马拉雅与 Apple 播客，一键提取音频与高光笔记！',
      path: '/pages/index/index'
    };
  },

  onShareTimeline() {
    if (this.data.showResultSheet && this.data.sourceUrl) {
      const title = this.data.podcastTitle
        ? `【${this.data.podcastTitle}】高光与音频已整理好 - 摘星译`
        : '摘星译：播客音频提取与高光笔记工具';
      return {
        title,
        query: `url=${encodeURIComponent(this.data.sourceUrl)}&fromShare=1`
      };
    }
    return {
      title: '摘星译：播客音频提取与高光笔记工具',
      query: ''
    };
  }
});
