import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

/**
 * 答题题库加载与匹配（与前端 studyQuestionsFromJSON.js 同源逻辑）
 * 题库文件 answer.json 位于前端静态资源目录 (public/ 会被 vite build 原样拷进 dist)。
 */

export interface StudyQuestion {
  name: string;
  value: number;
}

let questionsCache: StudyQuestion[] | null = null;

function candidatePaths(): string[] {
  const candidates: string[] = [];
  const envDir = process.env.XYZW_STATIC_DIR;
  if (envDir) candidates.push(path.join(envDir, 'answer.json'));
  // 本地 dev / 生产 cwd = server/ → 仓库根 public/
  candidates.push(path.resolve(process.cwd(), '../public/answer.json'));
  // 兜底: dist 内相对位置
  candidates.push(path.resolve(process.cwd(), '../web/answer.json'));
  return candidates;
}

function loadQuestions(): StudyQuestion[] {
  if (questionsCache) return questionsCache;
  for (const file of candidatePaths()) {
    try {
      if (!existsSync(file)) continue;
      const data = JSON.parse(readFileSync(file, 'utf-8'));
      if (Array.isArray(data) && data.length > 0) {
        questionsCache = data.filter(
          (it: any) => it && typeof it.name === 'string' && it.name !== '' && Number.isFinite(it.value),
        ) as StudyQuestion[];
        return questionsCache;
      }
    } catch {
      // 尝试下一个候选路径
    }
  }
  return [];
}

/** 预加载题库, 返回题目数量 */
export function preloadStudyQuestions(): number {
  return loadQuestions().length;
}

/** 模糊匹配: 去空格/转小写后互为包含 */
function matchQuestion(db: string, actual: string): boolean {
  const cleanDb = db.replace(/\s+/g, '').toLowerCase();
  const cleanActual = actual.replace(/\s+/g, '').toLowerCase();
  return cleanActual.includes(cleanDb) || cleanDb.includes(cleanActual);
}

/** 查题, 未命中返回 null */
export function findStudyAnswer(question: string): number | null {
  const questions = loadQuestions();
  if (!question) return null;
  for (const item of questions) {
    if (matchQuestion(item.name, question)) return item.value;
  }
  return null;
}
