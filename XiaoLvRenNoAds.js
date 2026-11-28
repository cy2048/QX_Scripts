/******************************************
 * @name 小绿人充电去广告
 * @description 去除微信小程序「小绿人充电」(appid: wx16448c5e9f790adc) 的广告，含趣实现聚合SDK广告与小程序自运营banner位
 * @version 1.0.0
 * @date 2026-11-29
 * @source 抓包分析：142条请求还原广告链路（2026-11-27样本）
******************************************
脚本声明:
1. 本脚本仅用于学习研究，禁止用于商业用途
2. 本脚本不保证准确性、可靠性、完整性和及时性
3. 任何个人或组织均可无需经过通知而自由使用
4. 作者对任何脚本问题概不负责，包括由此产生的任何损失
5. 如果任何单位或个人认为该脚本可能涉嫌侵犯其权利，应及时通知并提供身份证明、所有权证明，我将在收到认证文件确认后删除
******************************************
广告链路分析:
1. 第三方广告聚合（趣实现SDK，插件appid wxdd4927ede9acd724）
   - api.yidianlingyi.cn/adpp/api/universalAdQuery  拉取广告创意（美团联盟/京东保险/诱导类）
   - api.yidianlingyi.cn/adpp/api/ad/exposure        曝光上报
   - i.miniyounger.com/Subions                        SDK订阅校验
   - report-online.sh.wxgateway.com/SdkReport         设备指纹遥测
2. 小程序自运营广告位（与业务同域，严禁整域REJECT）
   - fpp.xzppcd.com/user/advertising/queryAdvertisingByPage   各页面banner广告清单下发
   - static.xzppcd.com/user/advertising/getAdCacheVersion     广告素材缓存版本探测
******************************************
使用方法（两步）:
第一步 —— 复制下方 [filter_local] 三条到 QX 配置的分流规则：
（连接层直接拒绝第三方广告域名，无需MITM，不碰任何加密流量）

[filter_local]
host-suffix, yidianlingyi.cn, reject
host-suffix, miniyounger.com, reject
host-suffix, wxgateway.com, reject

第二步 —— 复制下方 [rewrite_local] 与 [mitm] 到 QX 配置：
（自运营广告与业务接口同域名，须用脚本精准处理为「无广告」的正常响应，保证充电/订单功能不受影响）

[rewrite_local]
# 自运营广告位列表 → 置空
^https?:\/\/fpp\.xzppcd\.com\/user\/advertising\/queryAdvertisingByPage url script-response-body https://raw.githubusercontent.com/cy2048/QX_Scripts/main/XiaoLvRenNoAds.js
# 广告缓存版本探测 → 强制版本0，触发缓存刷新为空
^https?:\/\/static\.xzppcd\.com\/user\/advertising\/getAdCacheVersion url script-response-body https://raw.githubusercontent.com/cy2048/QX_Scripts/main/XiaoLvRenNoAds.js

[mitm]
hostname = fpp.xzppcd.com, static.xzppcd.com

若不想用分流规则，也可改为纯重写方案拦截第三方（需MITM，追加下面规则并
在 hostname 中追加 api.yidianlingyi.cn, i.miniyounger.com, report-online.sh.wxgateway.com）：

[rewrite_local]
^https?:\/\/api\.yidianlingyi\.cn\/adpp\/api\/universalAdQuery url reject-200
^https?:\/\/api\.yidianlingyi\.cn\/adpp\/api\/ad\/exposure url reject-200
^https?:\/\/i\.miniyounger\.com\/Subions url reject-200
^https?:\/\/report-online\.sh\.wxgateway\.com\/SdkReport url reject-200

放行说明（误伤警告）:
- extshort.weixin.qq.com / minorshort.weixin.qq.com → 微信mmtls协议（小程序包下载），必须放行
- sh.servicewechat.com → 微信官方监控，放行
- fpp.xzppcd.com 其余接口 → 充电/订单/计价核心业务，本脚本已精准区分
- static.xzppcd.com/img/fpp/ → 混存业务图片，不要整域拒绝
- fpp.xzppcd.com/user/adFreeOrder → 免广告权查询，正常业务逻辑，放行
******************************************
验证:
生效后进入小程序，首页顶部/订单详情/个人中心banner应不再渲染；
开启QX HTTP抓取，api.yidianlingyi.cn 显示 REJECT、
queryAdvertisingByPage 响应体应为 {"code":"0","msg":"成功","data":[],"stackTraceMsg":null}
充电、下单功能应完全正常。
******************************************/

const RULES = [
  {
    name: '自运营广告位列表',
    pattern: /fpp\.xzppcd\.com\/user\/advertising\/queryAdvertisingByPage/,
    // 与真实「无广告」响应保持同构：data 置空数组，小程序按无广告渲染
    body: { code: '0', msg: '成功', data: [], stackTraceMsg: null }
  },
  {
    name: '广告缓存版本探测',
    pattern: /static\.xzppcd\.com\/user\/advertising\/getAdCacheVersion/,
    // 返回永不匹配的版本号，强制客户端把本地广告缓存刷新为空
    body: { code: '0', msg: '成功', data: '0', stackTraceMsg: null }
  }
];

(function () {
  const url = $request.url;
  for (const rule of RULES) {
    if (rule.pattern.test(url)) {
      console.log('[小绿人去广告] 命中: ' + rule.name);
      $done({ body: JSON.stringify(rule.body) });
      return;
    }
  }
  // 未命中规则：原样放行，绝不影响正常业务响应
  $done({});
})();
