// pages/index/index.js

// 从输入链接或分享文案中提取规范化的多平台播客单集链接（小宇宙、喜马拉雅、Apple 播客）
function extractEpisodeUrl(rawText) {
  if (typeof rawText !== 'string') return null;
  const xyzMatch = rawText.match(/https?:\/\/(?:www\.)?xiaoyuzhoufm\.com\/episode\/([a-zA-Z0-9_-]+)/i);
  if (xyzMatch && xyzMatch[1]) {
    return `https://www.xiaoyuzhoufm.com/episode/${xyzMatch[1]}`;
  }
  const otherMatch = rawText.match(/https?:\/\/(?:(?:www\.|m\.)?ximalaya\.com|podcasts\.apple\.com)\/[^\s"'<>]+/i);
  if (otherMatch && otherMatch[0]) {
    return otherMatch[0].replace(/[，。！？、；：）》】.,!?;:\])]+$/, '');
  }
  return null;
}

// 稳定格式化历史记录时间为 YYYY/MM/DD HH:mm
function formatHistoryTime(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

Page({
  data: {
    inputValue: '', 
    lastInputValue: '', 
    resultUrl: '',
    podcastTitle: '',
    shownote: '',
    isLoading: false,
    isLoadingHighlights: false,
    highlightError: '',
    statusMessage: '',
    errorType: '', 
    safeAreaBottom: 0, 
    containerPaddingBottom: 0, 
    showPasteButton: true, 
    tongyiGongzhonghaoArticleUrl: 'https://mp.weixin.qq.com/s/w8O2PB-8hA5u27T7UuX7oQ',
    highlightQuote: '',
    highlightSummary: '',
    highlightTags: [],
    podcastCover: '',
    podcastName: '',
    historyList: [], 
    showHistoryPopup: false,
    isGeneratingPoster: false 
  },

  onLoad() {
    this.getSafeAreaInfo();
  },

  onShow() {
      const shouldBeVisible = !this.data.isLoading && !this.data.resultUrl && !this.data.inputValue.trim() && !this.data.errorType;
      this.setData({ showPasteButton: shouldBeVisible });
      this.loadLocalHistory();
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

  getSafeAreaInfo() {
    const applyWindowInfo = (res) => {
      const screenWidth = res && res.screenWidth ? res.screenWidth : 0;
      const safeAreaBottomPx = (res && res.safeArea && res.screenHeight)
        ? Math.max(0, res.screenHeight - res.safeArea.bottom)
        : 0;
      const safeAreaBottomRpx = screenWidth > 0 ? safeAreaBottomPx * (750 / screenWidth) : 10;
      const mainButtonHeight = 108;
      const secondaryAreaHeight = 30 + 40;
      const bottomActionsFixedBasePadding = 20 + 40;
      const maxBottomAreaContentHeight = mainButtonHeight + secondaryAreaHeight;
      const extraBottomSpacing = 60;
      const calculatedContainerPaddingBottom = maxBottomAreaContentHeight + bottomActionsFixedBasePadding + safeAreaBottomRpx + extraBottomSpacing;

      this.setData({
        safeAreaBottom: safeAreaBottomRpx,
        containerPaddingBottom: calculatedContainerPaddingBottom
      });
    };

    // 优先使用新版 wx.getWindowInfo，低版本基础库回退到 wx.getSystemInfo
    if (typeof wx.getWindowInfo === 'function') {
      try {
        applyWindowInfo(wx.getWindowInfo());
        return;
      } catch (e) {}
    }

    wx.getSystemInfo({
      success: (res) => applyWindowInfo(res),
      fail: () => {
        this.setData({ safeAreaBottom: 10, containerPaddingBottom: 350 });
      }
    });
  },

  onPasteLinkTap() {
    wx.getClipboardData({
      success: (res) => {
        const clipboardData = res.data.trim();
        if (clipboardData) {
          this.setData({
            inputValue: clipboardData, showPasteButton: false, statusMessage: '', errorType: '',
          }, () => {
            wx.showToast({ title: '已粘贴', icon: 'none', duration: 1000 });
          });
        } else {
          wx.showToast({ title: '剪贴板没有内容', icon: 'none' });
        }
      },
      fail: () => { wx.showToast({ title: '无法获取剪贴板内容', icon: 'none' }); }
    });
  },

  onExtractTap() {
    const urlToExtract = this.data.inputValue.trim();
    const cleanUrl = extractEpisodeUrl(urlToExtract);
    if (!urlToExtract || !cleanUrl) {
      this.setData({ statusMessage: '链接格式不正确，请输入有效的小宇宙、喜马拉雅或 Apple 播客单集链接。', errorType: 'INVALID_LINK' });
      return;
    }

    this.setData({
      isLoading: true, isLoadingHighlights: false, highlightError: '',
      resultUrl: '', podcastTitle: '', shownote: '',
      highlightQuote: '', highlightSummary: '', highlightTags: [],
      statusMessage: '正在分析链接，请稍候...',
      errorType: '', showPasteButton: false, lastInputValue: cleanUrl,
    });
    
    const serverApiUrl = 'https://zhaixingyi.painkiller.top/api/extractM4a';

    wx.request({
        url: serverApiUrl, method: 'POST', data: { episodeUrl: cleanUrl }, header: { 'content-type': 'application/json' },
        success: (res) => {
            const { success, m4aUrl, title, error, errorCode, cover, shownote, podcastName } = res.data;
            if (success) {
                this.setData({
                  podcastTitle: title || '未知播客标题', podcastCover: cover || '',
                  podcastName: podcastName || '', resultUrl: m4aUrl, shownote: shownote || '',
                  highlightQuote: '', highlightSummary: '', highlightTags: [], highlightError: ''
                });
                this.saveToHistory(title, m4aUrl);

                if (shownote) {
                    this.getHighlights(title, shownote);
                } else {
                    this.setData({ statusMessage: '链接提取成功！但无法生成亮点卡片。', errorType: '' });
                    wx.showToast({ title: '提取成功', icon: 'success', duration: 1500 });
                    this.setData({ isLoading: false }); 
                }
            } else {
                this.setData({ statusMessage: error || '发生未知错误', errorType: errorCode || 'UNKNOWN_ERROR', });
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
    this.setData({ isLoadingHighlights: true, highlightError: '', statusMessage: '正在分析节目简介，生成亮点...' });

    wx.request({
        url: serverApiUrl, method: 'POST', 
        data: { title, shownote, version: '0.6.2' },
        header: { 'content-type': 'application/json' },
        success: (res) => {
            const { success, highlights } = res.data;
            if (success && highlights) {
                this.setData({
                    highlightQuote: highlights.quote || '', highlightSummary: highlights.summary || '',
                    highlightTags: highlights.tags || [], highlightError: '', statusMessage: '亮点卡片生成成功！'
                });
            } else {
                // AI 亮点失败不设置 errorType，以免隐藏底部“复制 · 转写”主按钮
                this.setData({ highlightError: '亮点卡片生成失败，可点击重试', statusMessage: '亮点卡片生成失败，可点击重试' });
            }
        },
        fail: () => {
            this.setData({ highlightError: '亮点卡片服务连接失败，可点击重试', statusMessage: '亮点卡片服务连接失败，可点击重试' });
        },
        complete: () => {
            this.setData({ isLoading: false, isLoadingHighlights: false });
        }
    });
  },

  // 结果页单独重试生成 AI 亮点卡片
  onRetryHighlightsTap() {
    if (this.data.shownote && !this.data.isLoadingHighlights) {
      this.getHighlights(this.data.podcastTitle, this.data.shownote);
    }
  },

  onRetryTap() {
    this.setData({ inputValue: this.data.lastInputValue, statusMessage: '', errorType: '', }, () => { this.onExtractTap(); });
  },
  onFeedbackTap() { wx.navigateTo({ url: '/pages/feedback/feedback' }); },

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
      inputValue: '', resultUrl: '', podcastTitle: '', shownote: '',
      isLoading: false, isLoadingHighlights: false, highlightError: '',
      statusMessage: '', errorType: '', showPasteButton: true,
      highlightQuote: '', highlightSummary: '', highlightTags: [], podcastCover: '', podcastName: ''
    });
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
  
  loadLocalHistory() {
    try {
      const history = wx.getStorageSync('zxy_extract_history') || [];
      this.setData({ historyList: history });
    } catch (e) {}
  },
  
  saveToHistory(title, url) {
    try {
      let history = wx.getStorageSync('zxy_extract_history') || [];
      history = history.filter(item => item.url !== url);
      history.unshift({
        title: title || '未知播客标题', url: url,
        time: formatHistoryTime(new Date())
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
    this.setData({ isGeneratingPoster: true });
    wx.showLoading({ title: '正在渲染海报...' });

    try {
      await this.drawPoster();
    } catch (error) {
      console.error('海报生成失败', error);
      wx.showToast({ title: '海报生成失败，请重试', icon: 'none' });
    } finally {
      wx.hideLoading();
      this.setData({ isGeneratingPoster: false });
    }
  },

  drawPoster() {
    return new Promise((resolve, reject) => {
      const query = wx.createSelectorQuery();
      query.select('#posterCanvas')
        .fields({ node: true, size: true })
        .exec(async (res) => {
          if (!res[0] || !res[0].node) return reject(new Error('未找到 Canvas 节点'));
          
          const canvas = res[0].node;
          const ctx = canvas.getContext('2d');
          
          const width = 750;
          canvas.width = width;

          const outerPaddingX = 25;
          const outerPaddingY = 30;
          const coverSize = 280;
          const coverX = (width - coverSize) / 2;
          const coverY = outerPaddingY + 120;
          const coverRadius = 36;

          // 预计算标题像素级截断
          const title = this.data.podcastTitle || '小宇宙播客推荐';
          const titleMaxWidth = 600;
          ctx.font = 'bold 36px sans-serif';
          let shortTitle = title;
          if (ctx.measureText(shortTitle).width > titleMaxWidth) {
            while (shortTitle.length > 0 && ctx.measureText(shortTitle + '...').width > titleMaxWidth) {
              shortTitle = shortTitle.slice(0, -1);
            }
            shortTitle = shortTitle + '...';
          }

          // 预计算金句折行与卡片高度
          let quoteText = this.data.highlightQuote || '这是一期直击灵魂的播客，等待你的倾听。';
          quoteText = quoteText.trim();
          // 【智能补全句号】
          if (!/[。！？.!?”’]$/.test(quoteText)) {
            quoteText += '。';
          }

          const boxX = 60;
          const boxWidth = 630;
          const boxY = coverY + coverSize + 160;
          const quoteMaxWidth = 460;
          const boxInnerMargin = 85;
          const quoteLineHeight = 72;
          const fontSize = 42;

          ctx.font = 'bold 42px sans-serif';
          // 中文避头标点正则，避免逗号、句号等标点落在行首
          const noLineStartRegex = /^[，。！？、；：）》】”’,.!?;:\])]/;
          let lines = [];
          let line = '';
          for (let i = 0; i < quoteText.length; i++) {
            const ch = quoteText[i];
            let testLine = line + ch;
            if (ctx.measureText(testLine).width > quoteMaxWidth && i > 0) {
              if (noLineStartRegex.test(ch) && line.length > 1) {
                lines.push(line.slice(0, -1));
                line = line.slice(-1) + ch;
              } else {
                lines.push(line);
                line = ch;
              }
            } else {
              line = testLine;
            }
          }
          lines.push(line);

          const boxPaddingY = 80;
          const textBlockHeight = (lines.length - 1) * quoteLineHeight + fontSize;
          const boxHeight = boxPaddingY * 2 + textBlockHeight;

          // 预计算标签折行布局与底部位置
          const tagTextColor = '#7f8c8d';
          const tagBgColor = '#f2f4f6';
          const tagRadius = 10;
          const tagPaddingX = 16;
          const tagPaddingY = 8;
          const tagGap = 16;
          const tagLayouts = [];
          let tagsBottomY = boxY + boxHeight;

          if (this.data.highlightTags && this.data.highlightTags.length > 0) {
            const tagsAreaY = boxY + boxHeight + 40;
            const tagH = 22 + tagPaddingY * 2;
            let currentTagX = boxX + 32;
            let currentTagY = tagsAreaY + tagPaddingY;
            ctx.font = '22px sans-serif';

            this.data.highlightTags.forEach(tagText => {
              const fullTagText = `#${tagText}`;
              const textWidth = ctx.measureText(fullTagText).width;
              const tagW = textWidth + tagPaddingX * 2;

              if (currentTagX + tagW > boxX + boxWidth - 32 && currentTagX > boxX + 32) {
                currentTagX = boxX + 32;
                currentTagY += tagH + tagGap;
              }

              tagLayouts.push({ text: fullTagText, x: currentTagX, centerY: currentTagY, w: tagW, h: tagH });
              tagsBottomY = Math.max(tagsBottomY, currentTagY + tagH / 2);
              currentTagX += tagW + tagGap;
            });
          }

          // 动态计算分割线位置与画布总高度，防止长金句或多标签溢出重叠
          const dividerY = Math.max(1100, Math.ceil(tagsBottomY + 60));
          const finalHeight = dividerY + 234;
          canvas.height = finalHeight;

          const drawRoundRect = (x, y, w, h, r) => {
            ctx.beginPath();
            ctx.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
            ctx.arc(x + w - r, y + r, r, Math.PI * 1.5, Math.PI * 2);
            ctx.arc(x + w - r, y + h - r, r, 0, Math.PI * 0.5);
            ctx.arc(x + r, y + h - r, r, Math.PI * 0.5, Math.PI);
            ctx.closePath();
          };

          // 保持透明大圆角底板
          ctx.clearRect(0, 0, width, finalHeight);
          ctx.save();
          drawRoundRect(0, 0, width, finalHeight, 48);
          ctx.clip();

          ctx.save();
          const grd = ctx.createLinearGradient(0, 0, 0, finalHeight);
          grd.addColorStop(0, '#f8f9fa');
          grd.addColorStop(1, '#eef2f5');
          ctx.fillStyle = grd;
          ctx.fillRect(0, 0, width, finalHeight);
          ctx.restore();

          const loadImage = (src) => {
            return new Promise((imgResolve) => {
              const createAndLoad = (targetSrc) => {
                const img = canvas.createImage();
                img.onload = () => imgResolve(img);
                img.onerror = () => imgResolve(null);
                img.src = targetSrc;
              };
              // 网络图片优先通过 wx.getImageInfo 获取本地临时路径，提升真机绘制稳定性
              if (typeof src === 'string' && /^https?:\/\//i.test(src) && typeof wx.getImageInfo === 'function') {
                wx.getImageInfo({
                  src,
                  success: (info) => createAndLoad(info.path || src),
                  fail: () => createAndLoad(src)
                });
              } else {
                createAndLoad(src);
              }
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
            drawRoundRect(outerPaddingX, outerPaddingY, innerCardWidth, finalHeight - outerPaddingY * 2, innerCardRadius);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.restore();

            // 内卡裁切区域
            ctx.save();
            drawRoundRect(outerPaddingX, outerPaddingY, innerCardWidth, finalHeight - outerPaddingY * 2, innerCardRadius);
            ctx.clip();

            // 1. 绘制播客封面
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
            ctx.fillStyle = '#1c2833';
            ctx.font = 'bold 36px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(shortTitle, width / 2, coverY + coverSize + 80);

            // 卡片底色
            ctx.fillStyle = '#f4f9fb';
            drawRoundRect(boxX, boxY, boxWidth, boxHeight, 24);
            ctx.fill();

            // 蓝条装饰
            ctx.save();
            drawRoundRect(boxX, boxY, boxWidth, boxHeight, 24);
            ctx.clip();
            ctx.fillStyle = '#3A8DFF';
            ctx.fillRect(boxX, boxY, 12, boxHeight);
            ctx.restore();

            // 绝对对称的前后双引号
            ctx.fillStyle = '#d6eaf8';
            ctx.font = 'bold 110px sans-serif';
            const quoteMargin = 35;

            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillText('“', boxX + quoteMargin, boxY + 25);

            ctx.textAlign = 'right';
            ctx.textBaseline = 'bottom';
            ctx.fillText('”', boxX + boxWidth - quoteMargin, boxY + boxHeight - 5);

            // 绘制居中金句正文
            ctx.fillStyle = '#1c2833';
            ctx.font = 'bold 42px sans-serif';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';

            let currentY = boxY + boxPaddingY;
            lines.forEach(textLine => {
              ctx.fillText(textLine, boxX + boxInnerMargin, currentY);
              currentY += quoteLineHeight;
            });
            ctx.textBaseline = 'alphabetic';

            // 绘制标签模块
            if (tagLayouts.length > 0) {
              ctx.textBaseline = 'middle';
              ctx.font = '22px sans-serif';
              tagLayouts.forEach(tag => {
                drawRoundRect(tag.x, tag.centerY - tag.h / 2, tag.w, tag.h, tagRadius);
                ctx.fillStyle = tagBgColor;
                ctx.fill();

                ctx.fillStyle = tagTextColor;
                ctx.textAlign = 'center';
                ctx.fillText(tag.text, tag.x + tag.w / 2, tag.centerY);
              });
              ctx.textBaseline = 'alphabetic';
            }

            // 绘制底部分割线（以 dividerY 为基准）
            ctx.beginPath();
            ctx.moveTo(60, dividerY);
            ctx.lineTo(690, dividerY);
            ctx.strokeStyle = '#eef2f5';
            ctx.lineWidth = 2;
            ctx.stroke();

            // 绘制底部信息
            ctx.fillStyle = '#7f8c8d';
            ctx.font = 'bold 30px sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText('摘星译 · 收录宇宙絮语', 60, dividerY + 75);
            ctx.font = '24px sans-serif';
            ctx.fillStyle = '#bdc3c7';
            ctx.fillText('长按扫码，一键提取音频与转录文稿', 60, dividerY + 125);

            // 二维码
            const qrCodeImg = await loadImage('/images/qrcode.png');
            if (qrCodeImg) {
              ctx.drawImage(qrCodeImg, 540, dividerY + 30, 140, 140);
            }

            ctx.restore(); // 结束整图裁切

            // 强制保存为 PNG 以防透明背景变黑，并显式传入动态高度
            wx.canvasToTempFilePath({
              canvas: canvas,
              width: width,
              height: finalHeight,
              destWidth: width,
              destHeight: finalHeight,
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