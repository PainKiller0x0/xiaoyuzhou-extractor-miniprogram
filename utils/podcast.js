// utils/podcast.js - 播客链接解析、标题清洗、安全区与环境分流常量工具模块

const PROD_API_BASE = 'https://zhaixingyi.painkiller.top';
const DEV_API_BASE = 'https://zhaixingyi.painkiller.top/dev';
const CLIENT_VERSION = '0.8.2';
const TONGYI_ARTICLE_URL = 'https://mp.weixin.qq.com/s/w8O2PB-8hA5u27T7UuX7oQ';

/**
 * 根据微信运行环境自动分流后端地址：
 * - develop（开发者工具）/ trial（体验版）→ /dev 开发测试线
 * - release（正式版）或异常兜底 → 生产线上线
 * @returns {{envVersion: string, apiEnv: 'dev'|'prod', apiBase: string}}
 */
function resolveApiEnv() {
  let envVersion = 'release';
  try {
    if (typeof wx !== 'undefined' && typeof wx.getAccountInfoSync === 'function') {
      const info = wx.getAccountInfoSync();
      if (info && info.miniProgram && info.miniProgram.envVersion) {
        envVersion = info.miniProgram.envVersion;
      }
    }
  } catch (e) {
    envVersion = 'release';
  }

  if (envVersion === 'develop' || envVersion === 'trial') {
    return { envVersion, apiEnv: 'dev', apiBase: DEV_API_BASE };
  }
  return { envVersion, apiEnv: 'prod', apiBase: PROD_API_BASE };
}

const RUNTIME_API = resolveApiEnv();
const API_BASE = RUNTIME_API.apiBase;
const API_ENV = RUNTIME_API.apiEnv;

/**
 * 清洗小宇宙网页标题末尾冗余后缀（兜底处理未升级的线上后端返回）
 * @param {string} title 原始标题
 * @returns {string}
 */
function cleanPodcastTitle(title) {
  const value = String(title || '').trim();
  if (!value) return '未知播客标题';
  return value
    .replace(/\s*[-|｜]\s*听播客[，,]?\s*上小宇宙\s*$/i, '')
    .replace(/\s*[|｜]\s*小宇宙\s*$/i, '')
    .trim() || '未知播客标题';
}

/**
 * 识别播客平台标识与中文展示标签
 * @param {string} urlOrPlatform URL 或平台标识
 * @returns {{platform: string, platformLabel: string}}
 */
function getPlatformInfo(urlOrPlatform) {
  const value = (urlOrPlatform || '').toLowerCase();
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
}

/**
 * 从输入链接或分享文案中提取多平台播客单集链接
 * 支持：小宇宙、喜马拉雅 FM、Apple 播客
 * @param {string} text 用户输入或剪贴板文本
 * @returns {string}
 */
function extractEpisodeUrl(text) {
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

  // 小宇宙单集链接归一化（去除 ?s=... 分享跟踪参数，避免同一期产生重复缓存与收藏记录）
  const xyzMatch = url.match(/^https?:\/\/(?:www\.)?xiaoyuzhoufm\.com\/episode\/([a-zA-Z0-9_-]+)/i);
  if (xyzMatch && xyzMatch[1]) {
    return `https://www.xiaoyuzhoufm.com/episode/${xyzMatch[1]}`;
  }

  return url;
}

/**
 * 稳定格式化历史记录时间为 YYYY/MM/DD HH:mm
 * @param {Date} date 日期对象
 * @returns {string}
 */
function formatHistoryTime(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * 将秒数格式化为播放时间（MM:SS 或 H:MM:SS）
 * @param {number} seconds 秒数
 * @returns {string}
 */
function formatAudioTime(seconds) {
  const num = Number(seconds);
  if (!Number.isFinite(num) || num <= 0) return '00:00';
  const total = Math.floor(num);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/**
 * 将时间戳字符串（MM:SS 或 H:MM:SS）解析为整数秒，非法返回 null
 * @param {string} timeStr 时间戳字符串
 * @returns {number|null}
 */
function parseTimestampToSeconds(timeStr) {
  const parts = String(timeStr || '').trim().split(':').map((n) => Number(n));
  if (parts.length !== 2 && parts.length !== 3) return null;
  if (parts.some((n) => !Number.isInteger(n) || n < 0)) return null;
  if (parts.length === 2) {
    if (parts[1] >= 60) return null;
    return parts[0] * 60 + parts[1];
  }
  if (parts[1] >= 60 || parts[2] >= 60) return null;
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

/**
 * 解析节目简介（Shownote）中的时间轴章节
 * 支持 03:15 / 01:12:08 以及常见前缀（- / • / · / [ / ⏱ 等）与分隔符
 * @param {string} shownote 节目简介原文
 * @returns {Array<{time: string, text: string}>}
 */
function parseShownoteChapters(shownote) {
  const lines = String(shownote || '').replace(/\r/g, '\n').split('\n');
  const chapters = [];
  const lineRegex = /^\s*(?:[-•·*►▶▪◆★☆📌⏱⏰🎙🎵👉]\s*)?(?:\[|【|\(|（)?((?:\d{1,2}:)?\d{1,2}:\d{2})(?:\]|】|\)|）)?\s*(?:[-–—·:：|｜]\s*|\s+)(.+?)\s*$/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const match = line.match(lineRegex);
    if (!match) continue;

    const timeStr = match[1];
    const text = match[2].trim();
    if (!text) continue;

    // 校验时间合法性（分钟、秒需小于 60）
    const parts = timeStr.split(':').map((n) => Number(n));
    if (parts.some((n) => Number.isNaN(n))) continue;
    if (parts.length === 2 && (parts[0] > 99 || parts[1] >= 60)) continue;
    if (parts.length === 3 && (parts[0] > 23 || parts[1] >= 60 || parts[2] >= 60)) continue;

    const last = chapters[chapters.length - 1];
    if (last && last.time === timeStr && last.text === text) continue;

    chapters.push({ time: timeStr, text });
    if (chapters.length >= 50) break;
  }

  return chapters;
}

/**
 * 构造原始简介折叠预览与时间轴章节状态
 * @param {string} shownote 节目简介
 */
function buildShownoteState(shownote) {
  const cleanedShownote = (shownote || '').trim();
  const previewLimit = 120;
  const shownoteChapters = parseShownoteChapters(cleanedShownote);
  const shownoteHasChapters = shownoteChapters.length >= 2;
  const shownoteChaptersPreview = shownoteHasChapters ? shownoteChapters.slice(0, 4) : [];
  return {
    shownote: cleanedShownote,
    shownotePreview: cleanedShownote.length > previewLimit
      ? cleanedShownote.slice(0, previewLimit) + '...'
      : cleanedShownote,
    shownoteChapters,
    shownoteChaptersPreview,
    shownoteHasChapters,
    shownoteCanExpand: cleanedShownote.length > previewLimit || shownoteChapters.length > 4 || shownoteHasChapters,
    shownoteExpanded: false
  };
}

function computeSafeAreaMetrics(res, extraBottomSpacing = 120) {
  const screenWidth = res && res.screenWidth ? res.screenWidth : 0;
  const safeAreaBottomPx = (res && res.safeArea && res.screenHeight)
    ? Math.max(0, res.screenHeight - res.safeArea.bottom)
    : 0;
  const safeAreaBottomRpx = screenWidth > 0 ? safeAreaBottomPx * (750 / screenWidth) : 10;
  const barHeightRpx = 128;
  return {
    safeAreaBottom: safeAreaBottomRpx,
    containerPaddingBottom: barHeightRpx + safeAreaBottomRpx + extraBottomSpacing,
    windowHeight: (res && res.windowHeight) ? res.windowHeight : 667
  };
}

/**
 * 同步计算底部安全区与容器留白（供 onLoad 首帧合并 setData，避免闪跳）
 * @param {number} extraBottomSpacing 底部额外呼吸空间（rpx）
 * @returns {{safeAreaBottom: number, containerPaddingBottom: number, windowHeight: number}}
 */
function getSafeAreaMetricsSync(extraBottomSpacing = 120) {
  if (typeof wx.getWindowInfo === 'function') {
    try {
      return computeSafeAreaMetrics(wx.getWindowInfo(), extraBottomSpacing);
    } catch (e) {}
  }
  if (typeof wx.getSystemInfoSync === 'function') {
    try {
      return computeSafeAreaMetrics(wx.getSystemInfoSync(), extraBottomSpacing);
    } catch (e) {}
  }
  return { safeAreaBottom: 10, containerPaddingBottom: 260, windowHeight: 667 };
}

/**
 * 计算底部安全区与页面容器底部留白
 * @param {number} extraBottomSpacing 底部额外呼吸空间（rpx）
 * @returns {Promise<{safeAreaBottom: number, containerPaddingBottom: number, windowHeight: number}>}
 */
function getSafeAreaMetrics(extraBottomSpacing = 120) {
  if (typeof wx.getWindowInfo === 'function') {
    try {
      return Promise.resolve(computeSafeAreaMetrics(wx.getWindowInfo(), extraBottomSpacing));
    } catch (e) {}
  }

  return new Promise((resolve) => {
    wx.getSystemInfo({
      success: (res) => resolve(computeSafeAreaMetrics(res, extraBottomSpacing)),
      fail: () => resolve({ safeAreaBottom: 10, containerPaddingBottom: 260, windowHeight: 667 })
    });
  });
}

/**
 * 解析逗号/空格/井号分隔的标签字符串
 * @param {string} value 标签文本
 * @returns {string[]}
 */
function parseTagsText(value) {
  return (value || '')
    .split(/[#,\s，、]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 5);
}

module.exports = {
  PROD_API_BASE,
  DEV_API_BASE,
  API_BASE,
  API_ENV,
  resolveApiEnv,
  CLIENT_VERSION,
  TONGYI_ARTICLE_URL,
  cleanPodcastTitle,
  getPlatformInfo,
  extractEpisodeUrl,
  formatHistoryTime,
  formatAudioTime,
  parseTimestampToSeconds,
  parseShownoteChapters,
  buildShownoteState,
  getSafeAreaMetricsSync,
  getSafeAreaMetrics,
  parseTagsText
};
