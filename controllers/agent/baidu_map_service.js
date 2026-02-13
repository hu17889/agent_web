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

   // 接口路径（用于SN计算）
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
  #calculateSN(params,uri) {
    // 1. 参数按key字典序排序（Python默认遍历顺序为插入序，此处按字典序更稳妥）
    //const sortedParams = Object.entries(params).sort(([keyA], [keyB]) => keyA.localeCompare(keyB));
    
    // 2. 拼接参数串：key=value&key=value
    const paramsStr = Object.entries(params).map(([key, value]) => `${key}=${value}`).join('&');
    
    // 3. 拼接完整查询串：/reverse_geocoding/v3/?ak=xxx&output=json...
    const queryStr = `${uri}?${paramsStr}`;
    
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
   * 新增：经纬度查询实时天气（含SN校验）
   * @param {number|string} lat - 纬度（例如：39.951335）
   * @param {number|string} lng - 经度（例如：116.514845）
   * @returns {Promise<Object>} 结构化实时天气数据（包含now.text、now.temp、now.wind_class）
   */
  async getWeatherByLatLng(lat, lng) {
    // 1. 复用经纬度参数校验逻辑（与逆地理编码一致）
    const latitude = Number(lat);
    const longitude = Number(lng);
    if (isNaN(latitude) || isNaN(longitude)) {
      throw new Error('经纬度必须为数字格式');
    }
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      throw new Error('经纬度超出合法范围（纬度：-90~90，经度：-180~180）');
    }

    // 2. 构造天气接口专属参数（天气接口无需原有POI相关配置，单独定义）
    const weatherParams = {
      ak: this.#ak,
      location: `${longitude},${latitude}`, // 格式：纬度,经度（与百度接口要求一致）
      data_type: 'now' // all：返回实时+预报；now：仅返回实时天气
    };

    // 3. 定义天气接口的基础URL和URI（用于SN计算，与百度地图天气接口对齐）
    const weatherBaseUrl = 'https://api.map.baidu.com/weather/v1/';
    const weatherUri = '/weather/v1/';

    // 4. 调用核心方法计算SN（复用原有SN校验逻辑，保证一致性）
    const sn = this.#calculateSN(weatherParams, weatherUri);
    //const finalParams = { ...weatherParams, sn }; // 最终请求参数（含SN）
    const params = { ...weatherParams, sn }; // 最终请求参数（含SN）


    try {


      // 5. 发送天气请求（复用原有axios配置，仅覆盖params）
      const response = await axios.get(weatherBaseUrl, {
        params // 覆盖原有POI相关默认参数，使用天气专属参数
      });


      const { status, result, message } = response.data;

      // 6. 校验百度API接口状态（status=0为成功）
      if (status !== 0) {
        throw new Error(`百度地图天气接口错误：${message || '未知错误'}（错误码：${status}）`);
      }

      // 7. 提取实时天气核心字段（容错处理，避免字段不存在报错）
      const realtimeWeather = result.now || {};

      // 8. 构造结构化返回数据（满足需求：now.text、now.temp、now.wind_class）
      return {
        now: {
          text: realtimeWeather.text || '', // 天气状况（如：晴、多云、小雨）
          temp: realtimeWeather.temp || '', // 实时气温（单位：℃）
          wind_class: realtimeWeather.wind_class || '' // 风力等级（如：3级、5级）
        },
        city: result.location?.city || '', // 所属城市（便于扩展）
        rawData: result // 原始返回数据（便于调试和后续扩展更多字段）
      };
    } catch (error) {
      // 8. 错误格式化（与原有方法保持一致，便于上层统一处理）
      if (axios.isAxiosError(error)) {
        throw new Error(`天气请求失败：${error.message || '网络错误'}（可能是SN校验失败，请检查AK/SK是否正确）`);
      } else {
        throw new Error(error.message || '经纬度查询天气失败');
      }
    }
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

    const baseUrl = 'https://api.map.baidu.com/reverse_geocoding/v3/';
    const uri = '/reverse_geocoding/v3/';
    // 3. 计算SN并添加到参数中
    const sn = this.#calculateSN(baseParams,uri);
    const params = { ...baseParams, sn }; // 最终请求参数（含SN）

    try {
      // 4. 发送请求（与Python一致的GET请求）

      const response = await axios.get(baseUrl, { ...this.#config, params });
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


if (require.main === module) {
  // 示例执行函数
  async function runBaiduMapDemo() {
    try {
      // 1. 替换为你自己的AK/SK
      const YOUR_APP_AK = 'XFuVo8zRV4SM2h9lYmIOkvF6Ay9Zx1i7';
      const YOUR_APP_SK = 'nJdAChazXJLW9WV5trFq6i3th6fII0lv';
      
      // 2. 初始化单例
      const mapService = BaiduMapService.getInstance(YOUR_APP_AK, YOUR_APP_SK);

      // 3. 示例1：逆地理编码（北京天安门经纬度）
      console.log('===== 逆地理编码结果 =====');
      const lat = 39.951335;
      const lng = 116.514845;
      const addressData = await mapService.reverseGeocode(lat, lng);
      console.log(`格式化地址：${addressData.formattedAddress}`);
      console.log(`省/市/区：${addressData.province} - ${addressData.city} - ${addressData.district}`);
      console.log(`最近POI：${addressData.poiName}`);

      // 4. 示例2：查询实时天气
      console.log('\n===== 实时天气查询结果 =====');
      const weatherData = await mapService.getWeatherByLatLng(lat, lng);
      console.log(`当前天气：${weatherData.now.text}`);
      console.log(`实时气温：${weatherData.now.temp}℃`);
      console.log(`风力等级：${weatherData.now.wind_class}`);
      console.log(`所属城市：${weatherData.city}`);

      // 5. 复用单例查询上海天气
      console.log('\n===== 复用单例查询上海天气 =====');
      const mapService2 = BaiduMapService.getInstance();
      const shanghaiWeather = await mapService2.getWeatherByLatLng(31.230416, 121.473701);
      console.log(`上海当前天气：${shanghaiWeather.now.text}，气温：${shanghaiWeather.now.temp}℃`);

    } catch (error) {
      console.error('\n===== 示例执行失败 =====');
      console.error('错误原因：', error.message);
    }
  }

  // 执行示例
  runBaiduMapDemo();
}