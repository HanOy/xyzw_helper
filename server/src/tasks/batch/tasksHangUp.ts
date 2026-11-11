import { BatchContext } from './context.js';
import { preloadStudyQuestions, findStudyAnswer } from './studyQuestions.js';

/**
 * 挂机、答题、签到类任务（单账号版）
 */
export function createTasksHangUp(ctx: BatchContext) {
  const claimHangUpRewards = async (): Promise<void> => {
    if (ctx.shouldStop) return;
    try {
      ctx.log('info', `=== 开始领取挂机: ${ctx.tokenId} ===`);
      ctx.log('info', `${ctx.tokenId} 领取挂机奖励`);
      await ctx.send("system_claimhangupreward", {}, 5000);
      await ctx.sleep(500);

      for (let i = 0; i < 4; i++) {
        if (ctx.shouldStop) break;
        ctx.log('info', `${ctx.tokenId} 挂机加钟 ${i + 1}/4`);
        await ctx.send("system_mysharecallback", { isSkipShareCard: true, type: 2 }, 5000);
        await ctx.sleep(500);
      }
      ctx.log('success', `=== ${ctx.tokenId} 领取挂机奖励完成 ===`);
    } catch (error) {
      ctx.log('error', `领取挂机奖励失败: ${(error as Error).message || "未知错误"}`);
      throw error;
    }
  };

  const batchAddHangUpTime = async (): Promise<void> => {
    if (ctx.shouldStop) return;
    try {
      ctx.log('info', `=== 开始一键加钟: ${ctx.tokenId} ===`);
      for (let i = 0; i < 4; i++) {
        if (ctx.shouldStop) break;
        ctx.log('info', `${ctx.tokenId} 执行加钟 ${i + 1}/4`);
        await ctx.send("system_mysharecallback", { isSkipShareCard: true, type: 2 }, 5000);
        await ctx.sleep(500);
      }
      ctx.log('success', `=== ${ctx.tokenId} 加钟完成 ===`);
    } catch (error) {
      ctx.log('error', `加钟失败: ${(error as Error).message || "未知错误"}`);
      throw error;
    }
  };

  const batchStudy = async (): Promise<void> => {
    if (ctx.shouldStop) return;
    try {
      const questionCount = preloadStudyQuestions();
      if (questionCount === 0) {
        ctx.log('error', `题库加载失败: 未找到 answer.json (检查 XYZW_STATIC_DIR 或 public 目录)`);
        throw new Error('题库为空');
      }
      ctx.log('info', `题库加载完成, 共 ${questionCount} 题`);

      ctx.log('info', `=== 开始答题: ${ctx.tokenId} ===`);

      // 点火: 服务器下发题目 (响应 studyresp 含 questionList 与 study.id)
      const startResp: any = await ctx.send("study_startgame", {}, 15000);
      const questionList: any[] = startResp?.questionList;
      const studyId = startResp?.role?.study?.id;
      if (!Array.isArray(questionList) || questionList.length === 0 || studyId === undefined) {
        ctx.log('error', `未收到题目列表 (可能本周已答完)`);
        throw new Error('题目列表为空');
      }
      ctx.log('info', `收到 ${questionList.length} 道题目, 开始作答...`);

      // 逐题作答: 题库命中按题库, 未命中兜底答 1; 每题间隔 300ms
      let answered = 0;
      let fallback = 0;
      for (let i = 0; i < questionList.length; i++) {
        if (ctx.shouldStop) {
          ctx.log('warn', `${ctx.tokenId} 答题已停止 (${answered}/${questionList.length})`);
          return;
        }
        const q = questionList[i] ?? {};
        const questionText = String(q.question ?? '');
        const questionId = q.id;
        const answer = findStudyAnswer(questionText);
        if (answer === null) fallback++;
        const option = answer ?? 1;
        try {
          await ctx.send(
            "study_answer",
            { id: studyId, option: [option], questionId: [questionId] },
            8000,
          );
        } catch (e) {
          ctx.log('warn', `第 ${i + 1} 题作答失败: ${(e as Error).message || "未知错误"}, 继续`);
        }
        answered++;
        await ctx.sleep(300);
      }
      ctx.log('info', `答题完毕: ${answered} 题, 题库命中 ${answered - fallback}, 兜底 ${fallback}`);

      // 领取奖励档位 1~10
      await ctx.sleep(1500);
      for (let rewardId = 1; rewardId <= 10; rewardId++) {
        if (ctx.shouldStop) break;
        await ctx.sendNoAck("study_claimreward", { rewardId });
        await ctx.sleep(200);
      }
      ctx.sendNoAck("role_getroleinfo", {});
      ctx.log('success', `=== ${ctx.tokenId} 答题完成 ===`);
    } catch (error) {
      ctx.log('error', `答题失败: ${(error as Error).message || "未知错误"}`);
      throw error;
    }
  };

  const batchclubsign = async (): Promise<void> => {
    if (ctx.shouldStop) return;
    try {
      ctx.log('info', `=== 开始一键俱乐部签到: ${ctx.tokenId} ===`);
      if (ctx.shouldStop) return;
      await ctx.send("legion_signin", {}, 5000);
      await ctx.sleep(500);
      ctx.log('success', `=== ${ctx.tokenId} 俱乐部签到已完成 ===`);
    } catch (error) {
      ctx.log('error', `俱乐部签到失败: ${(error as Error).message || "未知错误"}`);
      throw error;
    }
  };

  return {
    claimHangUpRewards,
    batchAddHangUpTime,
    batchStudy,
    batchclubsign,
  };
}
