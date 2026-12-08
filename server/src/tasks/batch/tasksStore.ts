import { BatchContext } from './context.js';

/**
 * 商店类任务（单账号版）
 */
export function createTasksStore(ctx: BatchContext) {
  const legion_storebuygoods = async (): Promise<void> => {
    if (ctx.shouldStop) return;
    try {
      ctx.log('info', `=== 开始购买四圣碎片: ${ctx.tokenId} ===`);
      ctx.log('info', `${ctx.tokenId} 发送购买请求...`);

      const result = await ctx.send("legion_storebuygoods", { id: 6 }, 5000);
      await ctx.sleep((ctx.delayConfig as any).action);

      if ((result as any).error) {
        if ((result as any).error.includes("俱乐部商品购买数量超出上限")) {
          ctx.log('info', `${ctx.tokenId} 本周已购买过四圣碎片，跳过`);
        } else if ((result as any).error.includes("物品不存在")) {
          ctx.log('error', `${ctx.tokenId} 盐锭不足或未加入军团，购买失败`);
        } else {
          ctx.log('error', `${ctx.tokenId} 购买失败: ${(result as any).error}`);
        }
      } else {
        ctx.log('success', `${ctx.tokenId} 购买成功，获得四圣碎片`);
      }
    } catch (error) {
      ctx.log('error', `${ctx.tokenId} 购买过程出错: ${(error as Error).message}`);
      throw error;
    }
  };

  const legionStoreBuySkinCoins = async (): Promise<void> => {
    if (ctx.shouldStop) return;
    try {
      ctx.log('info', `=== 开始购买俱乐部5皮肤币: ${ctx.tokenId} ===`);
      ctx.log('info', `${ctx.tokenId} 发送购买请求...`);

      let result: any = null;
      for (let i = 0; i < 5; i++) {
        if (ctx.shouldStop) break;
        result = await ctx.send("legion_storebuygoods", { id: 1 }, 5000);
        await ctx.sleep((ctx.delayConfig as any).action);
      }

      if (result && result.error) {
        if (result.error.includes("俱乐部商品购买数量超出上限")) {
          ctx.log('info', `${ctx.tokenId} 本周已购买过皮肤币，跳过`);
        } else if (result.error.includes("物品不存在")) {
          ctx.log('error', `${ctx.tokenId} 盐锭不足或未加入军团，购买失败`);
        } else {
          ctx.log('error', `${ctx.tokenId} 购买失败: ${result.error}`);
        }
      } else {
        ctx.log('success', `${ctx.tokenId} 购买成功，获得皮肤币`);
      }
    } catch (error) {
      ctx.log('error', `${ctx.tokenId} 购买过程出错: ${(error as Error).message}`);
      throw error;
    }
  };

  const collection_claimfreereward = async (): Promise<void> => {
    if (ctx.shouldStop) return;
    try {
      ctx.log('info', `=== 开始免费领取珍宝阁: ${ctx.tokenId} ===`);
      ctx.log('info', `${ctx.tokenId} 发送珍宝阁免费领取请求...`);

      const result = await ctx.send("collection_claimfreereward", {}, 5000);
      await ctx.sleep((ctx.delayConfig as any).action);

      if ((result as any).error) {
        ctx.log('error', `${ctx.tokenId} 珍宝阁领取失败: ${(result as any).error}`);
      } else {
        ctx.log('success', `${ctx.tokenId} 珍宝阁领取成功`);
      }
    } catch (error) {
      ctx.log('error', `${ctx.tokenId} 珍宝阁领取过程出错: ${(error as Error).message}`);
      throw error;
    }
  };

  const store_purchase = async (): Promise<void> => {
    if (ctx.shouldStop) return;
    try {
      ctx.log('info', `=== 开始黑市一键采购: ${ctx.tokenId} ===`);
      ctx.log('info', `${ctx.tokenId} 发送黑市采购请求...`);

      const result = await ctx.send("store_purchase", {}, 5000);
      await ctx.sleep((ctx.delayConfig as any).action);

      if ((result as any).error) {
        ctx.log('error', `${ctx.tokenId} 黑市采购失败: ${(result as any).error}`);
      } else {
        ctx.log('success', `${ctx.tokenId} 黑市采购成功`);
      }
    } catch (error) {
      ctx.log('error', `${ctx.tokenId} 黑市采购过程出错: ${(error as Error).message}`);
      throw error;
    }
  };

  // 黑市目标商品槽位配置 (来自游戏客户端 GoodsConf 表, config_ap.json, 2026-09-15 提取):
  // goodsId 1~16 固定槽位, 服务端响应只有 buy_quantity/discount, 道具身份靠这张静态表。
  //   12 = 金鱼竿 (itemId 1012, 一份 5 根, 基础价 2500, 每日限购 1)
  //   14 = 白玉   (itemId 1022, 一份 800 个, 基础价 1600, 每日限购 1)
  //   15 = 彩玉   (itemId 1023, 一份 1 个, 基础价 500, 每日限购 1)
  // (itemId 身份确认: genieLevelConf bossReward 同关发 1022×1000~3000 与 1023×2~10,
  //  数量级对应海量消耗品白玉 / 稀有彩玉; 2026-12-08 提取)
  const TARGET_GOODS: Record<string | number, { name: string; per: number; unit: string }> = {
    12: { name: '金鱼竿', per: 5, unit: '根' },
    14: { name: '白玉', per: 800, unit: '个' },
    15: { name: '彩玉', per: 1, unit: '个' },
  };
  // 防死循环保险: 黑市刷新次数用尽前理论轮次很小
  const MAX_ROD_ROUNDS = 60;

  /**
   * 一键采购金鱼竿+白玉+彩玉: 买光当前黑市的三个目标商品 → 刷新黑市 → 继续买,
   * 直到刷新次数用尽。store_goodslist 响应结构无历史样本, 做多形态防御解析;
   * 解析失败时把原始响应截断打进日志, 便于按真实结构修正字段名。
   */
  const store_purchase_gold_rod = async (): Promise<void> => {
    if (ctx.shouldStop) return;
    try {
      ctx.log('info', `=== 开始一键采购(金鱼竿+白玉+彩玉): ${ctx.tokenId} ===`);

      const extractGoods = (resp: any): any[] => {
        if (!resp || typeof resp !== 'object') return [];
        const raw =
          resp.goodsList ?? resp.goods ?? resp.list ?? resp.goods_list ??
          resp.data?.goodsList ?? resp.data?.goods ?? resp.store?.goodsList ?? [];
        if (Array.isArray(raw)) return raw;
        if (raw && typeof raw === 'object') {
          // 记录形态: goodsList: { "1": {...}, "2": {...} }, key 即 goodsId
          return Object.entries(raw).map(([gid, info]) => ({
            goodsId: /^\d+$/.test(gid) ? Number(gid) : gid,
            ...(typeof info === 'object' && info !== null ? info : { value: info }),
          }));
        }
        return [];
      };
      const isTarget = (g: any): boolean =>
        [g?.itemId, g?.item_id, g?.item?.id, g?.item?.itemId, g?.goods?.itemId, g?.goods?.id]
          .some((id) => id != null && TARGET_GOODS[id] != null) ||
        TARGET_GOODS[getGoodsId(g)] != null;
      const getGoodsId = (g: any) => g?.goodsId ?? g?.id;
      // 实测 (2026-09-14): goodslist 响应只有 goodsList 记录 + refresh, 没有 itemId 字段。
      // refresh = 今日已刷新次数 (用户确认, 非剩余); 道具身份由客户端按 goodsId
      // 查本地配置得出 → 槽位映射固定, 用 TARGET_GOODS 兜底识别。
      const getRefreshUsed = (resp: any): number | undefined => {
        const v = resp?.refresh ?? resp?.data?.refresh ?? resp?.store?.refresh;
        return typeof v === 'number' ? v : undefined;
      };
      // 原始响应完整落日志 (分块), 结构不符时用来定位字段名
      const dumpRaw = (label: string, resp: any) => {
        const s = JSON.stringify(resp ?? null) ?? 'null';
        for (let i = 0; i < s.length; i += 600) {
          ctx.log('warn', `${ctx.tokenId} ${label}[${Math.floor(i / 600) + 1}]: ${s.slice(i, i + 600)}`);
        }
      };
      // GameSocket.send 遇到服务器错误码 (如 1300030 刷新次数用尽/金砖不足) 会直接
      // throw, 包一层转成 {error} 返回, 让循环里的错误分支统一处理而非中断整个任务
      const safeSend = async (cmd: string, params: Record<string, unknown> = {}, timeoutMs = 8000) => {
        try {
          return await ctx.send(cmd, params, timeoutMs);
        } catch (err) {
          return { error: (err as Error).message };
        }
      };

      // 按道具分桶统计
      const boughtCount: Record<string, number> = {};
      let boughtTotal = 0;
      let rounds = 0;

      while (!ctx.shouldStop && rounds < MAX_ROD_ROUNDS) {
        rounds++;
        const listResp: any = await safeSend('store_goodslist', { storeId: 1 }, 8000);
        await ctx.sleep((ctx.delayConfig as any).action);

        const goods = extractGoods(listResp);
        if (!goods.length) {
          dumpRaw('黑市商品列表为空或结构未识别, 原始响应', listResp);
          break;
        }

        const targets = goods.filter(isTarget);
        const refreshUsed = getRefreshUsed(listResp);
        const targetNames = targets
          .map((g) => TARGET_GOODS[getGoodsId(g)]?.name)
          .filter(Boolean)
          .join('+');
        ctx.log(
          'info',
          `${ctx.tokenId} 第 ${rounds} 轮: 黑市 ${goods.length} 件商品, 目标商品 ${targets.length} 件` +
            (targetNames ? ` [${targetNames}]` : '') +
            (refreshUsed !== undefined ? `, 今日已刷新 ${refreshUsed} 次` : ''),
        );
        if (!targets.length) {
          // goodsId→道具 是客户端本地配置映射, 识别不到说明 TARGET_GOODS 还没填对
          ctx.log('warn', `${ctx.tokenId} 黑市槽位中未识别到目标商品(金鱼竿/白玉/彩玉), 请确认 TARGET_GOODS 配置 (槽位号见游戏黑市)`);
          break;
        }

        let goldRunOut = false;
        for (const g of targets) {
          if (ctx.shouldStop) break;
          // 买指定商品必须用 store_buy; store_purchase 是"一键采购"(空参数, goodsId
          // 被忽略) — 之前误用导致返回成功但实际没买金鱼竿 (2026-09-16 游戏源码确认)
          const res: any = await safeSend('store_buy', { goodsId: getGoodsId(g) }, 8000);
          await ctx.sleep((ctx.delayConfig as any).action);
          const conf = TARGET_GOODS[getGoodsId(g)];
          if (res?.error) {
            ctx.log('warn', `${ctx.tokenId} 购买${conf?.name ?? '目标商品'}失败: ${res.error}`);
            // 金砖花光/限购后继续刷新也只是空转, 直接收尾
            if (/金砖|不足|限购|1300030/.test(String(res.error))) {
              goldRunOut = true;
              break;
            }
          } else {
            boughtCount[conf?.name ?? '未知'] = (boughtCount[conf?.name ?? '未知'] ?? 0) + conf.per;
            boughtTotal += conf.per;
            ctx.log('info', `${ctx.tokenId} 已购买${conf?.name ?? '目标商品'} x${conf.per}, 累计 ${boughtCount[conf?.name ?? '未知']} ${conf.unit}`);
          }
        }
        if (goldRunOut || ctx.shouldStop) break;

        const refreshResp: any = await safeSend('store_refresh', { storeId: 1 }, 8000);
        await ctx.sleep((ctx.delayConfig as any).action);
        if (refreshResp?.error) {
          const msg = String(refreshResp.error);
          // 1300030 = 今日刷新次数用尽, 属正常结束而非故障 (2026-09-15 实测确认)
          if (/1300030/.test(msg)) {
            ctx.log('info', `${ctx.tokenId} 黑市今日刷新次数已用尽, 采购结束`);
          } else {
            ctx.log('info', `${ctx.tokenId} 黑市刷新结束: ${msg}`);
          }
          break;
        }
        ctx.log('info', `${ctx.tokenId} 黑市已刷新 (第 ${rounds} 轮)`);
      }

      const boughtSummary = Object.entries(boughtCount)
        .map(([name, n]) => `${name} x${n}`)
        .join(', ');
      ctx.log(
        'success',
        `${ctx.tokenId} === 一键采购完成: 共购买 ${boughtTotal} 件 (${boughtSummary || '无'}), ${rounds} 轮 ===`,
      );
    } catch (error) {
      ctx.log('error', `${ctx.tokenId} 一键采购出错: ${(error as Error).message}`);
      throw error;
    }
  };

  return {
    legion_storebuygoods,
    legionStoreBuySkinCoins,
    store_purchase,
    store_purchase_gold_rod,
    collection_claimfreereward,
  };
}
