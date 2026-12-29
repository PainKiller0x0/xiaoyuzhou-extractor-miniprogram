// utils/poster.js - 海报 2.5 渲染引擎（3 套主题 × 金句卡/知识卡 × 动态高度 × 避头标点）

const POSTER_TEMPLATES = [
  { id: 'clean', name: '清爽' },
  { id: 'dark', name: '夜读' },
  { id: 'warm', name: '暖纸' }
];

const POSTER_MODES = [
  { id: 'quote', name: '金句卡' },
  { id: 'card', name: '知识卡' }
];

const POSTER_THEMES = {
  clean: {
    outerStart: '#f8f9fa',
    outerEnd: '#eef2f5',
    cardBg: '#ffffff',
    titleColor: '#1c2833',
    quoteBg: '#f4f9fb',
    summaryBg: '#f8fafc',
    summaryLabel: '#2c3e50',
    summaryText: '#4a5a6a',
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
    summaryBg: '#24313f',
    summaryLabel: '#e2edf7',
    summaryText: '#b8c8d8',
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
    summaryBg: '#fbf4e7',
    summaryLabel: '#5c4427',
    summaryText: '#594630',
    accent: '#d9973f',
    quoteMark: '#f2d8aa',
    quoteText: '#2c231b',
    tagText: '#785832',
    tagBg: '#f8ead2',
    divider: '#eadcc8',
    footerPrimary: '#8b6a42',
    footerSecondary: '#b79b78'
  }
};

// 中文避头标点正则，避免逗号、句号等标点落在行首
const NO_LINE_START_REGEX = /^[，。！？、；：）》】”’,.!?;:\])]/;

// 远程封面本地临时路径内存缓存（最多保留 20 条），切换主题/版式时免重复下载
const REMOTE_IMAGE_LOCAL_CACHE = new Map();
const MAX_IMAGE_CACHE_SIZE = 20;

function setRemoteImageCache(src, localPath) {
  if (!src || !localPath) return;
  if (REMOTE_IMAGE_LOCAL_CACHE.has(src)) {
    REMOTE_IMAGE_LOCAL_CACHE.delete(src);
  }
  REMOTE_IMAGE_LOCAL_CACHE.set(src, localPath);
  if (REMOTE_IMAGE_LOCAL_CACHE.size > MAX_IMAGE_CACHE_SIZE) {
    const oldestKey = REMOTE_IMAGE_LOCAL_CACHE.keys().next().value;
    REMOTE_IMAGE_LOCAL_CACHE.delete(oldestKey);
  }
}

function wrapTextWithPunctuation(ctx, text, maxWidth, maxLines = 0) {
  const input = String(text || '').replace(/\r/g, '').trim();
  if (!input) return [];

  const lines = [];
  let line = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '\n') {
      lines.push(line);
      line = '';
      if (maxLines > 0 && lines.length >= maxLines) break;
      continue;
    }

    const testLine = line + ch;
    if (ctx.measureText(testLine).width > maxWidth && line.length > 0) {
      if (NO_LINE_START_REGEX.test(ch) && line.length > 1) {
        lines.push(line.slice(0, -1));
        line = line.slice(-1) + ch;
      } else {
        lines.push(line);
        line = ch;
      }
      if (maxLines > 0 && lines.length >= maxLines) {
        break;
      }
    } else {
      line = testLine;
    }
  }

  if (line && (maxLines === 0 || lines.length < maxLines)) {
    lines.push(line);
  } else if (maxLines > 0 && lines.length >= maxLines && line) {
    // 若超出最大行数则给最后一行补省略号
    let last = lines[maxLines - 1];
    while (last.length > 0 && ctx.measureText(last + '...').width > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[maxLines - 1] = last + '...';
  }
  return lines;
}

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  ctx.arc(x + w - r, y + r, r, Math.PI * 1.5, Math.PI * 2);
  ctx.arc(x + w - r, y + h - r, r, 0, Math.PI * 0.5);
  ctx.arc(x + r, y + h - r, r, Math.PI * 0.5, Math.PI);
  ctx.closePath();
}

function loadCanvasImage(canvas, src) {
  return new Promise((resolve) => {
    const createAndLoad = (targetSrc, onFail) => {
      const img = canvas.createImage();
      img.onload = () => resolve(img);
      img.onerror = () => {
        if (typeof onFail === 'function') {
          onFail();
        } else {
          resolve(null);
        }
      };
      img.src = targetSrc;
    };

    const fetchRemoteAndLoad = () => {
      wx.getImageInfo({
        src,
        success: (info) => {
          const localPath = info.path || src;
          if (info.path) setRemoteImageCache(src, info.path);
          createAndLoad(localPath);
        },
        fail: () => createAndLoad(src)
      });
    };

    if (typeof src === 'string' && /^https?:\/\//i.test(src) && typeof wx.getImageInfo === 'function') {
      const cachedPath = REMOTE_IMAGE_LOCAL_CACHE.get(src);
      if (cachedPath) {
        // 优先使用本地缓存路径，若临时文件被系统清理则回退重新下载
        createAndLoad(cachedPath, () => {
          REMOTE_IMAGE_LOCAL_CACHE.delete(src);
          fetchRemoteAndLoad();
        });
        return;
      }
      fetchRemoteAndLoad();
    } else {
      createAndLoad(src);
    }
  });
}

/**
 * 绘制海报并导出临时 PNG 文件路径
 * @param {object} options 绘制参数
 * @returns {Promise<{tempFilePath: string, width: number, height: number}>}
 */
async function drawPosterToTempFile(options) {
  const {
    canvas,
    themeId = 'clean',
    mode = 'quote',
    podcastCover = '',
    podcastTitle = '',
    highlightQuote = '',
    highlightSummary = '',
    highlightTags = [],
    showQrCode = true
  } = options;

  if (!canvas) {
    throw new Error('未找到 Canvas 节点');
  }

  const theme = POSTER_THEMES[themeId] || POSTER_THEMES.clean;
  const ctx = canvas.getContext('2d');
  const width = 750;
  canvas.width = width;

  const outerPaddingX = 25;
  const outerPaddingY = 30;
  const coverSize = mode === 'card' ? 230 : 280;
  const coverX = (width - coverSize) / 2;
  const coverY = outerPaddingY + (mode === 'card' ? 92 : 120);
  const coverRadius = 36;

  // 1. 预计算标题最多 2 行居中折行（动态下移金句框避免重叠）
  const title = podcastTitle || '播客推荐';
  const titleMaxWidth = 590;
  const titleLineHeight = 48;
  const titleStartY = coverY + coverSize + 72;
  ctx.font = 'bold 34px sans-serif';
  const titleLines = wrapTextWithPunctuation(ctx, title, titleMaxWidth, 2);
  const titleBottomY = titleStartY + Math.max(0, titleLines.length - 1) * titleLineHeight + 12;

  // 2. 预计算金句折行与高度
  let quoteText = (highlightQuote || '这是一期直击灵魂的播客，等待你的倾听。').trim();
  if (!/[。！？.!?”’]$/.test(quoteText)) {
    quoteText += '。';
  }
  const boxX = 60;
  const boxWidth = 630;
  const boxY = titleBottomY + (mode === 'card' ? 46 : 56);
  const quoteMaxWidth = 460;
  const boxInnerMargin = 85;
  const quoteFontSize = mode === 'card' ? 38 : 42;
  const quoteLineHeight = mode === 'card' ? 62 : 72;
  const boxPaddingY = mode === 'card' ? 64 : 80;

  ctx.font = `bold ${quoteFontSize}px sans-serif`;
  const quoteLines = wrapTextWithPunctuation(ctx, quoteText, quoteMaxWidth);
  const quoteTextHeight = (quoteLines.length - 1) * quoteLineHeight + quoteFontSize;
  const boxHeight = boxPaddingY * 2 + quoteTextHeight;

  let contentBottomY = boxY + boxHeight;

  // 3. 知识卡模式：预计算「核心要点」区域
  let summaryBlock = null;
  const cleanedSummary = (highlightSummary || '').trim();
  if (mode === 'card' && cleanedSummary) {
    const sumX = 60;
    const sumWidth = 630;
    const sumY = contentBottomY + 34;
    const sumPaddingX = 36;
    const sumPaddingTop = 34;
    const sumPaddingBottom = 34;
    const sumLabelSize = 26;
    const sumFontSize = 28;
    const sumLineHeight = 46;
    ctx.font = `${sumFontSize}px sans-serif`;
    const sumLines = wrapTextWithPunctuation(ctx, cleanedSummary, sumWidth - sumPaddingX * 2, 6);
    const sumTextHeight = sumLines.length > 0
      ? (sumLines.length - 1) * sumLineHeight + sumFontSize
      : 0;
    const sumHeight = sumPaddingTop + sumLabelSize + 20 + sumTextHeight + sumPaddingBottom;
    summaryBlock = {
      x: sumX,
      y: sumY,
      w: sumWidth,
      h: sumHeight,
      paddingX: sumPaddingX,
      paddingTop: sumPaddingTop,
      labelSize: sumLabelSize,
      fontSize: sumFontSize,
      lineHeight: sumLineHeight,
      lines: sumLines
    };
    contentBottomY = sumY + sumHeight;
  }

  // 4. 预计算标签折行布局
  const tagLayouts = [];
  const tags = Array.isArray(highlightTags) ? highlightTags.filter(Boolean) : [];
  if (tags.length > 0) {
    const tagPaddingX = 16;
    const tagPaddingY = 8;
    const tagGap = 16;
    const tagH = 22 + tagPaddingY * 2;
    const tagsAreaY = contentBottomY + 38;
    let currentTagX = boxX + 32;
    let currentTagY = tagsAreaY + tagPaddingY;
    ctx.font = '22px sans-serif';

    tags.forEach((tagText) => {
      const fullTagText = `#${tagText}`;
      const textWidth = ctx.measureText(fullTagText).width;
      const tagW = textWidth + tagPaddingX * 2;
      if (currentTagX + tagW > boxX + boxWidth - 32 && currentTagX > boxX + 32) {
        currentTagX = boxX + 32;
        currentTagY += tagH + tagGap;
      }
      tagLayouts.push({ text: fullTagText, x: currentTagX, centerY: currentTagY, w: tagW, h: tagH });
      contentBottomY = Math.max(contentBottomY, currentTagY + tagH / 2);
      currentTagX += tagW + tagGap;
    });
  }

  // 5. 动态计算分割线与画布总高度（支持含二维码 / 无二维码两种落款）
  const dividerY = showQrCode
    ? Math.max(1100, Math.ceil(contentBottomY + 60))
    : Math.max(960, Math.ceil(contentBottomY + 52));
  const finalHeight = showQrCode ? (dividerY + 234) : (dividerY + 132);
  canvas.height = finalHeight;

  // 外层圆角底板与渐变背景
  ctx.clearRect(0, 0, width, finalHeight);
  ctx.save();
  drawRoundRect(ctx, 0, 0, width, finalHeight, 48);
  ctx.clip();

  const grd = ctx.createLinearGradient(0, 0, 0, finalHeight);
  grd.addColorStop(0, theme.outerStart);
  grd.addColorStop(1, theme.outerEnd);
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, width, finalHeight);

  // 内置卡片 + 阴影
  const innerCardWidth = width - outerPaddingX * 2;
  const innerCardRadius = 36;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.05)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 10;
  drawRoundRect(ctx, outerPaddingX, outerPaddingY, innerCardWidth, finalHeight - outerPaddingY * 2, innerCardRadius);
  ctx.fillStyle = theme.cardBg;
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundRect(ctx, outerPaddingX, outerPaddingY, innerCardWidth, finalHeight - outerPaddingY * 2, innerCardRadius);
  ctx.clip();

  // 绘制播客封面
  if (podcastCover) {
    const coverImg = await loadCanvasImage(canvas, podcastCover);
    if (coverImg) {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.08)';
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 15;
      drawRoundRect(ctx, coverX, coverY, coverSize, coverSize, coverRadius);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundRect(ctx, coverX, coverY, coverSize, coverSize, coverRadius);
      ctx.clip();
      ctx.drawImage(coverImg, coverX, coverY, coverSize, coverSize);
      ctx.restore();
    }
  }

  // 绘制播客标题（最多 2 行居中）
  ctx.fillStyle = theme.titleColor;
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  titleLines.forEach((lineText, idx) => {
    ctx.fillText(lineText, width / 2, titleStartY + idx * titleLineHeight);
  });

  // 绘制金句卡片
  ctx.fillStyle = theme.quoteBg;
  drawRoundRect(ctx, boxX, boxY, boxWidth, boxHeight, 24);
  ctx.fill();

  ctx.save();
  drawRoundRect(ctx, boxX, boxY, boxWidth, boxHeight, 24);
  ctx.clip();
  ctx.fillStyle = theme.accent;
  ctx.fillRect(boxX, boxY, 12, boxHeight);
  ctx.restore();

  ctx.fillStyle = theme.quoteMark;
  ctx.font = 'bold 104px sans-serif';
  const quoteMargin = 35;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('“', boxX + quoteMargin, boxY + 20);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText('”', boxX + boxWidth - quoteMargin, boxY + boxHeight - 4);

  ctx.fillStyle = theme.quoteText;
  ctx.font = `bold ${quoteFontSize}px sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  let currentY = boxY + boxPaddingY;
  quoteLines.forEach((textLine) => {
    ctx.fillText(textLine, boxX + boxInnerMargin, currentY);
    currentY += quoteLineHeight;
  });
  ctx.textBaseline = 'alphabetic';

  // 知识卡模式：绘制核心要点块
  if (summaryBlock) {
    ctx.fillStyle = theme.summaryBg;
    drawRoundRect(ctx, summaryBlock.x, summaryBlock.y, summaryBlock.w, summaryBlock.h, 20);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = theme.summaryLabel;
    ctx.font = `bold ${summaryBlock.labelSize}px sans-serif`;
    ctx.fillText('核心要点', summaryBlock.x + summaryBlock.paddingX, summaryBlock.y + summaryBlock.paddingTop);

    ctx.fillStyle = theme.summaryText;
    ctx.font = `${summaryBlock.fontSize}px sans-serif`;
    let sy = summaryBlock.y + summaryBlock.paddingTop + summaryBlock.labelSize + 20;
    summaryBlock.lines.forEach((lineText) => {
      ctx.fillText(lineText, summaryBlock.x + summaryBlock.paddingX, sy);
      sy += summaryBlock.lineHeight;
    });
    ctx.textBaseline = 'alphabetic';
  }

  // 绘制标签
  if (tagLayouts.length > 0) {
    ctx.textBaseline = 'middle';
    ctx.font = '22px sans-serif';
    tagLayouts.forEach((tag) => {
      drawRoundRect(ctx, tag.x, tag.centerY - tag.h / 2, tag.w, tag.h, 10);
      ctx.fillStyle = theme.tagBg;
      ctx.fill();

      ctx.fillStyle = theme.tagText;
      ctx.textAlign = 'center';
      ctx.fillText(tag.text, tag.x + tag.w / 2, tag.centerY);
    });
    ctx.textBaseline = 'alphabetic';
  }

  // 底部分割线与品牌落款（可切换是否包含二维码）
  ctx.beginPath();
  ctx.moveTo(60, dividerY);
  ctx.lineTo(690, dividerY);
  ctx.strokeStyle = theme.divider;
  ctx.lineWidth = 2;
  ctx.stroke();

  if (showQrCode) {
    ctx.fillStyle = theme.footerPrimary;
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('摘星译 · 收录宇宙絮语', 60, dividerY + 75);
    ctx.font = '24px sans-serif';
    ctx.fillStyle = theme.footerSecondary;
    ctx.fillText('长按扫码，一键提取音频与高光笔记', 60, dividerY + 125);

    const qrCodeImg = await loadCanvasImage(canvas, '/images/qrcode.png');
    if (qrCodeImg) {
      ctx.drawImage(qrCodeImg, 540, dividerY + 30, 140, 140);
    }
  } else {
    ctx.fillStyle = theme.footerPrimary;
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('摘星译 · 收录宇宙絮语', width / 2, dividerY + 72);
  }

  ctx.restore();
  ctx.restore();

  const tempFilePath = await new Promise((resolve, reject) => {
    wx.canvasToTempFilePath({
      canvas,
      width,
      height: finalHeight,
      destWidth: width,
      destHeight: finalHeight,
      fileType: 'png',
      success: (res) => resolve(res.tempFilePath),
      fail: reject
    });
  });

  return { tempFilePath, width, height: finalHeight };
}

/**
 * 保存海报至系统相册，授权被拒时优雅降级为打开设置或预览长按保存
 * @param {string} tempFilePath 临时 PNG 路径
 */
function savePosterToAlbum(tempFilePath) {
  return new Promise((resolve) => {
    wx.saveImageToPhotosAlbum({
      filePath: tempFilePath,
      success: () => {
        wx.showToast({ title: '已保存到相册', icon: 'success', duration: 1500 });
        resolve({ saved: true });
      },
      fail: (err) => {
        const msg = (err && err.errMsg) || '';
        if (msg.includes('cancel')) {
          resolve({ saved: false, cancelled: true });
          return;
        }
        if (msg.includes('auth deny') || msg.includes('auth denied') || msg.includes('authorize')) {
          wx.showModal({
            title: '需要相册权限',
            content: '请在设置中开启相册保存权限，或点击「预览长按」手动保存海报。',
            confirmText: '去设置',
            cancelText: '预览长按',
            success: (modalRes) => {
              if (modalRes.confirm) {
                wx.openSetting({});
              } else {
                wx.previewImage({ urls: [tempFilePath], current: tempFilePath });
              }
              resolve({ saved: false, denied: true });
            }
          });
          return;
        }
        wx.previewImage({ urls: [tempFilePath], current: tempFilePath });
        resolve({ saved: false, fallbackPreview: true });
      }
    });
  });
}

module.exports = {
  POSTER_TEMPLATES,
  POSTER_MODES,
  drawPosterToTempFile,
  savePosterToAlbum
};
