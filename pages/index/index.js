// pages/index/index.js
Page({
  data: {
    inputValue: '', 
    lastInputValue: '', 
    resultUrl: '',
    podcastTitle: '',
    isLoading: false,
    statusMessage: '',
    errorType: '', 
    safeAreaBottom: 0, 
    containerPaddingBottom: 0, 
    showPasteButton: true, 
    tongyiGongzhonghaoArticleUrl: 'https://mp.weixin.qq.com/s/w8O2PB-8hA5u27T7UuX7oQ',
    highlightQuote: '',
    highlightSummary: '',
    highlightTags: [],
    highlightTagsText: '',
    highlightReady: false,
    isEditingHighlights: false,
    podcastCover: '',
    podcastName: '',
    platform: '',
    platformLabel: '',
    shownote: '',
    shownotePreview: '',
    shownoteCanExpand: false,
    shownoteExpanded: false,
    posterTemplate: 'clean',
    posterTemplates: [
      { id: 'clean', name: '清爽' },
      { id: 'dark', name: '夜读' },
      { id: 'warm', name: '暖纸' }
    ],
    historyList: [], 
    showHistoryPopup: false,
    showPosterPanel: false,
    isGeneratingPoster: false,
    windowHeight: 0,
    scrollIndicatorVisible: false,
    scrollThumbTop: 0,
    scrollThumbHeight: 32
  },

  onLoad() {
    this.getSafeAreaInfo();
  },

  onShow() {
      const shouldBeVisible = !this.data.isLoading && !this.data.resultUrl && !this.data.inputValue.trim() && !this.data.errorType;
      this.setData({ showPasteButton: shouldBeVisible });
      this.loadLocalHistory();
      this.requestScrollIndicatorUpdate();
  },

  onInput(e) {
    const value = e.detail.value;
    this.setData({
      inputValue: value,
      showPasteButton: !value.trim(),
      statusMessage: '',
      errorType: '',
    });
  },

  getPlatformInfo(url) {
    const value = (url || '').toLowerCase();
    if (value === 'ximalaya' || value.includes('ximalaya.com')) {
      return { platform: 'ximalaya', platformLabel: '喜马拉雅 FM' };
    }
    if (value === 'apple' || value.includes('podcasts.apple.com')) {
      return { platform: 'apple', platformLabel: 'Apple 播客' };
    }
    if (value === 'xiaoyuzhou' || value.includes('xiaoyuzhoufm.com')) {
      return { platform: 'xiaoyuzhou', platformLabel: '小宇宙' };
    }
    return { platform: '', platformLabel: '播客' };
  },

  extractEpisodeUrl(text) {
    const rawText = (text || '').trim();
    if (!rawText) return '';

    const searchableText = rawText
      .replace(/\uFF0C/g, ' ')
      .replace(/\u3002/g, ' ')
      .replace(/\u3001/g, ' ')
      .replace(/\u201C/g, ' ')
      .replace(/\u201D/g, ' ');
    const fullUrlMatch = searchableText.match(/https?:\/\/[^\s"'<>]*(?:xiaoyuzhoufm\.com|ximalaya\.com|podcasts\.apple\.com)[^\s"'<>]*/i);
    const bareUrlMatch = searchableText.match(/(?:www\.)?(?:xiaoyuzhoufm\.com|ximalaya\.com|podcasts\.apple\.com)\/[^\s"'<>]+/i);
    let url = fullUrlMatch ? fullUrlMatch[0] : (bareUrlMatch ? bareUrlMatch[0] : '');
    if (!url) return '';

    const trailingMarks = ')]\uFF09\u3011,\uFF0C.\u3002!\uFF01\u3001';
    while (url && trailingMarks.indexOf(url[url.length - 1]) !== -1) {
      url = url.slice(0, -1);
    }
    if (!/^https?:\/\//i.test(url)) {
      url = `https://${url}`;
    }
    return url;
  },

  getSafeAreaInfo() {
    wx.getSystemInfo({
      success: (res) => {
        const screenWidth = res.screenWidth;
        let safeAreaBottomPx = 0;
        if (res.safeArea && res.safeArea.bottom < res.windowHeight) {
          safeAreaBottomPx = 0;
        } else if (res.safeArea && res.safeArea.bottom > res.windowHeight) {
          safeAreaBottomPx = res.safeArea.bottom - res.windowHeight;
        }
        
        const safeAreaBottomRpx = safeAreaBottomPx * (750 / screenWidth);
        const mainButtonHeight = 108;
        const secondaryAreaHeight = 30 + 40;
        const bottomActionsFixedBasePadding = 20 + 40;
        let maxBottomAreaContentHeight = mainButtonHeight + secondaryAreaHeight; 
        const extraBottomSpacing = 180;
        const calculatedContainerPaddingBottom = maxBottomAreaContentHeight + bottomActionsFixedBasePadding + safeAreaBottomRpx + extraBottomSpacing;

        this.setData({ 
          safeAreaBottom: safeAreaBottomRpx,
          containerPaddingBottom: calculatedContainerPaddingBottom,
          windowHeight: res.windowHeight
        });
      },
      fail: (err) => {
        this.setData({ safeAreaBottom: 10, containerPaddingBottom: 350, windowHeight: 667 });
      }
    });
  },

  onPageScroll(e) {
    this.requestScrollIndicatorUpdate(e.scrollTop || 0);
  },

  requestScrollIndicatorUpdate(scrollTop = 0) {
    if (this.scrollIndicatorTimer) {
      clearTimeout(this.scrollIndicatorTimer);
    }

    this.scrollIndicatorTimer = setTimeout(() => {
      this.updateScrollIndicator(scrollTop);
    }, 16);
  },

  updateScrollIndicator(scrollTop = 0) {
    if (!this.data.resultUrl || !this.data.windowHeight) {
      if (this.data.scrollIndicatorVisible) {
        this.setData({ scrollIndicatorVisible: false });
      }
      return;
    }

    wx.createSelectorQuery()
      .select('.container')
      .boundingClientRect((rect) => {
        if (!rect) return;

        const contentHeight = rect.height;
        const maxScroll = Math.max(contentHeight - this.data.windowHeight, 0);
        if (maxScroll <= 40) {
          if (this.data.scrollIndicatorVisible) {
            this.setData({ scrollIndicatorVisible: false });
          }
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

  onPasteLinkTap() {
    wx.getClipboardData({
      success: (res) => {
        const clipboardData = res.data.trim();
        if (clipboardData) {
          const extractedUrl = this.extractEpisodeUrl(clipboardData);
          this.setData({
            inputValue: extractedUrl || clipboardData, showPasteButton: false, statusMessage: '', errorType: '',
          }, () => {
            wx.showToast({ title: extractedUrl ? '已识别链接' : '已粘贴', icon: 'none', duration: 1000 });
          });
        } else {
          wx.showToast({ title: '剪贴板没有内容', icon: 'none' });
        }
      },
      fail: () => { wx.showToast({ title: '无法获取剪贴板内容', icon: 'none' }); }
    });
  },

  buildShownoteState(shownote) {
    const cleanedShownote = (shownote || '').trim();
    const previewLimit = 120;
    return {
      shownote: cleanedShownote,
      shownotePreview: cleanedShownote.length > previewLimit
        ? cleanedShownote.slice(0, previewLimit) + '...'
        : cleanedShownote,
      shownoteCanExpand: cleanedShownote.length > previewLimit,
      shownoteExpanded: false
    };
  },

  getExtractCacheKey(url) {
    return `zxy_extract_cache_v2:${url}`;
  },

  getCachedExtractResult(url) {
    try {
      const cached = wx.getStorageSync(this.getExtractCacheKey(url));
      if (!cached || !cached.data || !cached.createdAt) return null;
      if (cached.schemaVersion !== 2) {
        wx.removeStorageSync(this.getExtractCacheKey(url));
        return null;
      }

      const cacheTtlMs = 24 * 60 * 60 * 1000;
      if (Date.now() - cached.createdAt > cacheTtlMs) {
        wx.removeStorageSync(this.getExtractCacheKey(url));
        return null;
      }

      return cached.data;
    } catch (e) {
      return null;
    }
  },

  setCachedExtractResult(url, data) {
    if (!url || !data || !data.m4aUrl) return;

    try {
      wx.setStorageSync(this.getExtractCacheKey(url), {
        schemaVersion: 2,
        createdAt: Date.now(),
        data
      });
    } catch (e) {}
  },

  cacheCurrentExtractResult(extra = {}) {
    const sourceUrl = this.data.lastInputValue || this.data.inputValue;
    if (!sourceUrl || !this.data.resultUrl) return;

    this.setCachedExtractResult(sourceUrl, Object.assign({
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
    }, extra));
  },

  applyCachedExtractResult(cached, sourceUrl, platformInfo) {
    const tags = cached.highlightTags || [];
    const resolvedPlatformInfo = this.getPlatformInfo(cached.platform || sourceUrl);
    this.setData(Object.assign({
      inputValue: sourceUrl,
      lastInputValue: sourceUrl,
      resultUrl: cached.m4aUrl,
      podcastTitle: cached.title || '未知播客标题',
      podcastCover: cached.cover || '',
      podcastName: cached.podcastName || '',
      platform: cached.platform || resolvedPlatformInfo.platform,
      platformLabel: cached.platformLabel || resolvedPlatformInfo.platformLabel || platformInfo.platformLabel,
      highlightReady: !!cached.highlightReady,
      highlightQuote: cached.highlightQuote || '',
      highlightSummary: cached.highlightSummary || '',
      highlightTags: tags,
      highlightTagsText: tags.join('，'),
      isEditingHighlights: false,
      isLoading: false,
      statusMessage: '已使用本地缓存。',
      errorType: '',
      showPasteButton: false,
      scrollIndicatorVisible: false
    }, this.buildShownoteState(cached.shownote || '')), () => {
      this.saveToHistory(cached.title, cached.m4aUrl, {
        sourceUrl,
        cover: cached.cover,
        podcastName: cached.podcastName,
        platform: cached.platform,
        platformLabel: cached.platformLabel
      });
      if (!cached.highlightReady && cached.shownote) {
        this.setData({ isLoading: true }, () => {
          this.getHighlights(cached.title, cached.shownote);
        });
      } else {
        this.requestScrollIndicatorUpdate();
      }
    });
  },

  onExtractTap() {
    const rawInput = this.data.inputValue.trim();
    const urlToExtract = this.extractEpisodeUrl(rawInput);
    if (!urlToExtract) {
      this.setData({ statusMessage: '请输入播客单集链接', errorType: 'INVALID_LINK' });
      return;
    }

    const platformInfo = this.getPlatformInfo(urlToExtract);
    const cachedResult = this.getCachedExtractResult(urlToExtract);
    if (cachedResult) {
      this.applyCachedExtractResult(cachedResult, urlToExtract, platformInfo);
      return;
    }

    this.setData({
      inputValue: urlToExtract, isLoading: true, resultUrl: '', podcastTitle: '',
      statusMessage: `正在分析${platformInfo.platformLabel}链接，请稍候...`,
      errorType: '', showPasteButton: false, lastInputValue: urlToExtract,
      platform: platformInfo.platform, platformLabel: platformInfo.platformLabel,
      podcastCover: '', podcastName: '', highlightQuote: '', highlightSummary: '',
      highlightTags: [], highlightTagsText: '', highlightReady: false, isEditingHighlights: false,
      scrollIndicatorVisible: false
    });
    
    const serverApiUrl = 'https://zhaixingyi.painkiller.top/api/extractM4a';

    wx.request({
        url: serverApiUrl, method: 'POST', data: { episodeUrl: urlToExtract }, header: { 'content-type': 'application/json' },
        success: (res) => {
            const { success, m4aUrl, title, error, errorCode, cover, shownote, podcastName, platform } = res.data;
            if (success) {
                const resolvedPlatform = platform || platformInfo.platform;
                const resolvedPlatformInfo = this.getPlatformInfo(resolvedPlatform || urlToExtract);
                this.setData(Object.assign({
                  podcastTitle: title || '未知播客标题', podcastCover: cover || '',
                  podcastName: podcastName || '', resultUrl: m4aUrl,
                  platform: resolvedPlatform,
                  platformLabel: resolvedPlatformInfo.platformLabel || platformInfo.platformLabel,
                  highlightReady: false,
                  highlightQuote: '', highlightSummary: '', highlightTags: []
                }, this.buildShownoteState(shownote)));
                this.setCachedExtractResult(urlToExtract, {
                  m4aUrl,
                  title: title || '未知播客标题',
                  cover: cover || '',
                  shownote: shownote || '',
                  podcastName: podcastName || '',
                  platform: resolvedPlatform,
                  platformLabel: resolvedPlatformInfo.platformLabel || platformInfo.platformLabel,
                  highlightReady: false,
                  highlightQuote: '',
                  highlightSummary: '',
                  highlightTags: []
                });
                this.saveToHistory(title, m4aUrl, {
                  sourceUrl: urlToExtract,
                  cover,
                  podcastName,
                  platform: resolvedPlatform,
                  platformLabel: resolvedPlatformInfo.platformLabel || platformInfo.platformLabel
                });

                if (shownote) {
                    this.getHighlights(title, shownote);
                } else {
                    this.setData({ statusMessage: '链接提取成功！但无法生成亮点卡片。', errorType: '' });
                    wx.showToast({ title: '提取成功', icon: 'success', duration: 1500 });
                    this.setData({ isLoading: false }, () => {
                      this.requestScrollIndicatorUpdate();
                    });
                }
            } else {
                this.setData({ statusMessage: error || '发生未知错误', errorType: errorCode || 'UNKNOWN_ERROR' });
                wx.showToast({ title: '提取失败', icon: 'error', duration: 2000 });
                this.setData({ isLoading: false }); 
            }
        },
        fail: () => {
            this.setData({ statusMessage: '服务连接失败，请检查网络或稍后再试。', errorType: 'NETWORK_ERROR', });
            wx.showToast({ title: '请求失败', icon: 'error', duration: 2000 });
            this.setData({ isLoading: false }); 
        }
    });
  },

  getHighlights(title, shownote) {
    const serverApiUrl = 'https://zhaixingyi.painkiller.top/api/getHighlights';
    this.setData({ statusMessage: '正在分析节目简介，生成亮点...' });

    wx.request({
        url: serverApiUrl, method: 'POST', 
        data: { title, shownote, version: '0.6.0' },
        header: { 'content-type': 'application/json' },
        success: (res) => {
            const { success, highlights } = res.data;
            if (success && highlights) {
                const tags = highlights.tags || [];
                this.setData({
                    highlightQuote: highlights.quote || '', highlightSummary: highlights.summary || '',
                    highlightTags: tags, highlightTagsText: tags.join('，'), highlightReady: true,
                    isEditingHighlights: false, statusMessage: '亮点卡片生成成功！'
                }, () => {
                    this.cacheCurrentExtractResult();
                });
            } else {
                this.setData({ statusMessage: '亮点卡片生成失败，请重试或反馈问题。', errorType: 'GENERATE_FAILED' });
            }
        },
        fail: () => {
            this.setData({ statusMessage: '亮点卡片 API 服务连接失败，请稍后重试。', errorType: 'NETWORK_ERROR' });
        },
        complete: () => {
            this.setData({ isLoading: false }, () => {
              this.onShow();
              this.requestScrollIndicatorUpdate();
            });
        }
    });
  },

  onRetryTap() {
    this.setData({ inputValue: this.data.lastInputValue, statusMessage: '', errorType: '', }, () => { this.onExtractTap(); });
  },
  buildFeedbackPreset() {
    const parts = [
      '【自动带入】提取失败，请帮忙查看。',
      `平台：${this.data.platformLabel || '未知'}`,
      `输入：${this.data.inputValue || this.data.lastInputValue || '无'}`,
      `错误类型：${this.data.errorType || '无'}`,
      `错误提示：${this.data.statusMessage || '无'}`
    ];
    return parts.join('\n');
  },
  onFeedbackTap() {
    wx.navigateTo({ url: `/pages/feedback/feedback?preset=${encodeURIComponent(this.buildFeedbackPreset())}` });
  },

  onCopyLinkOnly() {
    if (this.data.resultUrl) {
      wx.setClipboardData({
        data: this.data.resultUrl,
        success: () => { wx.showToast({ title: '已复制', icon: 'success', duration: 1500 }); }
      });
    }
  },

  onCopyAndNavigateTap() {
    if (this.data.resultUrl) {
      wx.setClipboardData({
        data: this.data.resultUrl,
        success: () => {
          wx.showToast({ title: '已复制，即将跳转', icon: 'success', duration: 1500 });
          wx.navigateTo({ url: `/pages/go-to-tongyi/go-to-tongyi?url=${encodeURIComponent(this.data.tongyiGongzhonghaoArticleUrl)}` });
        }
      });
    }
  },

  onResetTap() {
    this.setData({
      inputValue: '', resultUrl: '', podcastTitle: '', isLoading: false, statusMessage: '', errorType: '',
      showPasteButton: true, highlightQuote: '', highlightSummary: '', highlightTags: [],
      podcastCover: '', podcastName: '', shownote: '', shownotePreview: '',
      shownoteCanExpand: false, shownoteExpanded: false, platform: '', platformLabel: '',
      highlightTagsText: '', highlightReady: false, isEditingHighlights: false, scrollIndicatorVisible: false
    });
  },

  onToggleShownote() {
    this.setData({ shownoteExpanded: !this.data.shownoteExpanded }, () => {
      this.requestScrollIndicatorUpdate();
    });
  },

  onToggleHighlightEdit() {
    if (this.data.isEditingHighlights) {
      const tags = this.parseTagsText(this.data.highlightTagsText);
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
      highlightTags: this.parseTagsText(value)
    });
  },

  parseTagsText(value) {
    return (value || '')
      .split(/[#,\s，、]+/)
      .map(item => item.trim())
      .filter(Boolean)
      .slice(0, 5);
  },

  onSelectPosterTemplate(e) {
    this.setData({ posterTemplate: e.currentTarget.dataset.template });
  },

  onShareAppMessage() {
    let shareTitle = '摘星译：轻松提取小宇宙播客音频，让知识随身听！';
    if (this.data.resultUrl && this.data.podcastTitle) { shareTitle = `【${this.data.podcastTitle}】音频直链已提取，快来听！ - 摘星译`; }
    return { title: shareTitle, path: '/pages/index/index' };
  },

  onShareTimeline() {
    let shareTitle = '摘星译：轻松提取小宇宙播客音频，让知识随身听！';
    if (this.data.resultUrl && this.data.podcastTitle) { shareTitle = `【${this.data.podcastTitle}】音频直链已提取，快来听！ - 摘星译`; }
    return { title: shareTitle, query: '' };
  },

  onShowHistory() { this.setData({ showHistoryPopup: true }); },
  onCloseHistory() { this.setData({ showHistoryPopup: false }); },
  preventClose() {},
  onShowPosterPanel() { this.setData({ showPosterPanel: true }); },
  onClosePosterPanel() { this.setData({ showPosterPanel: false }); },
  
  loadLocalHistory() {
    try {
      const history = wx.getStorageSync('zxy_extract_history') || [];
      this.setData({ historyList: history });
    } catch (e) {}
  },
  
  saveToHistory(title, url, meta = {}) {
    try {
      let history = wx.getStorageSync('zxy_extract_history') || [];
      history = history.filter(item => item.url !== url);
      history.unshift({
        title: title || '未知播客标题',
        url: url,
        sourceUrl: meta.sourceUrl || '',
        cover: meta.cover || '',
        podcastName: meta.podcastName || '',
        platform: meta.platform || '',
        platformLabel: meta.platformLabel || '播客',
        time: new Date().toLocaleDateString() + ' ' + new Date().toLocaleTimeString('zh-CN', { hour12: false }).slice(0, 5) 
      });
      if (history.length > 10) history = history.slice(0, 10);
      wx.setStorageSync('zxy_extract_history', history);
      this.setData({ historyList: history });
    } catch (e) {}
  },
  
  onCopyHistoryItem(e) {
    const url = e.currentTarget.dataset.url;
    wx.setClipboardData({
      data: url,
      success: () => {
        this.setData({ showHistoryPopup: false });
        wx.showToast({ title: '已复制，即将跳转', icon: 'success', duration: 1500 });
        setTimeout(() => {
          wx.navigateTo({ url: `/pages/go-to-tongyi/go-to-tongyi?url=${encodeURIComponent(this.data.tongyiGongzhonghaoArticleUrl)}` });
        }, 500); 
      }
    });
  },
  
  onClearHistory() {
    wx.showModal({
      title: '清空历史', content: '确定要清空所有提取记录吗？', confirmColor: '#e74c3c',
      success: (res) => {
        if (res.confirm) {
          wx.removeStorageSync('zxy_extract_history');
          this.setData({ historyList: [], showHistoryPopup: false });
          wx.showToast({ title: '已清空', icon: 'none' });
        }
      }
    });
  },

  // ==========================================
  // 💡 终极像素级对齐海报引擎：强迫症福音
  // ==========================================
  async onGeneratePoster() {
    this.onShowPosterPanel();
  },

  async onConfirmGeneratePoster() {
    this.setData({ isGeneratingPoster: true });
    wx.showLoading({ title: '正在渲染海报...' });

    try {
      await this.drawPoster();
      this.setData({ showPosterPanel: false });
    } catch (error) {
      console.error('海报生成失败', error);
      wx.showToast({ title: '海报生成失败，请重试', icon: 'none' });
    } finally {
      wx.hideLoading();
      this.setData({ isGeneratingPoster: false });
    }
  },

  drawPoster() {
    const posterThemes = {
      clean: {
        outerStart: '#f8f9fa',
        outerEnd: '#eef2f5',
        cardBg: '#ffffff',
        titleColor: '#1c2833',
        quoteBg: '#f4f9fb',
        accent: '#3A8DFF',
        quoteMark: '#d6eaf8',
        quoteText: '#1c2833',
        tagText: '#7f8c8d',
        tagBg: '#f2f4f6',
        divider: '#eef2f5',
        footerPrimary: '#7f8c8d',
        footerSecondary: '#bdc3c7'
      },
      dark: {
        outerStart: '#101820',
        outerEnd: '#17212b',
        cardBg: '#1f2a35',
        titleColor: '#f8fafc',
        quoteBg: '#263443',
        accent: '#69d2ff',
        quoteMark: 'rgba(105, 210, 255, 0.22)',
        quoteText: '#f8fafc',
        tagText: '#d6e4f0',
        tagBg: '#344658',
        divider: '#344658',
        footerPrimary: '#d6e4f0',
        footerSecondary: '#91a4b7'
      },
      warm: {
        outerStart: '#fff8ef',
        outerEnd: '#f4eadc',
        cardBg: '#fffdf8',
        titleColor: '#2c231b',
        quoteBg: '#fff2d8',
        accent: '#d9973f',
        quoteMark: '#f2d8aa',
        quoteText: '#2c231b',
        tagText: '#8b6a42',
        tagBg: '#f8ead2',
        divider: '#eadcc8',
        footerPrimary: '#8b6a42',
        footerSecondary: '#b79b78'
      }
    };
    const theme = posterThemes[this.data.posterTemplate] || posterThemes.clean;

    return new Promise((resolve, reject) => {
      const query = wx.createSelectorQuery();
      query.select('#posterCanvas')
        .fields({ node: true, size: true })
        .exec(async (res) => {
          if (!res[0] || !res[0].node) return reject(new Error('未找到 Canvas 节点'));
          
          const canvas = res[0].node;
          const ctx = canvas.getContext('2d');
          
          const width = 750;
          const height = 1334;
          canvas.width = width;
          canvas.height = height;

          const drawRoundRect = (x, y, w, h, r) => {
            ctx.beginPath();
            ctx.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
            ctx.arc(x + w - r, y + r, r, Math.PI * 1.5, Math.PI * 2);
            ctx.arc(x + w - r, y + h - r, r, 0, Math.PI * 0.5);
            ctx.arc(x + r, y + h - r, r, Math.PI * 0.5, Math.PI);
            ctx.closePath();
          };

          // 保持透明大圆角底板
          ctx.clearRect(0, 0, width, height); 
          ctx.save();
          drawRoundRect(0, 0, width, height, 48); 
          ctx.clip(); 

          // 整体渐变灰外框
          const outerPaddingX = 25; 
          const outerPaddingY = 30; 
          
          ctx.save();
          const grd = ctx.createLinearGradient(0, 0, 0, height);
          grd.addColorStop(0, theme.outerStart);
          grd.addColorStop(1, theme.outerEnd);
          ctx.fillStyle = grd;
          ctx.fillRect(0, 0, width, height);
          ctx.restore();

          const loadImage = (src) => {
            return new Promise((imgResolve) => {
              const img = canvas.createImage();
              img.onload = () => imgResolve(img);
              img.onerror = () => imgResolve(null); 
              img.src = src;
            });
          };

          try {
            // 内置白卡片 + 阴影
            const innerCardWidth = width - outerPaddingX * 2;
            const innerCardRadius = 36;
            
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.05)'; 
            ctx.shadowBlur = 30;
            ctx.shadowOffsetY = 10;
            drawRoundRect(outerPaddingX, outerPaddingY, innerCardWidth, height - outerPaddingY * 2, innerCardRadius);
            ctx.fillStyle = theme.cardBg;
            ctx.fill();
            ctx.restore();

            // 内卡裁切区域
            ctx.save();
            drawRoundRect(outerPaddingX, outerPaddingY, innerCardWidth, height - outerPaddingY * 2, innerCardRadius);
            ctx.clip(); 

            // 1. 绘制播客封面
            const coverSize = 280;
            const coverX = (width - coverSize) / 2;
            const coverY = outerPaddingY + 120; 
            const coverRadius = 36;

            if (this.data.podcastCover) {
              const coverImg = await loadImage(this.data.podcastCover);
              if (coverImg) {
                ctx.save();
                ctx.shadowColor = 'rgba(0, 0, 0, 0.08)';
                ctx.shadowBlur = 40;
                ctx.shadowOffsetY = 15;
                drawRoundRect(coverX, coverY, coverSize, coverSize, coverRadius);
                ctx.fillStyle = '#ffffff';
                ctx.fill();
                ctx.restore();

                ctx.save();
                drawRoundRect(coverX, coverY, coverSize, coverSize, coverRadius);
                ctx.clip();
                ctx.drawImage(coverImg, coverX, coverY, coverSize, coverSize);
                ctx.restore();
              }
            }

            // 2. 播客标题
            ctx.fillStyle = theme.titleColor;
            ctx.font = 'bold 36px sans-serif';
            ctx.textAlign = 'center';
            const title = this.data.podcastTitle || '小宇宙播客推荐';
            const shortTitle = title.length > 18 ? title.substring(0, 17) + '...' : title;
            ctx.fillText(shortTitle, width / 2, coverY + coverSize + 80);

            // ==========================================
            // 💡 修复重点：金句卡片绝对居中排版逻辑
            // ==========================================
            let quoteText = this.data.highlightQuote || '这是一期直击灵魂的播客，等待你的倾听。';
            quoteText = quoteText.trim();
            // 【智能补全句号】
            if (!/[。！？.!?”’]$/.test(quoteText)) {
                quoteText += '。';
            }

            const boxX = 60;
            const boxWidth = 630;
            const boxY = coverY + coverSize + 160; 

            // 【精确水平对称居中算法】
            // 设定文本块最大宽度为 460，此时左侧留白 = (630 - 460) / 2 = 85
            const quoteMaxWidth = 460; 
            const boxInnerMargin = 85; 
            
            ctx.font = 'bold 42px sans-serif';
            const quoteLineHeight = 72;
            const fontSize = 42;
            
            let lines = [];
            let line = '';
            for (let i = 0; i < quoteText.length; i++) {
              let testLine = line + quoteText[i];
              if (ctx.measureText(testLine).width > quoteMaxWidth && i > 0) {
                lines.push(line);
                line = quoteText[i];
              } else {
                line = testLine;
              }
            }
            lines.push(line);

            // 【精确垂直对称居中算法】
            const boxPaddingY = 80; // 上下边距锁定为相同的 80px
            // 计算精准文本高度，去除最后一行底部自带的行距虚高
            const textBlockHeight = (lines.length - 1) * quoteLineHeight + fontSize; 
            const boxHeight = boxPaddingY * 2 + textBlockHeight; 

            // 卡片底色
            ctx.fillStyle = theme.quoteBg;
            drawRoundRect(boxX, boxY, boxWidth, boxHeight, 24);
            ctx.fill();

            // 蓝条装饰
            ctx.save();
            drawRoundRect(boxX, boxY, boxWidth, boxHeight, 24);
            ctx.clip(); 
            ctx.fillStyle = theme.accent;
            ctx.fillRect(boxX, boxY, 12, boxHeight);
            ctx.restore();

            // ==========================================
            // 💡 修复重点：绝对对称的前后双引号
            // ==========================================
            ctx.fillStyle = theme.quoteMark;
            ctx.font = 'bold 110px sans-serif';
            const quoteMargin = 35; // 引号距离边缘的对称距离
            
            // 左上角前引号
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top'; 
            ctx.fillText('“', boxX + quoteMargin, boxY + 25); 

            // 右下角闭合引号
            ctx.textAlign = 'right';
            ctx.textBaseline = 'bottom'; 
            ctx.fillText('”', boxX + boxWidth - quoteMargin, boxY + boxHeight - 5); 

            // ==========================================
            // 💡 修复重点：绘制居中金句正文
            // ==========================================
            ctx.fillStyle = theme.quoteText;
            ctx.font = 'bold 42px sans-serif';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top'; // 使用 top 锚点配合我们的精确计算
            
            let currentY = boxY + boxPaddingY; // 从顶层 padding 处开始画
            lines.forEach(textLine => {
              ctx.fillText(textLine, boxX + boxInnerMargin, currentY); 
              currentY += quoteLineHeight;
            });
            ctx.textBaseline = 'alphabetic'; // 画完恢复默认基线，不影响后续代码

            // 绘制标签模块
            if (this.data.highlightTags && this.data.highlightTags.length > 0) {
              const tagTextColor = theme.tagText;
              const tagBgColor = theme.tagBg;
              const tagRadius = 10;
              const tagPaddingX = 16;
              const tagPaddingY = 8;
              const tagGap = 16;
              
              const tagsAreaY = boxY + boxHeight + 40;
              let currentTagX = boxX + 32; // 对齐卡片左侧视觉线
              let currentTagY = tagsAreaY + tagPaddingY;

              ctx.textBaseline = 'middle'; // 标签使用绝对中线对齐

              this.data.highlightTags.forEach(tagText => {
                ctx.font = '22px sans-serif'; 
                const fullTagText = `#${tagText}`;
                const textWidth = ctx.measureText(fullTagText).width;
                const tagW = textWidth + tagPaddingX * 2;
                const tagH = 22 + tagPaddingY * 2; 

                // 折行计算
                if (currentTagX + tagW > boxX + boxWidth - 32) {
                   currentTagX = boxX + 32;
                   currentTagY += tagH + tagGap;
                }

                // 绘制背景（基于中线 Y 计算矩形顶部）
                drawRoundRect(currentTagX, currentTagY - tagH / 2, tagW, tagH, tagRadius);
                ctx.fillStyle = tagBgColor;
                ctx.fill();

                // 绘制文字
                ctx.fillStyle = tagTextColor;
                ctx.textAlign = 'center';
                ctx.fillText(fullTagText, currentTagX + tagW / 2, currentTagY); 

                currentTagX += tagW + tagGap;
              });
              ctx.textBaseline = 'alphabetic'; // 恢复
            }

            // 绘制底部分割线
            ctx.beginPath();
            ctx.moveTo(60, 1100); 
            ctx.lineTo(690, 1100);
            ctx.strokeStyle = theme.divider;
            ctx.lineWidth = 2;
            ctx.stroke();

            // 绘制底部信息
            ctx.fillStyle = theme.footerPrimary;
            ctx.font = 'bold 30px sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText('摘星译 · 收录宇宙絮语', 60, 1175); 
            ctx.font = '24px sans-serif';
            ctx.fillStyle = theme.footerSecondary;
            ctx.fillText('长按扫码，一键提取音频与转录文稿', 60, 1225);

            // 二维码
            const qrCodeImg = await loadImage('/images/qrcode.png');
            if (qrCodeImg) {
              ctx.drawImage(qrCodeImg, 540, 1130, 140, 140);
            }

            ctx.restore(); // 结束整图裁切

            // 强制保存为 PNG 以防透明背景变黑
            wx.canvasToTempFilePath({
              canvas: canvas,
              fileType: 'png', 
              success: (res) => {
                wx.previewImage({
                  urls: [res.tempFilePath],
                  current: res.tempFilePath
                });
                resolve();
              },
              fail: reject
            });

          } catch (e) {
            reject(e);
          }
        });
    });
  }
});