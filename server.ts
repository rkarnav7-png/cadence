import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function mapGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|503)\b/);
  const statusCode = statusMatch ? Number(statusMatch[1]) : 500;

  if (statusCode === 401 || statusCode === 403 || raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'The Gemini API key appears invalid or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (statusCode === 429 || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota was reached. Please wait a moment and try again.',
    };
  }
  if (statusCode === 404 || raw.includes('NOT_FOUND')) {
    return {
      status: 404,
      message: 'The configured Gemini model could not be found. Please check model availability.',
    };
  }
  return {
    status: statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    message: raw || 'Unable to generate an AI response right now.',
  };
}

interface HabitContextItem {
  name: string;
  category: string;
  frequency: string;
  targetDurationMinutes: number;
  completionRate14d: number;
  currentStreak: number;
  longestStreak: number;
  completedLast7d: number;
  scheduledLast7d: number;
  isSample?: boolean;
  goal?: string;
}

interface RoutineContextItem {
  title: string;
  period: string;
  time: string;
  durationMinutes: number;
}

interface UserHabitContext {
  userName?: string;
  todayDate?: string;
  primaryGoal?: string;
  wakeTime?: string;
  sleepTime?: string;
  totalHabits: number;
  completedToday: number;
  pendingToday: number;
  overallStreak: number;
  longestOverallStreak: number;
  completionRate7d: number;
  completionRate14d: number;
  completionRate30d: number;
  trendDirection: 'improving' | 'steady' | 'declining' | 'insufficient_data';
  habits: HabitContextItem[];
  routine: RoutineContextItem[];
}

function formatContextPrompt(ctx: UserHabitContext): string {
  const habitsText =
    ctx.habits.length === 0
      ? 'No habits created yet.'
      : ctx.habits
          .map(
            (h) =>
              `- ${h.name} (${h.category}, ${h.frequency}, ${h.targetDurationMinutes}m target${h.isSample ? ', sample' : ''}): 14-day rate ${h.completionRate14d}%, last 7 days ${h.completedLast7d}/${h.scheduledLast7d}, current streak ${h.currentStreak}d, best streak ${h.longestStreak}d${h.goal ? `, personal goal: "${h.goal}"` : ''}`
          )
          .join('\n');

  const routineText =
    ctx.routine.length === 0
      ? 'No routine activities scheduled yet.'
      : ctx.routine
          .map((r) => `- [${r.period} @ ${r.time}] ${r.title} (${r.durationMinutes}m)`)
          .join('\n');

  return [
    `User name: ${ctx.userName || 'Friend'}`,
    `Today's date: ${ctx.todayDate || 'Today'}`,
    `Primary personal goal: ${ctx.primaryGoal || 'Build consistent daily habits and improve focus'}`,
    `Typical wake time: ${ctx.wakeTime || '07:00'}, sleep time: ${ctx.sleepTime || '23:00'}`,
    `Total active habits: ${ctx.totalHabits} (Completed today: ${ctx.completedToday}, Pending today: ${ctx.pendingToday})`,
    `Overall active streak: ${ctx.overallStreak} days (Longest overall streak: ${ctx.longestOverallStreak} days)`,
    `Completion rates: 7-day ${ctx.completionRate7d}%, 14-day ${ctx.completionRate14d}%, 30-day ${ctx.completionRate30d}%`,
    `Recent trend: ${ctx.trendDirection}`,
    '',
    'Habits & completion history:',
    habitsText,
    '',
    'Current daily routine:',
    routineText,
  ].join('\n');
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post('/api/ai/analyze', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'AI Assistant is not configured yet because GEMINI_API_KEY is missing on the server. All other habit tracking features continue to work normally.',
      });
      return;
    }

    const { mode, context, message, history, routineGoal, wakeTime, sleepTime } = req.body ?? {};
    if (!mode || !context || typeof context !== 'object') {
      res.status(400).json({ error: 'Invalid request payload.' });
      return;
    }

    const safeContext = context as UserHabitContext;
    const contextBlock = formatContextPrompt(safeContext);

    try {
      if (mode === 'insights') {
        const systemInstruction =
          'You are Cadence, a practical, empathetic personal habit coach and routine analyst. ' +
          'Base every observation strictly on the actual user habit data provided. Never invent completion percentages, streaks, or habit names that are not in the data. ' +
          'If the user has very few habits or low history, acknowledge that honestly and suggest starter habits. ' +
          'If progress is declining, provide warm, realistic recovery strategies rather than guilt. Keep prose crisp and actionable.';

        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: systemInstruction,
          input: `Analyze this user's real habit tracking data and return personalized coaching insights:\n\n${contextBlock}`,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                summary: {
                  type: 'string',
                  description: '2-3 sentence honest overview of their actual habit performance and trend.',
                },
                strengths: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Up to 3 specific strengths grounded in their actual data.',
                },
                struggles: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      habitName: { type: 'string' },
                      observation: { type: 'string' },
                      suggestion: { type: 'string' },
                    },
                    required: ['habitName', 'observation', 'suggestion'],
                  },
                  description: 'Up to 3 habits with the lowest completion rate or friction, and how to fix each.',
                },
                suggestedHabits: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' },
                      category: {
                        type: 'string',
                        enum: ['Health', 'Fitness', 'Learning', 'Productivity', 'Mindfulness', 'Sleep', 'Personal'],
                      },
                      frequency: { type: 'string', enum: ['daily', 'weekly'] },
                      targetDurationMinutes: { type: 'integer' },
                      description: { type: 'string' },
                      goal: { type: 'string' },
                      reason: { type: 'string' },
                    },
                    required: ['name', 'category', 'frequency', 'targetDurationMinutes', 'description', 'goal', 'reason'],
                  },
                  description: '3 complementary healthy, productive habits not already in their list.',
                },
                routineImprovements: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '3 concrete improvements to their morning, afternoon, or evening routine.',
                },
                productivityTips: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '3 tailored productivity tips linked to their actual schedule and goals.',
                },
                motivationalMessage: {
                  type: 'string',
                  description: 'A grounded, encouraging 1-2 sentence message tailored to their current trend.',
                },
              },
              required: [
                'summary',
                'strengths',
                'struggles',
                'suggestedHabits',
                'routineImprovements',
                'productivityTips',
                'motivationalMessage',
              ],
            },
          },
        });

        const rawJson = interaction.output_text?.trim();
        if (!rawJson) {
          throw new Error('Empty response received from Gemini.');
        }
        const parsed = JSON.parse(rawJson);
        res.json({ insights: parsed, generatedAt: new Date().toISOString() });
        return;
      }

      if (mode === 'generate_routine') {
        const goalsText =
          typeof routineGoal === 'string' && routineGoal.trim()
            ? routineGoal.trim()
            : safeContext.primaryGoal || 'Build a balanced, productive daily routine';
        const wake = typeof wakeTime === 'string' && wakeTime.trim() ? wakeTime.trim() : safeContext.wakeTime || '07:00';
        const sleep = typeof sleepTime === 'string' && sleepTime.trim() ? sleepTime.trim() : safeContext.sleepTime || '23:00';

        const systemInstruction =
          'You are Cadence, a practical daily routine planner. Create realistic, sustainable schedules between the user wake time and sleep time, incorporating their existing habits where relevant without overcrowding the day. Use 24-hour HH:mm format for times.';

        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: systemInstruction,
          input: `Design a realistic daily routine for this user.\nDesired goal: ${goalsText}\nWake time: ${wake}\nSleep time: ${sleep}\n\nCurrent habit context:\n${contextBlock}`,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                overview: { type: 'string' },
                items: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      period: { type: 'string', enum: ['morning', 'afternoon', 'evening'] },
                      time: { type: 'string', description: '24-hour time in HH:mm format' },
                      durationMinutes: { type: 'integer' },
                      reason: { type: 'string' },
                    },
                    required: ['title', 'period', 'time', 'durationMinutes', 'reason'],
                  },
                },
              },
              required: ['title', 'overview', 'items'],
            },
          },
        });

        const rawJson = interaction.output_text?.trim();
        if (!rawJson) {
          throw new Error('Empty response received from Gemini.');
        }
        const parsed = JSON.parse(rawJson);
        res.json({ routinePlan: parsed, generatedAt: new Date().toISOString() });
        return;
      }

      if (mode === 'chat') {
        const userMessage = typeof message === 'string' ? message.trim() : '';
        if (!userMessage) {
          res.status(400).json({ error: 'Please enter a message.' });
          return;
        }
        if (userMessage.length > 2000) {
          res.status(400).json({ error: 'Message is too long (maximum 2000 characters).' });
          return;
        }

        const systemInstruction =
          'You are Cadence, a warm, concise, evidence-based personal habit and routine coach. ' +
          'You have access to the user real habit tracking data below. Reference their real habit names, completion rates, and streaks accurately—never make up numbers. ' +
          'Keep replies practical, structured cleanly with short paragraphs or bullet points (no excessive markdown clutter), and under 220 words unless they ask for a detailed plan.\n\n' +
          contextBlock;

        const safeHistory = Array.isArray(history)
          ? history
              .filter(
                (m): m is { role: 'user' | 'assistant'; content: string } =>
                  m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim().length > 0
              )
              .slice(-10)
          : [];

        const inputItems = [
          ...safeHistory.map((m) =>
            m.role === 'user'
              ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: m.content.slice(0, 2000) }] }
              : { type: 'model_output' as const, content: [{ type: 'text' as const, text: m.content.slice(0, 2000) }] }
          ),
          { type: 'user_input' as const, content: [{ type: 'text' as const, text: userMessage }] },
        ];

        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: systemInstruction,
          input: inputItems,
          store: false,
        });

        const reply = interaction.output_text?.trim();
        if (!reply) {
          throw new Error('No response text returned by Gemini.');
        }
        res.json({ reply });
        return;
      }

      res.status(400).json({ error: `Unsupported AI mode: ${String(mode)}` });
    } catch (error) {
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname);
    const indexHtml = fs.existsSync(path.join(distPath, 'index.html'))
      ? path.join(distPath, 'index.html')
      : path.resolve(process.cwd(), 'dist', 'index.html');
    const staticDir = path.dirname(indexHtml);
    app.use(express.static(staticDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(indexHtml);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cadence server running on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
