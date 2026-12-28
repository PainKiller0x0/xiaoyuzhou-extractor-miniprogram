// pages/result/result.js - v0.8.0 独立播客结果页（支持带参分享直达、收藏回看、Markdown 导出、海报 2.5）
const {
  API_BASE,
  CLIENT_VERSION,
  TONGYI_ARTICLE_URL,
  cleanPodcastTitle,
  getPlatformInfo,
  buildShownoteState,
  getSafeAreaMetricsSync,
  parseTagsText
} = require('../../utils/podcast');
const {
  saveHistoryItem,
  isItemStarred,
  toggleHistoryStar,
  getCachedExtractResult,
  setCachedExtractResult
} = require('../../utils/storage');
const { buildMarkdownNote } = require('../../utils/export');
const {
  POSTER_TEMPLATES,
  POSTER_MODES,
  drawPosterToTempFile,
  savePosterToAlbum
} = require('../../utils/poster');

Page({
  data: {
    sourceUrl: '',
    resultUrl: '',
    podcastTitle: '',
    podcastCover: '',
    podcastName: '',
    platform: '',
    platformLabel: '播客',
    shownote: '',
    shownotePreview: '',
    shownoteCanExpand: false,
    shownoteExpanded: false,
    highlightQuote: '',
    highlightSummary: '',
    highlightTags: [],
    highlightTagsText: '',
    highlightReady: false,
    highlightError: '',
    isEditingHighlights: false,
    isLoadingPage: false,
    isLoadingHighlights: false,
    pageError: '',
    pageErrorCode: '',
    starred: false,
    isShareLanding: false,
    safeAreaBottom: 0,
    containerPaddingBottom: 200,
    windowHeight: 667,
    scrollIndicatorVisible: false,
    scrollThumbTop: 0,
    scrollThumbHeight: 32,
    posterTemplate: 'clean',
    posterTemplates: POSTER_TEMPLATES,
    posterMode: 'quote',
    posterModes: POSTER_MODES,
    showPosterPanel: false,
    isGeneratingPoster: false
  },

  onLoad(options = {}) {
    const pages = getCurrentPages();
    const isShareLanding = pages.length <= 1 || options.fromShare === '1';
    const metrics = getSafeAreaMetricsSync(56);
    const baseState = {
      isShareLanding,
      safeAreaBottom: metrics.safeAreaBottom,
      containerPaddingBottom: metrics.containerPaddingBottom,
      windowHeight: metrics.windowHeight
    };

    const sourceUrl = options.url ? decodeURIComponent(options.url) : '';
    const legacyM4a = options.m4a ? decodeURIComponent(options.m4a) : '';

    if (sourceUrl) {
      this.loadBySourceUrl(sourceUrl, baseState);
      return;
    }

    if (legacyM4a) {
      // 兼容早期仅保存了音频直链的历史记录
      const title = cleanPodcastTitle(options.title ? decodeURIComponent(options.title) : '未知播客标题');
      const platformLabel = options.platformLabel ? decodeURIComponent(options.platformLabel) : '播客';
      const cover = options.cover ? decodeURIComponent(options.cover) : '';
      this.setData(Object.assign({}, baseState, {
        resultUrl: legacyM4a,
        podcastTitle: title,
        platformLabel,
        podcastCover: cover,
        starred: isItemStarred(legacyM4a)
      }), () => this.requestScrollIndicatorUpdate());
      return;
    }

    this.setData(Object.assign({}, baseState, {
      pageError: '缺少播客链接参数，请返回首页重新提取。',
      pageErrorCode: 'INVALID_LINK'
    }));
  },

  onShow() {
    const key = this.data.sourceUrl || this.data.resultUrl;
    if (key) {
      this.setData({ starred: isItemStarred(key) });
    }
    this.requestScrollIndicatorUpdate();
  },

  loadBySourceUrl(sourceUrl, baseState = {}) {
    const platformInfo = getPlatformInfo(sourceUrl);
    const starred = isItemStarred(sourceUrl);
    const cached = getCachedExtractResult(sourceUrl, { ignoreTtl: starred });

    if (cached && cached.m4aUrl) {
      // 首帧单次 setData 渲染缓存数据与安全区，消除二次跳动
      this.applyCachedResult(cached, sourceUrl, platformInfo, starred, baseState);
      return;
    }

    this.setData(Object.assign({}, baseState, {
      sourceUrl,
      platform: platformInfo.platform,
      platformLabel: platformInfo.platformLabel,
      starred,
      pageError: '',
      pageErrorCode: ''
    }));
    this.fetchEpisodeFromServer(sourceUrl, platformInfo);
  },

  applyCachedResult(cached, sourceUrl, platformInfo, starred, baseState = {}) {
    const resolvedInfo = getPlatformInfo(cached.platform || sourceUrl);
    const cleanTitle = cleanPodcastTitle(cached.title);
    const tags = Array.isArray(cached.highlightTags) ? cached.highlightTags : [];

    this.setData(Object.assign({}, baseState, {
      sourceUrl,
      resultUrl: cached.m4aUrl,
      podcastTitle: cleanTitle,
      podcastCover: cached.cover || '',
      podcastName: cached.podcastName || '',
      platform: cached.platform || resolvedInfo.platform || platformInfo.platform,
      platformLabel: cached.platformLabel || resolvedInfo.platformLabel || platformInfo.platformLabel,
      highlightReady: Boolean(cached.highlightReady),
      highlightError: '',
      highlightQuote: cached.highlightQuote || '',
      highlightSummary: cached.highlightSummary || '',
      highlightTags: tags,
      highlightTagsText: tags.join('，'),
      isEditingHighlights: false,
      isLoadingPage: false,
      pageError: '',
      pageErrorCode: '',
      starred
    }, buildShownoteState(cached.shownote || '')), () => {
      if (!cached.highlightReady && cached.shownote) {
        this.getHighlights(cleanTitle, cached.shownote);
      } else {
        this.requestScrollIndicatorUpdate();
      }
    });
  },

  fetchEpisodeFromServer(sourceUrl, platformInfo) {
    this.setData({
      isLoadingPage: true,
      pageError: '',
      pageErrorCode: '',
      highlightReady: false,
      highlightError: ''
    });

    wx.request({
      url: `${API_BASE}/api/extractM4a`,
      method: 'POST',
      data: { episodeUrl: sourceUrl },
      header: { 'content-type': 'application/json' },
      success: (res) => {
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
        const cleanTitle = cleanPodcastTitle(title);

        this.setData(Object.assign({
          resultUrl: m4aUrl,
          podcastTitle: cleanTitle,
          podcastCover: cover || '',
          podcastName: podcastName || '',
          platform: resolvedPlatform,
          platformLabel: resolvedInfo.platformLabel || platformInfo.platformLabel,
          highlightReady: false,
          highlightError: ''
        }, buildShownoteState(shownote || '')), () => {
          this.persistCache();
          saveHistoryItem({
            title: cleanTitle,
            url: m4aUrl,
            sourceUrl,
            cover: cover || '',
            podcastName: podcastName || '',
            platform: resolvedPlatform,
            platformLabel: resolvedInfo.platformLabel || platformInfo.platformLabel
          });
          this.setData({ starred: isItemStarred(sourceUrl) });

          if (shownote) {
            this.getHighlights(cleanTitle, shownote);
          } else {
            this.requestScrollIndicatorUpdate();
          }
        });
      },
      fail: () => {
        this.setData({
          pageError: '服务连接失败，请检查网络后重试。',
          pageErrorCode: 'NETWORK_ERROR'
        });
      },
      complete: () => {
        this.setData({ isLoadingPage: false });
      }
    });
  },

  getHighlights(title, shownote) {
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
        const { success, highlights } = res.data || {};
        if (success && highlights && (highlights.quote || highlights.summary)) {
          const tags = Array.isArray(highlights.tags) ? highlights.tags : [];
          this.setData({
            highlightQuote: highlights.quote || '',
            highlightSummary: highlights.summary || '',
            highlightTags: tags,
            highlightTagsText: tags.join('，'),
            highlightReady: true,
            highlightError: '',
            isEditingHighlights: false
          }, () => {
            this.persistCache();
            this.requestScrollIndicatorUpdate();
          });
        } else {
          // AI 亮点失败不设置 pageError，确保底部工具栏可用
          this.setData({
            highlightError: '亮点卡片生成失败，可点击重试'
          });
        }
      },
      fail: () => {
        this.setData({
          highlightError: '亮点卡片服务连接失败，可点击重试'
        });
      },
      complete: () => {
        this.setData({ isLoadingHighlights: false }, () => {
          this.requestScrollIndicatorUpdate();
        });
      }
    });
  },

  persistCache() {
    if (!this.data.sourceUrl || !this.data.resultUrl) return;
    setCachedExtractResult(this.data.sourceUrl, {
      m4aUrl: this.data.resultUrl,
      title: this.data.podcastTitle,
      cover: this.data.podcastCover,
      shownote: this.data.shownote,
      podcastName: this.data.podcastName,
      platform: this.data.platform,
      platformLabel: this.data.platformLabel,
      highlightReady: this.data.highlightReady,
      highlightQuote: this.data.highlightQuote,
      highlightSummary: this.data.highlightSummary,
      highlightTags: this.data.highlightTags || []
    });
  },

  onRetryPageTap() {
    if (this.data.sourceUrl) {
      this.fetchEpisodeFromServer(this.data.sourceUrl, getPlatformInfo(this.data.sourceUrl));
    }
  },

  onRetryHighlightsTap() {
    if (this.data.shownote && !this.data.isLoadingHighlights) {
      this.getHighlights(this.data.podcastTitle, this.data.shownote);
    }
  },

  onGoHomeTap() {
    wx.reLaunch({ url: '/pages/index/index' });
  },

  onToggleStar() {
    const key = this.data.sourceUrl || this.data.resultUrl;
    if (!key) return;
    // 确保记录已存在历史列表中，再切换收藏状态
    saveHistoryItem({
      title: this.data.podcastTitle,
      url: this.data.resultUrl,
      sourceUrl: this.data.sourceUrl,
      cover: this.data.podcastCover,
      podcastName: this.data.podcastName,
      platform: this.data.platform,
      platformLabel: this.data.platformLabel
    });
    const { starred } = toggleHistoryStar(key);
    this.setData({ starred });
    this.persistCache();
    wx.showToast({ title: starred ? '已加入收藏' : '已取消收藏', icon: 'none', duration: 1000 });
  },

  onToggleShownote() {
    this.setData({ shownoteExpanded: !this.data.shownoteExpanded }, () => {
      this.requestScrollIndicatorUpdate();
    });
  },

  // --- 本期高光在线编辑 ---
  onToggleHighlightEdit() {
    if (this.data.isEditingHighlights) {
      const tags = parseTagsText(this.data.highlightTagsText);
      this.setData({
        highlightTags: tags,
        highlightTagsText: tags.join('，'),
        highlightReady: true,
        isEditingHighlights: false
      }, () => {
        this.requestScrollIndicatorUpdate();
      });
    } else {
      this.setData({
        highlightTagsText: (this.data.highlightTags || []).join('，'),
        isEditingHighlights: true
      }, () => {
        this.requestScrollIndicatorUpdate();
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

  // --- 多出口操作栏 ---
  onCopyLinkOnly() {
    if (!this.data.resultUrl) return;
    wx.setClipboardData({
      data: this.data.resultUrl,
      success: () => wx.showToast({ title: '已复制音频直链', icon: 'success', duration: 1400 })
    });
  },

  onCopyMarkdownNote() {
    const markdown = buildMarkdownNote({
      title: this.data.podcastTitle,
      platformLabel: this.data.platformLabel,
      podcastName: this.data.podcastName,
      sourceUrl: this.data.sourceUrl,
      resultUrl: this.data.resultUrl,
      highlightQuote: this.data.highlightQuote,
      highlightSummary: this.data.highlightSummary,
      highlightTags: this.data.highlightTags,
      shownote: this.data.shownote
    });
    wx.setClipboardData({
      data: markdown,
      success: () => wx.showToast({ title: '已复制 Markdown 笔记', icon: 'success', duration: 1500 })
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

  onFeedbackTap() {
    const preset = [
      '【自动带入】播客解析失败，请帮忙查看。',
      `平台：${this.data.platformLabel || '未知'}`,
      `链接：${this.data.sourceUrl || '无'}`,
      `错误类型：${this.data.pageErrorCode || '无'}`,
      `错误提示：${this.data.pageError || '无'}`
    ].join('\n');
    wx.navigateTo({ url: `/pages/feedback/feedback?preset=${encodeURIComponent(preset)}` });
  },

  // --- 右侧轻进度条 ---
  onPageScroll(e) {
    this.requestScrollIndicatorUpdate(e.scrollTop || 0);
  },

  requestScrollIndicatorUpdate(scrollTop = 0) {
    if (this.scrollIndicatorTimer) clearTimeout(this.scrollIndicatorTimer);
    this.scrollIndicatorTimer = setTimeout(() => this.updateScrollIndicator(scrollTop), 16);
  },

  updateScrollIndicator(scrollTop = 0) {
    if (!this.data.resultUrl || !this.data.windowHeight) {
      if (this.data.scrollIndicatorVisible) this.setData({ scrollIndicatorVisible: false });
      return;
    }

    wx.createSelectorQuery()
      .select('.container')
      .boundingClientRect((rect) => {
        if (!rect) return;
        const contentHeight = rect.height;
        const maxScroll = Math.max(contentHeight - this.data.windowHeight, 0);
        if (maxScroll <= 40) {
          if (this.data.scrollIndicatorVisible) this.setData({ scrollIndicatorVisible: false });
          return;
        }
        const thumbHeight = Math.max(18, Math.min(46, (this.data.windowHeight / contentHeight) * 100));
        const maxThumbTop = 100 - thumbHeight;
        const thumbTop = Math.max(0, Math.min(maxThumbTop, (scrollTop / maxScroll) * maxThumbTop));
        this.setData({
          scrollIndicatorVisible: true,
          scrollThumbHeight: thumbHeight.toFixed(2),
          scrollThumbTop: thumbTop.toFixed(2)
        });
      })
      .exec();
  },

  // --- 海报 2.5 面板 ---
  onShowPosterPanel() {
    this.setData({ showPosterPanel: true });
  },

  onClosePosterPanel() {
    this.setData({ showPosterPanel: false });
  },

  preventClose() {},

  onSelectPosterMode(e) {
    const mode = e.currentTarget.dataset.mode === 'card' ? 'card' : 'quote';
    this.setData({ posterMode: mode });
  },

  onSelectPosterTemplate(e) {
    const template = e.currentTarget.dataset.template;
    if (template) this.setData({ posterTemplate: template });
  },

  renderPosterFile() {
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
              themeId: this.data.posterTemplate,
              mode: this.data.posterMode,
              podcastCover: this.data.podcastCover,
              podcastTitle: this.data.podcastTitle,
              highlightQuote: this.data.highlightQuote,
              highlightSummary: this.data.highlightSummary,
              highlightTags: this.data.highlightTags
            });
            resolve(output);
          } catch (err) {
            reject(err);
          }
        });
    });
  },

  async onPreviewPosterTap() {
    if (this.data.isGeneratingPoster) return;
    this.setData({ isGeneratingPoster: true });
    wx.showLoading({ title: '正在绘制海报...' });
    try {
      const { tempFilePath } = await this.renderPosterFile();
      this.setData({ showPosterPanel: false });
      wx.previewImage({ urls: [tempFilePath], current: tempFilePath });
    } catch (err) {
      console.error('海报生成失败', err);
      wx.showToast({ title: '海报生成失败，请重试', icon: 'none' });
    } finally {
      wx.hideLoading();
      this.setData({ isGeneratingPoster: false });
    }
  },

  async onSavePosterTap() {
    if (this.data.isGeneratingPoster) return;
    this.setData({ isGeneratingPoster: true });
    wx.showLoading({ title: '正在生成海报...' });
    try {
      const { tempFilePath } = await this.renderPosterFile();
      wx.hideLoading();
      this.setData({ showPosterPanel: false });
      await savePosterToAlbum(tempFilePath);
    } catch (err) {
      wx.hideLoading();
      console.error('海报保存失败', err);
      wx.showToast({ title: '海报生成失败，请重试', icon: 'none' });
    } finally {
      this.setData({ isGeneratingPoster: false });
    }
  },

  // --- 带参分享 ---
  onShareAppMessage() {
    const title = this.data.podcastTitle
      ? `【${this.data.podcastTitle}】高光与音频已整理好 - 摘星译`
      : '摘星译：播客音频提取与高光笔记工具';
    const path = this.data.sourceUrl
      ? `/pages/result/result?url=${encodeURIComponent(this.data.sourceUrl)}&fromShare=1`
      : '/pages/index/index';
    return { title, path };
  },

  onShareTimeline() {
    const title = this.data.podcastTitle
      ? `【${this.data.podcastTitle}】高光与音频已整理好 - 摘星译`
      : '摘星译：播客音频提取与高光笔记工具';
    const query = this.data.sourceUrl
      ? `url=${encodeURIComponent(this.data.sourceUrl)}&fromShare=1`
      : '';
    return { title, query };
  }
});
