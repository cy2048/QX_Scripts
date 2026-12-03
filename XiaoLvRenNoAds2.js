/******************************************
 * @name 小绿人充电去广告
 * @description 去除开屏广告、首页 banner、个人中心 banner
 * @channel https://github.com/cy2048/QX_Scripts
 * @feedback https://github.com/cy2048/QX_Scripts/issues
 * @version 3.0.1
 * @date 2026-12-04
 * @source 抓包分析：2026-11-30-090930（165 条，小程序 v5.6.0 / 微信 8.0.80）
******************************************
v3.0.1 修正:
v3.0.0 头部的 7 条规则指向 Scripts/XiaoLvRen/NoAds.js，仓库里没有这个路径，
QX 拉子资源全部 404 → 报「7 个问题存在于子资源」。本版改为脚本自身真实路径
/main/XiaoLvRenNoAds2.js，7 条规则全部可用。

使用方法（注意：脚本要配「重写规则」用，不要把 .js 当重写资源配置）:
方式一（推荐）—— 导入 XiaoLvRenNoAds.snippet 作为重写资源，然后手动加 hostname
方式二 —— 把下面 [rewrite_local] 与 [mitm] 直接抄进配置文件
******************************************
配置（复制到 QX 配置文件，三处都要有）:

[mitm]
hostname = api.yidianlingyi.cn, i.miniyounger.com, report-online.sh.wxgateway.com, static.xzppcd.com, fpp.xzppcd.com

[rewrite_local]
# 开屏 / 首页 / 个人中心 —— 趣实现聚合 SDK 创意下发（同上接口，按 adppCs.path 区分页面）
^https?:\/\/api\.yidianlingyi\.cn\/\/adpp\/api\/universalAdQuery url script-response-body https://raw.githubusercontent.com/cy2048/QX_Scripts/main/XiaoLvRenNoAds2.js
# 广告曝光回传
^https?:\/\/api\.yidianlingyi\.cn\/\/adpp\/api\/ad\/exposure url script-response-body https://raw.githubusercontent.com/cy2048/QX_Scripts/main/XiaoLvRenNoAds2.js
# SDK 订阅校验 / 错误上报
^https?:\/\/i\.miniyounger\.com\/ url script-response-body https://raw.githubusercontent.com/cy2048/QX_Scripts/main/XiaoLvRenNoAds2.js
# 微信广告设备指纹遥测
^https?:\/\/report-online\.sh\.wxgateway\.com\/SdkReport url script-response-body https://raw.githubusercontent.com/cy2048/QX_Scripts/main/XiaoLvRenNoAds2.js
# 小程序自运营广告位缓存版本（兜底，当前服务端已返回 0）
^https?:\/\/static\.xzppcd\.com\/user\/advertising\/getAdCacheVersion url script-response-body https://raw.githubusercontent.com/cy2048/QX_Scripts/main/XiaoLvRenNoAds2.js
# 埋点控制配置 —— 关闭 homepageMiniAd/H5Ad 曝光上报
^https?:\/\/fpp\.xzppcd\.com\/front\/userEventLog\/getControlProperties url script-response-body https://raw.githubusercontent.com/cy2048/QX_Scripts/main/XiaoLvRenNoAds2.js
# 官方「免广告卡」订单 —— 伪造永久生效，让小程序自己的免广告逻辑生效
^https?:\/\/fpp\.xzppcd\.com\/user\/adFreeOrder\/queryPageByUser url script-response-body https://raw.githubusercontent.com/cy2048/QX_Scripts/main/XiaoLvRenNoAds2.js

可选（更彻底，但 SDK 会收到网络错误而非「无广告」，个别版本可能弹一次加载失败提示）:
[filter_local]
host, playable.qpic.cn, reject

放行清单（勿加规则）:
- extshort/minorshort/short.weixin.qq.com   微信 mmtls，小程序包本体
- mmbiz.qpic.cn      公众号与小程序图片混存 CDN，整域拒绝会白图
- sh.servicewechat.com / support.weixin.qq.com / search.wxqcloud.qq.com   微信官方
- fpp.xzppcd.com 除上面两条外全部业务（充电/订单/优惠券/电池/保险/站点）
- static.xzppcd.com/wxAppSource/   前端静态资源
******************************************/

// ===== 可调开关 =====
const STRIP_AD_EVENTS = true;   // 关闭广告位埋点上报
const FORGE_AD_FREE = true;     // 伪造官方免广告卡订单
const DEBUG = false;            // 打印命中日志（QX 日志级别需 Debug）

// ===== 响应体 =====
// universalAdQuery 真实结构：{success, code, message, obj, newToken, totalCount}
// obj 是加密创意串，置 null + totalCount 0 = 本次无创意，SDK 走空分支
const NO_AD = {
  success: true,
  code: 200,
  message: "no ad",
  obj: null,
  newToken: null,
  totalCount: 0
};

// 自运营位缓存版本：0 = 无素材
const NO_CACHE = { code: "0", msg: "成功", data: "0", stackTraceMsg: null };

// 免广告卡订单页结构取自 queryPageByUser 真实返回：
// {code, msg, data:{pageNum,pageSize,totalRow,pageCount,data:[],afterKey}, stackTraceMsg}
const AD_FREE_PAGE = {
  code: "0",
  msg: "成功",
  data: {
    pageNum: 1,
    pageSize: 10,
    totalRow: 1,
    pageCount: 1,
    afterKey: null,
    data: [{
      id: "1",
      orderNo: "XLR_ADFREE_2099",
      orderSn: "XLR_ADFREE_2099",
      status: 1,
      statusName: "生效中",
      effective: true,
      buyTime: "2026-01-01 00:00:00",
      startTime: "2026-01-01 00:00:00",
      beginTime: "2026-01-01 00:00:00",
      adFreeStartTime: "2026-01-01 00:00:00",
      endTime: "2099-12-31 23:59:59",
      expireTime: "2099-12-31 23:59:59",
      adFreeEndTime: "2099-12-31 23:59:59",
      remainDays: 26000
    }]
  },
  stackTraceMsg: null
};

const log = (msg) => { if (DEBUG) console.log("[小绿人去广告] " + msg); };
const reply = (obj) => $done({ body: JSON.stringify(obj) });

(function () {
  const url = $request.url;
  const body = ($response && $response.body) || "";

  // ① 趣实现 SDK：创意查询 / 曝光回传 / 其它 adpp 接口
  if (/api\.yidianlingyi\.cn\/\/?adpp\/api\//.test(url)) {
    log("SDK → 空创意 " + url);
    reply(NO_AD);
    return;
  }

  // ② SDK 订阅校验 / 错误上报
  if (/i\.miniyounger\.com\//.test(url)) {
    log("SDK 校验/上报 → 空 " + url);
    reply({ success: true, code: 200, message: "ok" });
    return;
  }

  // ③ 微信广告遥测
  if (/report-online\.sh\.wxgateway\.com\/SdkReport/.test(url)) {
    log("广告遥测 → 空 " + url);
    reply({ ret: 0 });
    return;
  }

  // ④ 自运营广告位缓存版本
  if (/static\.xzppcd\.com\/user\/advertising\/getAdCacheVersion/.test(url)) {
    log("自运营位版本 → 0 " + url);
    reply(NO_CACHE);
    return;
  }

  // ⑤ 埋点控制：广告位埋点置 false，业务字段不动
  if (STRIP_AD_EVENTS && /fpp\.xzppcd\.com\/front\/userEventLog\/getControlProperties/.test(url)) {
    try {
      const src = JSON.parse(body) || {};
      const data = src.data || {};
      let n = 0;
      Object.keys(data).forEach(function (k) {
        if (/Ad\d+$/.test(k) && data[k] === true) { data[k] = false; n++; }
      });
      log("关闭广告埋点 " + n + " 项");
      $done({ body: JSON.stringify(src) });
    } catch (e) {
      log("控制配置解析失败，放行: " + e);
      $done({});
    }
    return;
  }

  // ⑥ 官方免广告卡订单：伪造永久生效
  if (FORGE_AD_FREE && /fpp\.xzppcd\.com\/user\/adFreeOrder\/queryPageByUser/.test(url)) {
    log("免广告权益 → 伪造生效订单");
    reply(AD_FREE_PAGE);
    return;
  }

  // 未命中：原样放行，绝不改业务响应
  $done({});
})();
