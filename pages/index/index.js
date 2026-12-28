// pages/index/index.js - v0.8.0 精简首页（多平台输入提取 + 最近剪藏 + 收藏抽屉）
const {
  API_BASE,
  cleanPodcastTitle,
  getPlatformInfo,
  extractEpisodeUrl,
  getSafeAreaMetrics
} = require('../../utils/podcast');
const {
  getHistoryList,
  saveHistoryItem,
  toggleHistoryStar,
  removeHistoryItem,
  clearHistory,
  getCachedExtractResult,
  setCachedExtractResult
} = require('../../utils/storage');

Page({
  data: {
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
    showHistoryPopup: false
  },

  onLoad(options) {
    getSafeAreaMetrics(80).then((metrics) => {
      this.setData({
        safeAreaBottom: metrics.safeAreaBottom,
        containerPaddingBottom: metrics.containerPaddingBottom
      });
    });

    // 兼容旧版首页带参分享链接，直接转发到独立结果页
    if (options && options.url) {
      wx.navigateTo({
        url: `/pages/result/result?url=${options.url}&fromShare=1`
      });
    }
  },

  onShow() {
    const shouldShowPaste = !this.data.isLoading && !this.data.inputValue.trim();
    this.setData({ showPasteButton: shouldShowPaste });
    this.refreshHistoryState();
  },

  onHide() {
    // 页面隐藏后再静默收起抽屉，避免跳转详情页转场时抢占渲染帧
    if (this.data.showHistoryPopup) {
      this.setData({ showHistoryPopup: false });
    }
  },

  refreshHistoryState(nextList) {
    const list = Array.isArray(nextList) ? nextList : getHistoryList();
    const starredCount = list.filter((item) => item.starred).length;
    const displayedHistory = this.data.historyTab === 'starred'
      ? list.filter((item) => item.starred)
      : list;

    this.setData({
      historyList: list,
      starredCount,
      displayedHistory
    });
  },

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
        this.setData({
          inputValue: extractedUrl || clipboardData,
          showPasteButton: false,
          statusMessage: '',
          errorType: ''
        }, () => {
          wx.showToast({ title: extractedUrl ? '已识别链接' : '已粘贴', icon: 'none', duration: 1000 });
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
    const cachedResult = getCachedExtractResult(urlToExtract, { ignoreTtl: false });
    if (cachedResult) {
      // 命中本地缓存时直接置顶历史并秒进独立结果页
      this.refreshHistoryState(saveHistoryItem({
        title: cleanPodcastTitle(cachedResult.title),
        url: cachedResult.m4aUrl,
        sourceUrl: urlToExtract,
        cover: cachedResult.cover,
        podcastName: cachedResult.podcastName,
        platform: cachedResult.platform || platformInfo.platform,
        platformLabel: cachedResult.platformLabel || platformInfo.platformLabel
      }));
      this.setData({ inputValue: '', showPasteButton: true, statusMessage: '', errorType: '' });
      wx.navigateTo({ url: `/pages/result/result?url=${encodeURIComponent(urlToExtract)}` });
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
        const cleanTitle = cleanPodcastTitle(title);

        setCachedExtractResult(urlToExtract, {
          m4aUrl,
          title: cleanTitle,
          cover: cover || '',
          shownote: shownote || '',
          podcastName: podcastName || '',
          platform: resolvedPlatform,
          platformLabel: resolvedInfo.platformLabel || platformInfo.platformLabel,
          highlightReady: false,
          highlightQuote: '',
          highlightSummary: '',
          highlightTags: []
        });

        this.refreshHistoryState(saveHistoryItem({
          title: cleanTitle,
          url: m4aUrl,
          sourceUrl: urlToExtract,
          cover: cover || '',
          podcastName: podcastName || '',
          platform: resolvedPlatform,
          platformLabel: resolvedInfo.platformLabel || platformInfo.platformLabel
        }));

        this.setData({
          inputValue: '',
          showPasteButton: true,
          statusMessage: '',
          errorType: ''
        });

        wx.navigateTo({
          url: `/pages/result/result?url=${encodeURIComponent(urlToExtract)}`
        });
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

  // --- 剪藏夹交互 ---
  onShowHistory() {
    // onShow 已同步好剪藏数据，这里仅做单次 setData 驱动预挂载抽屉秒开
    if (!this.data.showHistoryPopup) {
      this.setData({ showHistoryPopup: true });
    }
  },

  onCloseHistory() {
    this.setData({ showHistoryPopup: false });
  },

  preventClose() {},

  onSwitchHistoryTab(e) {
    const tab = e.currentTarget.dataset.tab === 'starred' ? 'starred' : 'all';
    const list = this.data.historyList;
    this.setData({
      historyTab: tab,
      displayedHistory: tab === 'starred' ? list.filter((item) => item.starred) : list
    });
  },

  onOpenHistoryItem(e) {
    const { key } = e.currentTarget.dataset;
    const item = this.data.historyList.find((x) => x.key === key);
    if (!item) return;

    if (item.sourceUrl) {
      wx.navigateTo({
        url: `/pages/result/result?url=${encodeURIComponent(item.sourceUrl)}`
      });
      return;
    }

    // 兼容早期仅保存了音频直链的历史记录
    const query = `m4a=${encodeURIComponent(item.url)}&title=${encodeURIComponent(item.title)}&platformLabel=${encodeURIComponent(item.platformLabel || '播客')}&cover=${encodeURIComponent(item.cover || '')}`;
    wx.navigateTo({ url: `/pages/result/result?${query}` });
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
    this.refreshHistoryState(list);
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
            this.setData({ showHistoryPopup: false });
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
          this.setData({ showHistoryPopup: false });
          wx.showToast({ title: '已清空', icon: 'none' });
        }
      }
    });
  },

  onShareAppMessage() {
    return {
      title: '摘星译：支持小宇宙、喜马拉雅与 Apple 播客，一键提取音频与高光笔记！',
      path: '/pages/index/index'
    };
  },

  onShareTimeline() {
    return {
      title: '摘星译：播客音频提取与高光笔记工具',
      query: ''
    };
  }
});
