const axios = require('axios');
const crypto = require('crypto'); // Node.js内置MD5加密模块

/**
 * 百度地图工具类（单例模式 + SN校验）
 * 适配AK开启SN校验的场景，完全对齐Python代码的SN计算逻辑
 */
class BaiduMapService {
  // 单例实例
  static instance = null;
  // 私有属性（AK/SK/接口配置）
  #ak = '';
  #sk = '';
  #host = 'https://api.map.baidu.com';
  #baseUrl = 'https://api.map.baidu.com/reverse_geocoding/v3/'; // 完整接口URL
  #uri = '/reverse_geocoding/v3/'; // 接口路径（用于SN计算）
  // 默认请求配置（同步Python代码参数）
  #config = {
    timeout: 5000,
    params: {
      output: 'json',
      extensions_poi: '1', // 返回POI
      extensions_town: '1', // 返回乡镇信息
      coordtype: 'wgs84ll', // 百度坐标系（与Python一致）
      sort_strategy: 'distance', // 按距离排序POI
      entire_poi: '1' // 返回完整POI信息
    }
  };

  /**
   * 私有化构造函数（防止外部实例化）
   * @param {string} ak - 百度地图AK（从Python代码复制）
   * @param {string} sk - 百度地图SK（从Python代码复制，SN校验必需）
   * @param {Object} [config] - 自定义请求配置（可选）
   */
  constructor(ak, sk, config) {
    // 校验AK/SK必填
    if (!ak) throw new Error('百度地图AK不能为空');
    if (!sk) throw new Error('百度地图SK不能为空（AK已开启SN校验）');
    this.#ak = ak;
    this.#sk = sk;
    // 合并自定义配置
    if (config) this.#config = { ...this.#config, ...config };
  }

  /**
   * 获取单例实例
   * @param {string} [ak] - 百度地图AK（仅首次调用需传入）
   * @param {string} [sk] - 百度地图SK（仅首次调用需传入）
   * @param {Object} [config] - 自定义请求配置（仅首次调用有效）
   * @returns {BaiduMapService} 单例实例
   */
  static getInstance(ak, sk, config) {
    if (!BaiduMapService.instance) {
      if (!ak || !sk) throw new Error('首次调用必须传入百度地图AK和SK（SN校验必需）');
      BaiduMapService.instance = new BaiduMapService(ak, sk, config);
    }
    return BaiduMapService.instance;
  }

  /**
   * 核心方法：计算SN（完全对齐Python代码逻辑）
   * @param {Object} params - 待请求的参数（不含sn）
   * @returns {string} 计算后的SN值
   */
  #calculateSN(params) {
    // 1. 参数按key字典序排序（Python默认遍历顺序为插入序，此处按字典序更稳妥）
    //const sortedParams = Object.entries(params).sort(([keyA], [keyB]) => keyA.localeCompare(keyB));
    
    // 2. 拼接参数串：key=value&key=value
    const paramsStr = Object.entries(params).map(([key, value]) => `${key}=${value}`).join('&');
    
    // 3. 拼接完整查询串：/reverse_geocoding/v3/?ak=xxx&output=json...
    const queryStr = `${this.#uri}?${paramsStr}`;
    
    // 4. 自定义URL编码（对应Python urllib.request.quote，保留指定安全字符）
    const safeChars = '/:=&?#+!$,;\'@()*[]';
    const encodeWithSafe = (str) => {
      return encodeURIComponent(str).replace(/([/:=&?#+!$,;'@()*[\]])/g, (match) => {
        // 还原encodeURIComponent编码后的安全字符
        const decodeMap = {
          '%2F': '/', '%3A': ':', '%3D': '=', '%26': '&', '%3F': '?',
          '%23': '#', '%2B': '+', '%21': '!', '%24': '$', '%2C': ',',
          '%3B': ';', '%27': "'", '%40': '@', '%28': '(', '%29': ')',
          '%2A': '*', '%5B': '[', '%5D': ']'
        };
        return decodeMap[match] || match;
      });
    };
    const encodedStr = encodeWithSafe(queryStr);
    
    // 5. 拼接编码串+SK（对应Python rawStr = encodedStr + sk）
    let rawStr = `${encodedStr}${this.#sk}`;
    
    // 6. 模拟Python urllib.parse.quote_plus（空格转+，其他与encodeURIComponent一致）
    //rawStr = rawStr.replace(/%20/g, '+');
    
    // 7. MD5加密（小写16进制）
    return crypto.createHash('md5').update(rawStr, 'utf8').digest('hex');
  }

  /**
   * 逆地理编码（经纬度转详细地址，含SN校验）
   * @param {number|string} lat - 纬度（例如：39.951335108535）
   * @param {number|string} lng - 经度（例如：116.51484487905）
   * @returns {Promise<Object>} 结构化地址信息
   */
  async reverseGeocode(lat, lng) {
    // 1. 参数校验：经纬度格式+范围
    const latitude = Number(lat);
    const longitude = Number(lng);
    if (isNaN(latitude) || isNaN(longitude)) {
      throw new Error('经纬度必须为数字格式');
    }
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      throw new Error('经纬度超出合法范围（纬度：-90~90，经度：-180~180）');
    }

    // 2. 构造基础请求参数（合并默认配置）
    const baseParams = {
      ...this.#config.params,
      ak: this.#ak,
      location: `${latitude},${longitude}` // 格式：纬度,经度（与Python一致）
    };

    // 3. 计算SN并添加到参数中
    const sn = this.#calculateSN(baseParams);
    const params = { ...baseParams, sn }; // 最终请求参数（含SN）

    try {
      // 4. 发送请求（与Python一致的GET请求）
      const response = await axios.get(this.#baseUrl, { ...this.#config, params });
      const { status, result, message } = response.data;

      // 5. 校验接口状态（百度API status=0为成功）
      if (status !== 0) {
        throw new Error(`百度地图接口错误：${message || '未知错误'}（错误码：${status}）`);
      }

      // 6. 解析返回数据（结构化处理）
      const addressComponent = result.addressComponent || {};
      const pois = result.pois || [];

      let poiName="";
      if(pois.length>0 && pois[0].direction=='内') {
        poiName=pois[0].name;
      }

      return {
        formattedAddress: result.formatted_address || '', // 详细地址
        country: addressComponent.country || '', // 国家
        province: addressComponent.province || '', // 省份
        city: addressComponent.city || addressComponent.province, // 直辖市兼容
        district: addressComponent.district || '', // 区县
        town: addressComponent.town || addressComponent.street || '', // 乡镇/街道
        community: (addressComponent.neighborhood?.name) || addressComponent.village || '', // 社区/村
        businessCircle: result.business || '', // 商圈
        poiName: poiName, // 最近POI名称
        poiList: pois.map(poi => ({ // 周边POI列表
          name: poi.name || '',
          address: poi.address || '',
          direction: poi.direction || ''
        })),
        rawData: result // 原始返回数据（便于调试）
      };
    } catch (error) {
      // 7. 错误格式化
      if (axios.isAxiosError(error)) {
        throw new Error(`请求失败：${error.message || '网络错误'}（可能是SN校验失败，请检查AK/SK是否正确）`);
      } else {
        throw new Error(error.message || '逆地理编码失败');
      }
    }
  }
}

module.exports = BaiduMapService;