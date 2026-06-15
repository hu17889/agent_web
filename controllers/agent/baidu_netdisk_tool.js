const axios = require('axios');
const FormData = require('form-data');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const GlobalVars = require('../..//config/global_vars');

// Token 存储文件路径（同目录下的 netdisk_token.json）
const TOKEN_FILE_PATH = path.join(__dirname, 'netdisk_token.json');


class BaiduNetdiskTool {
  // 单例实例
  static instance;

  // 构造函数
  constructor() {
    if (BaiduNetdiskTool.instance) {
      return BaiduNetdiskTool.instance;
    }
    BaiduNetdiskTool.instance = this;

    // 百度网盘API配置（需要替换为你的实际配置）
    this.config = {
      appKey: GlobalVars.get("baidu_netdist_app_key"),
      appSecret: GlobalVars.get("baidu_netdist_app_secret"),
      redirectUri: `${GlobalVars.get("baseUrl")}/agent/api/baidu_authorize_redirect`,
      accessToken: '', // 授权后获取的access_token
      refreshToken: '', // 授权后获取的refresh_token
      expiresIn: 0, // token过期时间
    };

    // 初始化时从 JSON 文件加载 Token
    this.loadTokenFromFile();

    // 百度网盘API基础地址
    this.apiBaseUrl = 'https://pan.baidu.com/rest/2.0/xpan';
  }

    /**
   * 从 JSON 文件加载 Token 到 config
   */
  loadTokenFromFile() {
    try {
      // 检查文件是否存在
      if (fs.existsSync(TOKEN_FILE_PATH)) {
        const tokenStr = fs.readFileSync(TOKEN_FILE_PATH, 'utf8');
        const tokenData = JSON.parse(tokenStr);
        // 仅覆盖 Token 相关字段
        if (tokenData.accessToken) this.config.accessToken = tokenData.accessToken;
        if (tokenData.refreshToken) this.config.refreshToken = tokenData.refreshToken;
        if (tokenData.expiresIn) this.config.expiresIn = tokenData.expiresIn;
        console.log('Token 已从文件加载');
      } else {
        // 文件不存在则创建空文件
        this.saveTokenToFile();
        console.log('Token 文件不存在，已创建空文件');
      }
    } catch (error) {
      console.error('加载 Token 文件失败：', error.message);
      // 加载失败时初始化空文件
      this.saveTokenToFile();
    }
  }

  /**
   * 将当前 config 中的 Token 保存到 JSON 文件
   */
  saveTokenToFile() {
    try {
      const tokenData = {
        accessToken: this.config.accessToken,
        refreshToken: this.config.refreshToken,
        expiresIn: this.config.expiresIn,
        updateTime: new Date().toISOString(), // 记录更新时间，便于排查
      };
      fs.writeFileSync(TOKEN_FILE_PATH, JSON.stringify(tokenData, null, 2), 'utf8');
      console.log('Token 已保存到文件');
    } catch (error) {
      throw new Error(`保存 Token 文件失败：${error.message}`);
    }
  }

  getConfig() {
    return this.config;
  }

  /**
   * 获取授权URL（用于引导用户授权）
   * @returns {string} 授权URL
   */
  getAuthUrl() {
    const params = {
      response_type: 'code',
      client_id: this.config.appKey,
      redirect_uri: this.config.redirectUri,
      scope: 'basic,netdisk', // 权限范围
    };
    return `https://openapi.baidu.com/oauth/2.0/authorize?${new URLSearchParams(params).toString()}`;
  }

  /**
   * 通过授权码获取Access Token
   * @param {string} code 授权码
   * @returns {Promise<Object>} Token信息
   */
  async getAccessTokenByCode(code) {
    try {
      const baseUrl = 'https://openapi.baidu.com/oauth/2.0/token';
      const params = {
        openapi:'xpansdk',
        grant_type: 'authorization_code',
        code,
        client_id: this.config.appKey,
        client_secret: this.config.appSecret,
        redirect_uri: this.config.redirectUri,
      };
      console.log("test")
      const response = await axios.get(baseUrl, {
        params: params,
        headers: {
          'User-Agent': 'pan.baidu.com' // 🔥 这是关键！Python 里带了，你之前没加
        }
      });
      console.log(response.data)
      
      const data = response.data;
      this.config.accessToken = data.access_token;
      this.config.refreshToken = data.refresh_token;
      this.config.expiresIn = Date.now() + data.expires_in * 1000; // 记录过期时间（毫秒）

      // 保存到 JSON 文件
      this.saveTokenToFile();

      return data;
    } catch (error) {
      throw new Error(`获取Access Token失败：${error.message}`);
    }
  }

  /**
   * 刷新Access Token
   * @returns {Promise<Object>} 新的Token信息
   */
  async refreshAccessToken() {
    try {
      const response = await axios.get('https://openapi.baidu.com/oauth/2.0/token', {
        params: {
          grant_type: 'refresh_token',
          refresh_token: this.config.refreshToken,
          client_id: this.config.appKey,
          client_secret: this.config.appSecret,
        },
      });
      const data = response.data;
      this.config.accessToken = data.access_token;
      this.config.refreshToken = data.refresh_token;
      this.config.expiresIn = Date.now() + data.expires_in * 1000;

      // 保存到 JSON 文件
      this.saveTokenToFile();

      return data;
    } catch (error) {
      throw new Error(`刷新Access Token失败：${error.message}`);
    }
  }

  /**
   * 检查Token是否过期，若过期则刷新
   * @returns {Promise<void>}
   */
  async checkAndRefreshToken() {
    if (Date.now() >= this.config.expiresIn - 60 * 1000) { // 提前1分钟刷新
      await this.refreshAccessToken();
    }
  }

  /**
   * 新增：创建网盘目录（支持多级目录，不存在则创建）
   * @param {string} dirPath 网盘目录路径（如 /2025-12）
   * @returns {Promise<void>}
   */
  async createNetdiskDir(dirPath) {
    try {
      await this.checkAndRefreshToken();
      const url = `${this.apiBaseUrl}/file?method=create&access_token=${this.config.accessToken}`
      const response = await axios.post(url, null, {
        params: {
          path: dirPath,
          rtype: 1,
          isdir: 1,
        },
      });
      const data = response.data;
      // 目录已存在时error_code为110（正常情况，无需抛出错误）
      if (data.error_code && data.error_code !== -8) {
        throw new Error(`创建网盘目录失败：${data.error_msg}`);
      }
    } catch (error) {
      throw new Error(`创建目录失败：${error.message}`);
    }
  }

  /**
   * 新增：获取当前月份的网盘目录路径（格式：/YYYY-MM）
   * @param {string} basePath 基础路径（默认根目录）
   * @returns {string} 带年月的目录路径（如 /2025-12 或 /images/2025-12）
   */
  getCurrentMonthDir(basePath = '/') {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0'); // 补零（如 1→01）
    const monthDir = `${year}-${month}`;
    return path.posix.join(basePath, monthDir); // 使用posix路径（网盘识别/分隔符）
  }

  /**
   * 获取文件上传的临时链接
   * @param {string} fileName 文件名
   * @param {number} fileSize 文件大小（字节）
   * @param {string} netdiskPath 上传到网盘的路径（默认根目录）
   * @returns {Promise<string>} 上传链接
   */
  async getUploadUrl(fileName, fileSize, netdiskPath = '/') {
    try {
      await this.checkAndRefreshToken();
      const response = await axios.post(`${this.apiBaseUrl}/file`, null, {
        params: {
          method: 'create',
          access_token: this.config.accessToken,
          path: path.posix.join(netdiskPath, fileName), // 统一使用posix路径
          size: fileSize,
          isdir: 0,
          autoinit: 1,
        },
      });
      const data = response.data;
      if (data.error_code) {
        throw new Error(`创建文件失败：${data.error_msg}`);
      }
      return data.url;
    } catch (error) {
      throw new Error(`获取上传链接失败：${error.message}`);
    }
  }

  /**
   * 优化：单步上传图片到百度网盘（自动按当前月创建目录）
   * 说明：单步上传无需分片/确认流程，直接一次上传完成（文件大小限制：≤4GB）
   * @param {string} filePath 本地文件路径
   * @param {string} baseNetdiskPath 网盘基础路径（默认根目录，最终路径：baseNetdiskPath/YYYY-MM）
   * @returns {Promise<Object>} 上传结果（包含最终保存路径）
   */
  async uploadImage(filePath, baseNetdiskPath = '/', fileName='pic.jpg') {
    try {
      // 1. 常量定义：单步上传最大支持 4GB（百度网盘官方限制）
      const MAX_SINGLE_FILE_SIZE = 4 * 1024 * 1024 * 1024; // 4GB（字节）
      
      // 2. 获取当前月份目录并创建（保留原逻辑）
      const monthDir = this.getCurrentMonthDir(baseNetdiskPath);
      await this.createNetdiskDir(monthDir);
      
      // 3. 准备文件信息（校验大小 + 获取基础信息）
      //const fileName = path.basename(filePath);
      const stats = fs.statSync(filePath);
      const fileSize = stats.size;
      
      // 校验单步上传文件大小限制
      if (fileSize > MAX_SINGLE_FILE_SIZE) {
        throw new Error(
          `单步上传文件大小不能超过 4GB！当前文件大小：${(fileSize / (1024 * 1024)).toFixed(2)}MB`
        );
      }

      const fileStream = fs.createReadStream(filePath);
      const finalFilePath = path.posix.join(monthDir, fileName); // 网盘最终保存路径（POSIX 格式，兼容网盘路径规范）
      //console.log(filePath)
      // 4. 单步上传核心逻辑（直接调用上传接口，无需分片/确认）
      const form = new FormData();
      form.append('file', fileStream); // 追加文件流
      //console.log(`${this.apiBaseUrl}/pcs/file/upload`,finalFilePath)
      const uploadResponse = await axios.post(
        //`${this.apiBaseUrl}/file/upload`, // 百度网盘单步上传 API 端点
        'https://c3.pcs.baidu.com/rest/2.0/pcs/file',
        form,
        {
          headers: form.getHeaders(), // 自动携带 FormData 相关头信息
          maxContentLength: Infinity, // 取消内容长度限制（适配大文件）
          maxBodyLength: Infinity, // 取消请求体长度限制（适配大文件）
          params: {
            method: 'upload', // 接口方法（固定值）
            access_token: this.config.accessToken, // 授权令牌
            path: finalFilePath, // 网盘保存路径（含目录+文件名）
            ondup: 'overwrite' // 文件大小（字节）
          }
        }
      );
      console.log(uploadResponse)

      // 5. 响应错误处理（沿用百度网盘 API 错误码规范）
      if (uploadResponse.data.error_code) {
        throw new Error(`文件上传失败[${uploadResponse.data.error_code}]：${uploadResponse.data.error_msg}`);
      }

      // 6. 返回增强结果（保持原返回格式，兼容下游使用）
      return {
        ...uploadResponse.data,
        finalNetdiskPath: finalFilePath, // 网盘最终保存路径
        monthDir: monthDir, // 当月目录
        fileSize: fileSize, // 补充文件大小字段
        fileName: fileName // 补充文件名字段
      };
    } catch (error) {
      // 统一错误包装（保留原错误信息，增强可读性）
      throw new Error(`单步上传图片失败：${error.message}`);
    }
  }

  /**
   * 获取网盘文件的分享链接（兼容按月目录路径）
   * @param {string} netdiskFilePath 网盘文件路径（如 /2025-12/test.jpg）
   * @returns {Promise<string>} 分享链接
   */
  async getImageShareUrl(netdiskFilePath) {
    try {
      await this.checkAndRefreshToken();
      // 第一步：获取文件的fs_id
      const metaResponse = await axios.post(`${this.apiBaseUrl}/file`, null, {
        params: {
          method: 'meta',
          access_token: this.config.accessToken,
          path: netdiskFilePath,
        },
      });
      const metaData = metaResponse.data;
      if (metaData.error_code) {
        throw new Error(`获取文件元信息失败：${metaData.error_msg}`);
      }
      const fsId = metaData.list[0].fs_id;

      // 第二步：创建分享链接
      const shareResponse = await axios.post('https://pan.baidu.com/rest/2.0/xpan/share', null, {
        params: {
          method: 'create',
          access_token: this.config.accessToken,
          fsids: JSON.stringify([fsId]),
          period: 0, // 0表示永久有效（需百度网盘会员，否则默认1天）
        },
      });
      const shareData = shareResponse.data;
      if (shareData.error_code) {
        throw new Error(`创建分享链接失败：${shareData.error_msg}`);
      }

      return `https://pan.baidu.com/s/${shareData.link}`;
    } catch (error) {
      throw new Error(`获取图片链接失败：${error.message}`);
    }
  }

  /**
   * 获取网盘文件的下载链接（兼容按月目录路径）
   * @param {string} netdiskFilePath 网盘文件路径（如 /2025-12/test.jpg）
   * @returns {Promise<string>} 下载链接
   */
  async getDownloadUrl(netdiskFilePath) {
    try {
      await this.checkAndRefreshToken();
      // 第一步：获取文件的fs_id
      const metaResponse = await axios.post(`${this.apiBaseUrl}/file`, null, {
        params: {
          method: 'meta',
          access_token: this.config.accessToken,
          path: netdiskFilePath,
        },
      });
      const metaData = metaResponse.data;
      if (metaData.error_code) {
        throw new Error(`获取文件元信息失败：${metaData.error_msg}`);
      }
      const fsId = metaData.list[0].fs_id;

      // 第二步：获取下载链接
      const downloadResponse = await axios.post(`${this.apiBaseUrl}/download`, null, {
        params: {
          method: 'download',
          access_token: this.config.accessToken,
          fsid: fsId,
          path: netdiskFilePath,
          dlink: 1, // 返回直接下载链接
        },
      });
      const downloadData = downloadResponse.data;
      if (downloadData.error_code) {
        throw new Error(`获取下载链接失败：${downloadData.error_msg}`);
      }

      return downloadData.dlink;
    } catch (error) {
      throw new Error(`获取下载链接失败：${error.message}`);
    }
  }

  /**
   * 从百度网盘下载图片到本地（兼容按月目录路径）
   * @param {string} netdiskFilePath 网盘文件路径（如 /2025-12/test.jpg）
   * @param {string} localSavePath 本地保存路径（默认 ./downloads/YYYY-MM/文件名）
   * @returns {Promise<Object>} 下载结果
   */
  async downloadImage(netdiskFilePath, localSavePath) {
    try {
      // 1. 若未指定本地路径，自动按年月创建本地目录
      if (!localSavePath) {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const localMonthDir = path.join(__dirname, 'downloads', `${year}-${month}`);
        const fileName = path.basename(netdiskFilePath);
        localSavePath = path.join(localMonthDir, fileName);
      }

      // 2. 获取下载链接
      const downloadUrl = await this.getDownloadUrl(netdiskFilePath);

      // 3. 创建本地目录（如果不存在）
      const saveDir = path.dirname(localSavePath);
      if (!fs.existsSync(saveDir)) {
        fs.mkdirSync(saveDir, { recursive: true });
      }

      // 4. 发起下载请求并写入文件
      const response = await axios({
        url: downloadUrl,
        method: 'GET',
        responseType: 'stream', // 流式下载（适合大文件）
        timeout: 60000, // 超时时间60秒
      });

      // 5. 写入文件流
      const writeStream = fs.createWriteStream(localSavePath);
      response.data.pipe(writeStream);

      return new Promise((resolve, reject) => {
        writeStream.on('finish', () => {
          resolve({
            success: true,
            path: localSavePath,
            size: fs.statSync(localSavePath).size,
            message: '图片下载成功',
          });
        });
        writeStream.on('error', (err) => {
          reject(new Error(`文件写入失败：${err.message}`));
        });
      });
    } catch (error) {
      // 下载失败时清理临时文件
      if (localSavePath && fs.existsSync(localSavePath)) {
        fs.unlinkSync(localSavePath);
      }
      throw new Error(`下载图片失败：${error.message}`);
    }
  }
}

// 导出单例实例
module.exports = new BaiduNetdiskTool();