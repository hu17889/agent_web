const express = require('express');
const moment = require('moment'); 
const path = require('path');
const dayjs = require('dayjs');
const fs = require('fs').promises;
const router = express.Router();
const { uploadAudio,uploadImage } = require('../tools/upload');

const {RawdataModel,RawdataTestModel,EnvModel,TaskHistoryModel,EverydayTaskModel,EverydayTaskOnlineModel} = require('../models/ai/rawdata');



const AgentController = require('../controllers/agent/agent_controller');

// 文本接口
router.get('/fun/:task_name', async (req, res) => {
  try {
    const { task_name } = req.params; // 从URL参数获取task_name
    const { from, date } = req.query; // 获取from和date查询参数



    // 3. 查询数据库
    const data = await EverydayTaskModel.findOne({
      task_name: task_name
    });

    // 4. 校验数据是否存在
    if (!data) {
      return res.status(404).json({ 
        success: false, 
        message: `未找到${task_name}在${queryDate}的任务数据` 
      });
    }

    // 5. 核心逻辑：date存在时写入html文件并修改路径
    let html_path = `/agent_task/${task_name}.html`; // 默认路径
    const targetFilePath = '/root/agent_web/public/agent_task/tmp.html'; // 目标文件绝对路径
    
    if (date) {
      // 检查data是否有html字段，避免写入空值
      if (!data.html) {
        return res.status(400).json({
          success: false,
          message: `该任务在${queryDate}的html内容为空，无法写入文件`
        });
      }

      // 写入html内容到指定文件（覆盖原有内容）
      await fs.writeFile(targetFilePath, data.html, 'utf8');
      console.log(`成功将${task_name}(${queryDate})的html内容写入：${targetFilePath}`);
      
      // 修改html_path为新的文件路径（前端访问的静态路径，对应public下的路径）
      html_path = '/agent_task/tmp.html';
    }

    // 6. 渲染EJS模板
    res.render('agent/everyday_task', {
      from: from ?? "default",
      task_name: task_name,
      task_name_chi: data.task_config?.task_name_chi ?? "",
      query: data.query,
      html_path: html_path, // 最终的文件路径
      layout: false,
    });
  } catch (error) {
    // 异常捕获：区分文件写入和其他异常
    console.error('每日任务接口异常：', error);
    if (error.message.includes('no such file or directory')) {
      return res.status(500).json({
        success: false,
        message: '文件写入失败：目标目录不存在，请检查路径'
      });
    }
    res.status(500).json({ 
      success: false, 
      message: '服务器内部错误，请稍后重试' 
    });
  }
});

// 无限画布
router.get('/ic', async (req, res) => {
  try {
    const data = await EverydayTaskModel.find({
      task_type: "ic"
    });


    // 6. 渲染EJS模板
    res.render('agent/infinite_canvas', {
      layout: false,
    });
  } catch (error) {
    // 异常捕获：区分文件写入和其他异常
    console.error('每日任务接口异常：', error);
    if (error.message.includes('no such file or directory')) {
      return res.status(500).json({
        success: false,
        message: '文件写入失败：目标目录不存在，请检查路径'
      });
    }
    res.status(500).json({ 
      success: false, 
      message: '服务器内部错误，请稍后重试' 
    });
  }
});




// app生产页面
router.get('/producer', async (req, res) => {
  try {
    const { task_name,uid } = req.query;
    const data = await EverydayTaskModel.findOne({
      task_name: task_name
    });

    res.render('agent/producer', {
      uid:uid,
      title:"app生产页面",
      page: "software",
      task_name:task_name,
      old_query:data.query,
      iframe_src:`/agent_task/${task_name}.html`,
      layout: 'agent/agent_layout',
    });
  } catch (error) {
    // 异常捕获：区分文件写入和其他异常
    console.error('每日任务接口异常：', error);
    if (error.message.includes('no such file or directory')) {
      return res.status(500).json({
        success: false,
        message: '文件写入失败：目标目录不存在，请检查路径'
      });
    }
    res.status(500).json({ 
      success: false, 
      message: '服务器内部错误，请稍后重试' 
    });
  }
});

// app包生产页面
router.get('/package', async (req, res) => {
  try {
    const { uid } = req.query;
    res.render('agent/package', {
      uid:uid,
      title:"app包生产页面",
      page: "package",
      layout: 'agent/agent_layout',
    });
  } catch (error) {
    // 异常捕获：区分文件写入和其他异常
    console.error('每日任务接口异常：', error);
    if (error.message.includes('no such file or directory')) {
      return res.status(500).json({
        success: false,
        message: '文件写入失败：目标目录不存在，请检查路径'
      });
    }
    res.status(500).json({ 
      success: false, 
      message: '服务器内部错误，请稍后重试' 
    });
  }
});

// ------------- 统计相关 --------------
router.get('/stat', async (req, res) => {
  try {
    const { uid } = req.query;
    res.render('agent/stat', {
      uid:uid,
      title:"统计数据页面",
      page: "stat",
      layout: 'agent/agent_layout',
    });
  } catch (error) {
    // 异常捕获：区分文件写入和其他异常
    console.error('stat接口异常：', error);

    res.status(500).json({ 
      success: false, 
      message: '服务器内部错误，请稍后重试' 
    });
  }
});

router.get('/stat_task', async (req, res) => {
  try {
    const { uid,task_name } = req.query;
    res.render('agent/stat_task', {
      title: 'task统计详情',
      page: 'stat_task',
      layout: 'agent/agent_layout',
      uid: uid,
      taskName: task_name
    })
  } catch (error) {
    // 异常捕获：区分文件写入和其他异常
    console.error('stat接口异常：', error);

    res.status(500).json({ 
      success: false, 
      message: '服务器内部错误，请稍后重试' 
    });
  }
});



// app包生产页面
router.get('/test', async (req, res) => {
  try {

    res.render('agent/test', {
      layout: false,
    });
  } catch (error) {
    // 异常捕获：区分文件写入和其他异常
    console.error('每日任务接口异常：', error);
    if (error.message.includes('no such file or directory')) {
      return res.status(500).json({
        success: false,
        message: '文件写入失败：目标目录不存在，请检查路径'
      });
    }
    res.status(500).json({ 
      success: false, 
      message: '服务器内部错误，请稍后重试' 
    });
  }
});




router.get('/app/:env?/', async (req, res) => {
  try {
    const env = req.params.env;        // 'dev' / 'online' / undefined
    const { task_name } = req.query;
    console.log(req.params,req.query)

    // env 为空时的默认行为:当成开发环境
    const isOnline = env === 'o';
    const Model = isOnline ? EverydayTaskOnlineModel : EverydayTaskModel;

    const data = await Model.findOne({ task_name });

    if (!data || !data.html) {
      return res.status(404).json({ success: false, message: `未找到任务【${task_name}】` });
    }
    res.send(data.html);
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});






// 文本接口
router.get('/everyday_task/:task_name', async (req, res) => {
  try {
    const { task_name } = req.params; // 从URL参数获取task_name
    const { from, date } = req.query; // 获取from和date查询参数

    // 1. 处理查询日期：有date用date，无则用昨日日期
    const yesterday = dayjs().subtract(1, 'day').format('YYYY-MM-DD');
    const queryDate = date ? date : yesterday;

    // 2. 校验日期格式（可选但推荐）
    if (date && !dayjs(date, 'YYYY-MM-DD').isValid()) {
      return res.status(400).json({ 
        success: false, 
        message: '日期格式错误，请使用YYYY-MM-DD格式' 
      });
    }

    // 3. 查询数据库
    const data = await EverydayTaskModel.findOne({
      task_name: task_name,
      date: queryDate
    });

    // 4. 校验数据是否存在
    if (!data) {
      return res.status(404).json({ 
        success: false, 
        message: `未找到${task_name}在${queryDate}的任务数据` 
      });
    }

    // 5. 核心逻辑：date存在时写入html文件并修改路径
    let html_path = `/agent_task/${task_name}.html`; // 默认路径
    const targetFilePath = '/root/agent_web/public/agent_task/tmp.html'; // 目标文件绝对路径
    
    if (date) {
      // 检查data是否有html字段，避免写入空值
      if (!data.html) {
        return res.status(400).json({
          success: false,
          message: `该任务在${queryDate}的html内容为空，无法写入文件`
        });
      }

      // 写入html内容到指定文件（覆盖原有内容）
      await fs.writeFile(targetFilePath, data.html, 'utf8');
      console.log(`成功将${task_name}(${queryDate})的html内容写入：${targetFilePath}`);
      
      // 修改html_path为新的文件路径（前端访问的静态路径，对应public下的路径）
      html_path = '/agent_task/tmp.html';
    }

    // 6. 渲染EJS模板
    res.render('agent/everyday_task', {
      from: from ?? "default",
      task_name: task_name,
      task_name_chi: data.task_config?.task_name_chi ?? "",
      query: data.query,
      html_path: html_path, // 最终的文件路径
      layout: false,
    });
  } catch (error) {
    // 异常捕获：区分文件写入和其他异常
    console.error('每日任务接口异常：', error);
    if (error.message.includes('no such file or directory')) {
      return res.status(500).json({
        success: false,
        message: '文件写入失败：目标目录不存在，请检查路径'
      });
    }
    res.status(500).json({ 
      success: false, 
      message: '服务器内部错误，请稍后重试' 
    });
  }
});

module.exports = router;