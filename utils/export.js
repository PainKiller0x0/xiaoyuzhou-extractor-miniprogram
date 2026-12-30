// utils/export.js - 结构化 Markdown 播客笔记导出工具

/**
 * 将播客信息与高光内容导出为 Markdown 笔记（适配 Obsidian / Notion / Flomo / 飞书文档）
 * @param {object} data 播客数据
 * @returns {string}
 */
function buildMarkdownNote(data = {}) {
  const sections = [];
  const title = (data.title || '未知播客标题').trim();
  sections.push(`# ${title}`);

  const metaLines = [];
  if (data.platformLabel) metaLines.push(`- 平台：${data.platformLabel}`);
  if (data.podcastName) metaLines.push(`- 节目：${data.podcastName}`);
  if (data.sourceUrl) metaLines.push(`- 原链接：${data.sourceUrl}`);
  if (data.resultUrl) metaLines.push(`- 音频直链：${data.resultUrl}`);
  if (metaLines.length > 0) {
    sections.push(metaLines.join('\n'));
  }

  const quote = (data.highlightQuote || '').trim();
  const summary = (data.highlightSummary || '').trim();
  const tags = Array.isArray(data.highlightTags) ? data.highlightTags.filter(Boolean) : [];
  if (quote || summary || tags.length > 0) {
    const hlLines = ['## 本期高光'];
    if (quote) hlLines.push(`> ${quote}`);
    if (summary) hlLines.push(summary);
    if (tags.length > 0) hlLines.push(tags.map((t) => `#${t}`).join(' '));
    sections.push(hlLines.join('\n\n'));
  }

  const shownote = (data.shownote || '').trim();
  if (shownote) {
    sections.push(`## 原始简介\n\n${shownote}`);
  }

  sections.push('---\n由「摘星译」整理生成');
  return sections.join('\n\n');
}

/**
 * 将播客高光导出为精简卡片笔记（适配 Flomo / 微信备忘录）
 * @param {object} data 播客数据
 * @returns {string}
 */
function buildFlomoNote(data = {}) {
  const blocks = [];
  const quote = (data.highlightQuote || '').trim();
  const summary = (data.highlightSummary || '').trim();
  const title = (data.title || '未知播客标题').trim();
  const rawTags = Array.isArray(data.highlightTags) ? data.highlightTags.filter(Boolean) : [];

  if (quote) blocks.push(`「${quote}」`);
  if (summary) blocks.push(summary);

  const sourceLines = [`🎧 ${title}`];
  if (data.sourceUrl) sourceLines.push(data.sourceUrl);
  blocks.push(sourceLines.join('\n'));

  const tagSet = new Set(rawTags.map((t) => String(t).trim()).filter(Boolean));
  tagSet.add('播客笔记');
  blocks.push(Array.from(tagSet).map((t) => `#${t}`).join(' '));

  return blocks.join('\n\n');
}

module.exports = {
  buildMarkdownNote,
  buildFlomoNote
};
