const dotenv = require('dotenv');
const path = require('path');

class GlobalVars {
  // 私有静态单例
  static #instance = null;
  #isInited = false;

  // 【所有全局变量集中声明，一目了然】
  env = 'test';
  baseUrl = 'http://try.pw';
  innerBaseUrl = 'http://127.0.0.1';
  calServerPort = '8001';

  baiduMapAk = '';
  baiduMapSk = '';
  baiduNetdiskAppKey = '';
  baiduNetdiskAppSecret = '';
  mysqlPsw = '';

  constructor() {}

  static getInstance() {
    if (!this.#instance) {
      this.#instance = new GlobalVars();
    }
    return this.#instance;
  }

  /**
   * 手动初始化（入口可选调用，也可以完全不调用，get自动触发）
   * @param {object} customConfig 自定义覆盖配置
   */
  init(customConfig = {}) {
    if (this.#isInited) return this;

    // 加载 .env
    dotenv.config({ path: path.resolve(__dirname, '../.env') });

    // 赋值环境变量
    this.baiduMapAk = process.env.baidu_map_ak || '';
    this.baiduMapSk = process.env.baidu_map_sk || '';
    this.baiduNetdiskAppKey = process.env.baidu_netdist_app_key || '';
    this.baiduNetdiskAppSecret = process.env.baidu_netdist_app_secret || '';
    this.mysqlPsw = process.env.mysql_psw || '';

    // 自定义配置覆盖
    Object.entries(customConfig).forEach(([k, v]) => {
      if (Reflect.has(this, k)) this[k] = v;
    });

    this.#isInited = true;
    console.log('✅ GlobalVars 初始化完成');
    return this;
  }

  /**
   * 【关键设计：惰性初始化】
   * 只要没初始化，第一次 get 自动执行 init()，再也不会报未初始化错误
   */
  get(key, defaultValue = undefined) {
    if (!this.#isInited) {
      this.init();
    }
    if (Reflect.has(this, key)) {
      return this[key];
    }
    return defaultValue;
  }

  /**
   * 安全设置：只能修改已定义变量，敏感字段默认禁止修改
   */
  set(key, value, force = false) {
    if (!this.#isInited) this.init();

    const sensitiveKeys = ['mysqlPsw', 'baiduMapSk', 'baiduNetdiskAppSecret'];
    if (sensitiveKeys.includes(key) && !force) {
      throw new Error(`禁止修改敏感配置 ${key}，如需修改请传入 force=true`);
    }

    if (!Reflect.has(this, key)) {
      throw new Error(`GlobalVars 不存在属性：${key}，禁止新增全局变量`);
    }
    this[key] = value;
  }

  getAll() {
    if (this.get('env') === 'production') {
      console.warn('生产环境禁止导出完整敏感配置');
      return { env: this.env };
    }
    return {
      env: this.env,
      baseUrl: this.baseUrl,
      innerBaseUrl: this.innerBaseUrl,
      calServerPort: this.calServerPort,
      baiduMapAk: this.baiduMapAk,
      baiduMapSk: this.baiduMapSk,
      baiduNetdiskAppKey: this.baiduNetdiskAppKey,
      baiduNetdiskAppSecret: this.baiduNetdiskAppSecret,
      mysqlPsw: this.mysqlPsw
    };
  }
}

// 导出唯一实例
module.exports = GlobalVars.getInstance();