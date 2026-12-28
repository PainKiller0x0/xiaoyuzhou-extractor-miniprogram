// utils/storage.js - 剪藏夹历史记录、收藏与本地缓存管理（兼容旧版存储键）

const { formatHistoryTime, cleanPodcastTitle, extractEpisodeUrl } = require('./podcast');

const HISTORY_KEY = 'zxy_extract_history';
const MAX_HISTORY = 50;
// 普通剪藏缓存延长至 7 天，收藏条目永不过期秒开
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function normalizeCacheUrl(url) {
  if (!url) return '';
  return extractEpisodeUrl(url) || url;
}

function getExtractCacheKey(url) {
  return `zxy_extract_cache_v2:${normalizeCacheUrl(url)}`;
}

function getItemKey(item) {
  return (item && (item.sourceUrl || item.url)) || '';
}

function normalizeHistoryItem(item) {
  if (!item || (!item.sourceUrl && !item.url)) return null;
  const normalizedSourceUrl = item.sourceUrl
    ? (extractEpisodeUrl(item.sourceUrl) || item.sourceUrl)
    : '';
  const key = normalizedSourceUrl || item.url || '';
  return {
    key,
    title: cleanPodcastTitle(item.title || '未知播客标题'),
    url: item.url || '',
    sourceUrl: normalizedSourceUrl,
    cover: item.cover || '',
    podcastName: item.podcastName || '',
    platform: item.platform || '',
    platformLabel: item.platformLabel || '播客',
    time: item.time || '',
    starred: Boolean(item.starred)
  };
}

/**
 * 合并同一单集的重复记录（归一化 sourceUrl 或音频直链相同时视为同一期，保留收藏状态）
 * @param {Array<object>} items 已规范化且按新到旧排序的列表
 * @returns {Array<object>}
 */
function dedupeHistoryList(items) {
  const result = [];
  for (const item of items) {
    if (!item) continue;
    const existing = result.find((kept) =>
      (item.sourceUrl && kept.sourceUrl && item.sourceUrl === kept.sourceUrl) ||
      (item.url && kept.url && item.url === kept.url) ||
      (item.key && kept.key && item.key === kept.key)
    );
    if (existing) {
      existing.starred = existing.starred || item.starred;
      if (!existing.sourceUrl && item.sourceUrl) {
        existing.sourceUrl = item.sourceUrl;
        existing.key = item.sourceUrl;
      }
      if (!existing.cover && item.cover) existing.cover = item.cover;
      if (!existing.podcastName && item.podcastName) existing.podcastName = item.podcastName;
      if (!existing.platform && item.platform) existing.platform = item.platform;
      if (existing.platformLabel === '播客' && item.platformLabel) existing.platformLabel = item.platformLabel;
      if (!existing.time && item.time) existing.time = item.time;
    } else {
      result.push(Object.assign({}, item));
    }
  }
  return result;
}

/**
 * 读取并规范化剪藏历史列表（自动合并历史遗留的带参重复条目）
 * @returns {Array<object>}
 */
function getHistoryList() {
  try {
    const raw = wx.getStorageSync(HISTORY_KEY) || [];
    if (!Array.isArray(raw)) return [];
    const normalized = raw.map(normalizeHistoryItem).filter(Boolean);
    const deduped = dedupeHistoryList(normalized);
    if (deduped.length !== raw.length) {
      writeHistoryList(deduped);
    }
    return deduped;
  } catch (e) {
    return [];
  }
}

function writeHistoryList(list) {
  try {
    wx.setStorageSync(HISTORY_KEY, list);
  } catch (e) {}
  return list;
}

/**
 * 保存/置顶一条剪藏记录，保留已有收藏状态；超出上限时优先保留所有收藏记录
 * @param {object} entry 条目信息
 * @param {{keepExistingTime?: boolean}} options 可选配置（keepExistingTime 为 true 时沿用已有记录时间）
 * @returns {Array<object>} 更新后的列表
 */
function saveHistoryItem(entry, options = {}) {
  const list = getHistoryList();
  const normalizedEntry = normalizeHistoryItem(entry);
  if (!normalizedEntry) return list;

  // 查找已存在的同一单集记录，避免切换收藏等操作丢失原始提取时间
  const existingMatch = list.find((kept) =>
    (normalizedEntry.sourceUrl && kept.sourceUrl && normalizedEntry.sourceUrl === kept.sourceUrl) ||
    (normalizedEntry.url && kept.url && normalizedEntry.url === kept.url) ||
    (normalizedEntry.key && kept.key && normalizedEntry.key === kept.key)
  );
  if (!normalizedEntry.time) {
    if (options.keepExistingTime && existingMatch && existingMatch.time) {
      normalizedEntry.time = existingMatch.time;
    } else {
      normalizedEntry.time = formatHistoryTime(new Date());
    }
  }

  const merged = dedupeHistoryList([normalizedEntry, ...list]);
  if (merged.length > MAX_HISTORY) {
    const starredItems = merged.filter((item) => item.starred);
    const normalItems = merged.filter((item) => !item.starred);
    const remainNormalCount = Math.max(0, MAX_HISTORY - starredItems.length);
    const keepNormalSet = new Set(normalItems.slice(0, remainNormalCount).map((item) => item.key));
    return writeHistoryList(
      merged.filter((item) => item.starred || keepNormalSet.has(item.key))
    );
  }

  return writeHistoryList(merged);
}

/**
 * 判断某条记录是否已收藏
 * @param {string} key 条目 key（sourceUrl || url）
 * @returns {boolean}
 */
function isItemStarred(key) {
  if (!key) return false;
  const normalizedKey = extractEpisodeUrl(key) || key;
  return getHistoryList().some((item) => (item.key === normalizedKey || item.url === key) && item.starred);
}

/**
 * 切换某条剪藏记录的收藏状态
 * @param {string} key 条目 key
 * @returns {{list: Array<object>, starred: boolean}}
 */
function toggleHistoryStar(key) {
  const normalizedKey = extractEpisodeUrl(key) || key;
  let starred = false;
  const list = getHistoryList().map((item) => {
    if (item.key === normalizedKey || item.url === key) {
      starred = !item.starred;
      return Object.assign({}, item, { starred });
    }
    return item;
  });
  writeHistoryList(list);
  return { list, starred };
}

/**
 * 删除单条剪藏记录并清理其本地缓存
 * @param {string} key 条目 key
 * @returns {Array<object>}
 */
function removeHistoryItem(key) {
  const list = getHistoryList();
  const target = list.find((item) => item.key === key);
  const nextList = list.filter((item) => item.key !== key);
  if (target && target.sourceUrl) {
    try {
      wx.removeStorageSync(getExtractCacheKey(target.sourceUrl));
    } catch (e) {}
  }
  return writeHistoryList(nextList);
}

/**
 * 清空历史记录（支持保留已收藏条目）
 * @param {{keepStarred?: boolean}} options
 * @returns {Array<object>}
 */
function clearHistory(options = {}) {
  const keepStarred = options.keepStarred !== false;
  const list = getHistoryList();
  if (keepStarred) {
    const nextList = list.filter((item) => item.starred);
    list.filter((item) => !item.starred).forEach((item) => {
      if (item.sourceUrl) {
        try {
          wx.removeStorageSync(getExtractCacheKey(item.sourceUrl));
        } catch (e) {}
      }
    });
    return writeHistoryList(nextList);
  }

  list.forEach((item) => {
    if (item.sourceUrl) {
      try {
        wx.removeStorageSync(getExtractCacheKey(item.sourceUrl));
      } catch (e) {}
    }
  });
  try {
    wx.removeStorageSync(HISTORY_KEY);
  } catch (e) {}
  return [];
}

/**
 * 读取本地单集缓存（收藏条目可忽略过期时间）
 * @param {string} url 单集原始链接
 * @param {{ignoreTtl?: boolean}} options
 * @returns {object|null}
 */
function getCachedExtractResult(url, options = {}) {
  if (!url) return null;
  try {
    const cached = wx.getStorageSync(getExtractCacheKey(url));
    if (!cached || !cached.data || !cached.createdAt) return null;
    if (cached.schemaVersion !== 2) {
      wx.removeStorageSync(getExtractCacheKey(url));
      return null;
    }

    const skipTtl = Boolean(options.ignoreTtl);
    if (!skipTtl && Date.now() - cached.createdAt > CACHE_TTL_MS) {
      wx.removeStorageSync(getExtractCacheKey(url));
      return null;
    }

    return cached.data;
  } catch (e) {
    return null;
  }
}

/**
 * 写入本地单集缓存
 * @param {string} url 单集原始链接
 * @param {object} data 缓存数据
 */
function setCachedExtractResult(url, data) {
  if (!url || !data || !data.m4aUrl) return;
  try {
    wx.setStorageSync(getExtractCacheKey(url), {
      schemaVersion: 2,
      createdAt: Date.now(),
      data
    });
  } catch (e) {}
}

module.exports = {
  HISTORY_KEY,
  MAX_HISTORY,
  getItemKey,
  getHistoryList,
  saveHistoryItem,
  isItemStarred,
  toggleHistoryStar,
  removeHistoryItem,
  clearHistory,
  getCachedExtractResult,
  setCachedExtractResult
};
