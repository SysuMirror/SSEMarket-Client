/** 本地 whistle 规则（`w2 add` 导入）：
 *  通过 https://ssemarket.cn/new 访问本地 Vite dev（whistle 转发到 127.0.0.1:5199），
 *  其余路径（/api 等）不匹配 → 直连真实服务器，登录态与数据均为线上真实环境。
 *  使用前提：系统代理指向 whistle（w2 proxy，需 sudo），并信任 whistle 根 CA。
 */
module.exports = {
  rules: `
    ssemarket.cn/new http://127.0.0.1:5199/new
  `,
}
