const express = require('express');
const moment = require('moment'); 
const path = require('path');
const fs = require('fs');
const axios = require('axios');
const OpenAI = require('openai');
const dayjs = require('dayjs');
const mongoose = require('mongoose');
const fsp = require('fs/promises');

const modelStatInstance = require('../../models/stat/model_stat');
const apiTaskDailyModelInstance = require('../../models/stat/api_task_daily_model');

exports.get_model_stat = async (req, res, next) => {
  try {
    const { task_name, uid } = req.query;
    console.log("get参数：",req.query)
    const groupFields = ['uid'];
    const groupValues = {'uid':uid};
    if (task_name && task_name.trim() !== "") {
      groupFields.push("task_name");
      groupValues['task_name']=task_name;
    }

    // 计算3个月前日期
    const now = new Date();
    const threeMonthAgo = new Date();
    threeMonthAgo.setMonth(now.getMonth() - 3);
    const startDate = threeMonthAgo.toISOString().split('T')[0];

    const groupData = await modelStatInstance.queryByGroupFields({
      groupFields: groupFields,
      groupValues: groupValues
    });

    // 接口标准返回
    return res.status(200).json({
      code: 0,
      message: "success",
      data: groupData
    });

  } catch (error) {
    next(error);
  }
};


exports.get_task_stat = async (req, res, next) => {
  try {
    const { task_name, uid } = req.query;
    console.log("get参数：",req.query)


    // 计算3个月前日期
    const now = new Date();
    const threeMonthAgo = new Date();
    threeMonthAgo.setMonth(now.getMonth() - 3);
    const startDate = threeMonthAgo.toISOString().split('T')[0];

    const groupData = await apiTaskDailyModelInstance.queryByTaskName({
      taskName: task_name
    });

    // 接口标准返回
    return res.status(200).json({
      code: 0,
      message: "success",
      data: groupData
    });

  } catch (error) {
    next(error);
  }
};