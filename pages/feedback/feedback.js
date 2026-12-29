// pages/feedback/feedback.js
const { API_BASE } = require('../../utils/podcast');

Page({

  /**
   * 页面的初始数据
   */
  data: {
    feedbackContent: '',
    isSubmitting: false // 控制提交按钮的加载状态
  },

  onLoad(options) {
    if (options && options.preset) {
      this.setData({
        feedbackContent: decodeURIComponent(options.preset)
      });
    }
  },

  /**
   * 监听反馈内容输入
   */
  onFeedbackContentInput(e) {
    this.setData({
      feedbackContent: e.detail.value
    });
  },

  submitFeedbackToServer(feedbackContent) {
    return new Promise((resolve, reject) => {
      wx.request({
        url: `${API_BASE}/api/submitFeedback`,
        method: 'POST',
        data: { feedbackContent },
        header: { 'content-type': 'application/json' },
        success: (res) => {
          if (res.data && res.data.success) {
            resolve(res.data);
          } else {
            reject(new Error((res.data && res.data.error) || '服务器反馈提交失败'));
          }
        },
        fail: reject
      });
    });
  },

  showSubmitSuccess() {
    wx.showToast({
      title: '反馈成功！',
      icon: 'success',
      duration: 2000
    });
    this.setData({
      feedbackContent: ''
    });
    setTimeout(() => {
      wx.navigateBack();
    }, 2000);
  },

  /**
   * 提交反馈
   */
  async onSubmitFeedback() {
    const { feedbackContent } = this.data;

    if (feedbackContent.trim() === '') {
      wx.showToast({
        title: '反馈内容不能为空',
        icon: 'none',
        duration: 2000
      });
      return;
    }

    this.setData({
      isSubmitting: true // 显示加载状态
    });

    try {
      const trimmedContent = feedbackContent.trim();
      const res = await this.submitFeedbackToServer(trimmedContent);

      if (res.success) {
        this.showSubmitSuccess();
      } else {
        wx.showModal({
          title: '提交失败',
          content: res.error || '发生未知错误，请重试。',
          showCancel: false,
          confirmText: '确定'
        });
      }
    } catch (err) {
      console.error('[小程序] 提交反馈失败', err);
      wx.showModal({
        title: '提交失败',
        content: '服务连接异常，请检查网络或稍后再试。',
        showCancel: false,
        confirmText: '确定'
      });
    } finally {
      this.setData({
        isSubmitting: false // 隐藏加载状态
      });
    }
  }
});