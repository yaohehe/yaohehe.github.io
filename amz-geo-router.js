/*
 * amz-geo-router.js — 亚马逊联盟地理路由（TechPassive 静态站）
 *
 * 设计原则（2026-10-18）：
 *  - amazon.co.jp 链接 = 日本独占商品（如蝴蝶乒乓球拍），对所有访客保持 co.jp，
 *    不跳转到美站（美站无同款 ASIN）。新加坡等访客点进去直接在 co.jp 下单
 *    （支持国际配送），站长赚 JP 佣金。
 *  - amazon.com 链接 = 通用/多站都有的商品（工具箱、鼠标、书），按访客国家路由：
 *      JP  → amazon.co.jp  + tag=techpassive-22
 *      其他 → amazon.com   + tag=techpassive-20
 *
 * 失败安全：任何网络/超时/解析异常都「不改链接」，链接保持原样（= 当前行为），
 * 不会破坏购买链路。国家码缓存在 localStorage，减少重复请求。
 */
(function () {
  'use strict';
  var JP_TAG = 'techpassive-22';
  var US_TAG = 'techpassive-20';

  function rehost(href, host) {
    // 2026-11-22 修复：旧版 return p + 'www.amazon.' + host 丢掉 https:// 且拼出
    // 重复 www 主机名（相对路径）→ 站内 404。保留协议头、统一 www 前缀。
    return href.replace(/^(https?:\/\/)(?:www\.)?amazon\.(?:com|co\.jp)/i, function (m, scheme) {
      return scheme + 'www.amazon.' + host;
    });
  }

  function setTag(href, tag) {
    if (/[?&]tag=techpassive-\d+/i.test(href)) {
      return href.replace(/tag=techpassive-\d+/i, 'tag=' + tag);
    }
    return href + (href.indexOf('?') >= 0 ? '&' : '?') + 'tag=' + tag;
  }

  function apply(country) {
    if (!country) return; // 安全默认：不动链接
    var isJP = country.toUpperCase() === 'JP';
    var links = document.querySelectorAll('a[href*="tag=techpassive"]');
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      var href = a.href;
      var m = href.match(/amazon\.(com|co\.jp)/i);
      if (!m) continue;
      var host = m[1].toLowerCase();
      var isProduct = /\/dp\/[A-Z0-9]{10}/i.test(href);
      if (host === 'co.jp') {
        // 日本独占商品：任何人都不跳，锁 co.jp
        a.href = rehost(setTag(href, JP_TAG), 'co.jp');
      } else if (isProduct) {
        // 2026-11-22：ASIN 直链锁 .com —— 同一 ASIN 在日亚可能不存在/不同商品，
        // 旧版把 JP 访客的 /dp/ 改成 co.jp 会造成 404 或错商品。tag 仍按市场给出。
        a.href = rehost(setTag(href, US_TAG), 'com');
      } else {
        // 搜索/首页等通用链接：按国家路由
        if (isJP) {
          a.href = rehost(setTag(href, JP_TAG), 'co.jp');
        } else {
          a.href = rehost(setTag(href, US_TAG), 'com');
        }
      }
    }
  }

  function getCountry() {
    try {
      var c = localStorage.getItem('amz_cc');
      if (c !== null && c !== '') return Promise.resolve(c);
    } catch (e) {}
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 1500);
    return fetch('https://ipwho.is/', { signal: ctrl.signal })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var cc = (d && d.country_code) ? d.country_code : '';
        try { localStorage.setItem('amz_cc', cc || ''); } catch (e) {}
        return cc;
      })
      .catch(function () {
        // 兜底：ipapi.co
        return fetch('https://ipapi.co/json/')
          .then(function (r) { return r.json(); })
          .then(function (d) {
            var cc = (d && d.country_code) ? d.country_code : '';
            try { localStorage.setItem('amz_cc', cc || ''); } catch (e) {}
            return cc;
          })
          .catch(function () { return ''; });
      })
      .finally(function () { clearTimeout(timer); });
  }


  // ===== GA4 亚马逊推广链接点击追踪（2026-12-26，衡量 ID G-JX42K3RMSC）=====
  // 捕获阶段监听 <a> 点击，读取最终跳转 href（若地理路由已执行则为重写后的 href）。
  // 不拦截默认跳转；transport_type: beacon 保证页面卸载前可靠送达。
  function hasAttrUp(el, attr, re, maxDepth) {
    var n = el, d = 0;
    while (n && n !== document && d < maxDepth) {
      var v = (n.getAttribute && n.getAttribute(attr)) || '';
      if (re.test(v)) return true;
      n = n.parentNode; d++;
    }
    return false;
  }
  function closestTag(el, selector) {
    if (el && el.closest) {
      try { return el.closest(selector); } catch (e) {}
    }
    return null;
  }
  function linkLocation(a) {
    if (hasAttrUp(a, 'style', /fff8e1|255,\s*248,\s*225/i, 10) ||
        hasAttrUp(a, 'class', /promo|recommend/i, 6)) return 'promo_box';
    if (closestTag(a, 'nav, header, footer')) return 'nav';
    var path = (location && location.pathname) || '';
    if (path === '/' || /\/index(?:-en)?\.html$/.test(path)) return 'index';
    if (closestTag(a, 'p, li, td, blockquote')) return 'inline';
    return 'other';
  }
  function onDocClick(e) {
    try {
      var node = e.target;
      var a = null;
      while (node && node !== document) {
        if (String(node.tagName).toUpperCase() === 'A' && node.href) { a = node; break; }
        node = node.parentNode;
      }
      if (!a) return;
      var u;
      try { u = new URL(a.href); } catch (err) { return; }
      if (!/(^|\.)amazon\.(com|co\.jp)$/i.test(u.hostname)) return;
      var mAsin = u.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[/?]|$)/i);
      var ltype = mAsin ? 'product' : ((u.pathname === '/s' || u.searchParams.get('k')) ? 'search' : 'other');
      var htmlLang = (document.documentElement && document.documentElement.lang) || '';
      if (typeof window.gtag === 'function') {
        window.gtag('event', 'amazon_affiliate_click', {
          affiliate_url: String(a.href).slice(0, 490),
          affiliate_host: u.hostname,
          affiliate_tag: u.searchParams.get('tag') || 'no_tag',
          asin: mAsin ? mAsin[1].toUpperCase() : 'none',
          link_type: ltype,
          link_location: linkLocation(a),
          page_lang: htmlLang.toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en',
          transport_type: 'beacon'
        });
      }
    } catch (err) {}
  }
  document.addEventListener('click', onDocClick, true);

  function init() { getCountry().then(apply); }

  if (document.readyState !== 'loading') { init(); }
  else { document.addEventListener('DOMContentLoaded', init); }
})();
