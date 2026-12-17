---
title: "隐私与访问统计"
description: "查看并管理本站的自建访问统计"
ShowToc: false
ShowReadingTime: false
hidemeta: true
---

## 访问统计默认开启

本站默认使用自建的基础访问统计，不弹窗。你可以随时选择「关闭访问统计」，不影响文章、实验或工具的使用。设置只保存在当前浏览器。浏览器开启了全局隐私控制（GPC）或「请勿跟踪」（DNT）时，不会上报。

<div class="analytics-preferences" data-analytics-settings>
  <p role="status" data-analytics-status>访问统计默认开启，并尊重浏览器的隐私设置。设置只保存在当前浏览器，可随时更改。</p>
  <button type="button" data-analytics-enable hidden>开启访问统计</button>
  <button type="button" data-analytics-disable hidden>关闭访问统计</button>
</div>

## 开启后会发送什么？

- 页面路径，不含查询参数或页面锚点；外部来源只保留域名。
- 当前浏览器随机生成的访客编号，用来区分回访；以及用于去重的随机事件编号。访客数量是浏览器数的估算，不等于实际人数。
- 记录由本站自建的统计服务接收，不使用第三方统计服务。统计库不保存 IP 地址或 User-Agent，也不会收到搜索词、工具输入、Shader 源码或本地文件内容。

数据保留：访问记录目前持续保留用于历史趋势统计；服务器上的每日备份保留最近 7 天。

关闭后会停止新的上报并移除本机的访客编号。关闭不会撤回已经上报的记录。
