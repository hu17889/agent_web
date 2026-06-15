const dotenv = require('dotenv');
const path = require('path');

/**
 * 全局配置单例类
 * 特性：
 * 1. 单例模式，全局唯一实例；
 * 2. 加载.env文件 + 系统环境变量；
 * 3. 封装get/set方法，限制敏感配置修改；
 * 4. 防止重复初始化。
 */
class Config {
  // 静态变量存储唯一实例
  static instance = null;
  // 配置存储容器
  #configStore = {};
  // 标记是否已初始化
  #isInitialized = false;

  // 私有化构造函数，防止外部new
  constructor() {
    if (Config.instance) {
      return Config.instance;
    }
    Config.instance = this;
  }

  /**
   * 初始化配置（仅允许调用一次）
   * @param {Object} customConfig 自定义配置（可选，覆盖默认）
   */
  init(customConfig = {}) {
    if (this.#isInitialized) {
      console.warn('Config已初始化，请勿重复调用');
      return this;
    }

    // 1. 加载.env文件到process.env
    dotenv.config({ path: path.resolve(__dirname, '../.env') });

    // 2. 基础配置（从process.env提取）
    const baseConfig = {
      // 数据库配置
      baidu: {
        map_ak: process.env.baidu_map_ak || '',
        map_sk: process.env.baidu_map_sk || '',
      },
      baidu_netdist_app_key:process.env.baidu_netdist_app_key,
      baidu_netdist_app_secret:process.env.baidu_netdist_app_secret,
      mysql_psw:process.env.mysql_psw || '',
    };


    // 3. 合并基础配置 + 自定义配置（自定义配置优先级更高）
    this.#configStore = { ...baseConfig, ...customConfig };

    // 4. 标记初始化完成
    this.#isInitialized = true;
    console.log('Config初始化成功');
    return this;
  }

  /**
   * 获取配置值
   * @param {string} key 配置键（支持链式，如'db.host'）
   * @param {any} defaultValue 默认值（可选）
   * @returns {any} 配置值
   */
  get(key, defaultValue = undefined) {
    if (!this.#isInitialized) {
      throw new Error('Config未初始化，请先调用init()方法');
    }

    // 解析链式key（如'db.host' → ['db', 'host']）
    const keys = key.split('.');
    let value = this.#configStore;
    for (const k of keys) {
      if (value[k] === undefined) {
        return defaultValue;
      }
      value = value[k];
    }
    return value;
  }

  /**
   * 设置配置值（仅允许修改非敏感配置，可自定义权限）
   * @param {string} key 配置键（支持链式）
   * @param {any} value 配置值
   * @param {boolean} force 是否强制修改敏感配置（默认禁止）
   */
  set(key, value, force = false) {
    if (!this.#isInitialized) {
      throw new Error('Config未初始化，请先调用init()方法');
    }

    // 敏感配置列表（禁止随意修改）
    const sensitiveKeys = ['db.password', 'api.secret'];
    if (sensitiveKeys.includes(key) && !force) {
      throw new Error(`禁止修改敏感配置${key}，如需修改请传入force=true`);
    }

    // 解析链式key并设置值
    const keys = key.split('.');
    const lastKey = keys.pop();
    let target = this.#configStore;
    for (const k of keys) {
      if (target[k] === undefined) {
        target[k] = {};
      }
      target = target[k];
    }
    target[lastKey] = value;
    console.log(`配置${key}已更新为：${value}`);
  }

  /**
   * 获取完整配置（生产环境慎用，避免泄露敏感信息）
   */
  getAll() {
    if (this.get('env') === 'production') {
      console.warn('生产环境禁止获取完整配置，防止敏感信息泄露');
      return { env: this.get('env') };
    }
    return { ...this.#configStore };
  }

  // 静态方法：获取唯一实例
  static getInstance() {
    if (!Config.instance) {
      new Config();
    }
    return Config.instance;
  }
}

// 导出单例实例（全局唯一）
module.exports = Config.getInstance();