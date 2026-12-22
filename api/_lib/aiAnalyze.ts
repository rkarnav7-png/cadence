import { GoogleGenAI } from '@google/genai';

const GEMINI_MODEL = 'gemini-helium';

export interface HabitContextItem {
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

export interface RoutineContextItem {
  title: string;
  period: string;
  time: string;
  durationMinutes: number;
}

export interface UserHabitContext {
  userName?: string;
  todayDate?: string;
  primaryGoal?: string;
  wakeTime?: string;
  sleepTime?: string;
  totalHabits?: number;
  completedToday?: number;
  pendingToday?: number;
  overallStreak?: number;
  longestOverallStreak?: number;
  completionRate7d?: number;
  completionRate14d?: number;
  completionRate30d?: number;
  trendDirection?: 'improving' | 'steady' | 'declining' | 'insufficient_data';
  habits?: HabitContextItem[];
  routine?: RoutineContextItem[];
}

export interface AnalyzeResult {
  status: number;
  body: Record<string, unknown>;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractStatusCode(error: unknown): number | null {
  if (typeof error === 'object' && error !== null) {
    const maybeStatus = (error as { status?: unknown; statusCode?: unknown }).status ??
      (error as { statusCode?: unknown }).statusCode;
    if (typeof maybeStatus === 'number' && maybeStatus >= 400 && maybeStatus < 600) {
      return maybeStatus;
    }
  }
  const raw = error instanceof Error ? error.message : String(error);
  const match = raw.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  return match ? Number(match[1]) : null;
}

function mapGeminiError(error: unknown): AnalyzeResult {
  const raw = error instanceof Error ? error.message : String(error);
  const statusCode = extractStatusCode(error);

  if (
    statusCode === 401 ||
    statusCode === 403 ||
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.toLowerCase().includes('api key not valid')
  ) {
    return {
      status: 403,
      body: {
        error:
          'The Gemini API key appears invalid or lacks permission. Please verify GEMINI_API_KEY in your environment variables (Vercel Project Settings > Environment Variables, or Settings > Secrets).',
      },
    };
  }

  if (statusCode === 429 || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      body: {
        error: 'Gemini API rate limit or quota was reached. Please wait a moment and try again.',
      },
    };
  }

  if (statusCode === 404 || raw.includes('NOT_FOUND')) {
    return {
      status: 404,
      body: {
        error: `The configured Gemini model (${GEMINI_MODEL}) could not be found or is unavailable for your API key.`,
      },
    };
  }

  if (statusCode === 400 || raw.includes('INVALID_ARGUMENT')) {
    return {
      status: 400,
      body: {
        error: 'The AI request could not be processed. Please review your input and try again.',
      },
    };
  }

  if (statusCode === 503 || statusCode === 504 || raw.toLowerCase().includes('timeout')) {
    return {
      status: 503,
      body: {
        error: 'The Gemini API is temporarily unavailable or timed out. Please try again shortly.',
      },
    };
  }

  return {
    status: statusCode && statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    body: {
      error: raw || 'Unable to generate an AI response right now.',
    },
  };
}

function parseJsonResponse(rawText: string | undefined): Record<string, unknown> {
  const trimmed = rawText?.trim();
  if (!trimmed) {
    throw new Error('Empty response received from Gemini.');
  }
  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  try {
    const parsed = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Gemini returned an unexpected JSON shape.');
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw new Error('Gemini returned malformed JSON. Please try again.');
  }
}

function formatContextPrompt(ctx: UserHabitContext): string {
  const habits = Array.isArray(ctx.habits) ? ctx.habits : [];
  const routine = Array.isArray(ctx.routine) ? ctx.routine : [];

  const habitsText =
    habits.length === 0
      ? 'No habits created yet.'
      : habits
          .map(
            (h) =>
              `- ${h.name} (${h.category}, ${h.frequency}, ${h.targetDurationMinutes}m target${h.isSample ? ', sample' : ''}): 14-day rate ${h.completionRate14d}%, last 7 days ${h.completedLast7d}/${h.scheduledLast7d}, current streak ${h.currentStreak}d, best streak ${h.longestStreak}d${h.goal ? `, personal goal: "${h.goal}"` : ''}`
          )
          .join('\n');

  const routineText =
    routine.length === 0
      ? 'No routine activities scheduled yet.'
      : routine
          .map((r) => `- [${r.period} @ ${r.time}] ${r.title} (${r.durationMinutes}m)`)
          .join('\n');

  return [
    `User name: ${ctx.userName || 'Friend'}`,
    `Today's date: ${ctx.todayDate || 'Today'}`,
    `Primary personal goal: ${ctx.primaryGoal || 'Build consistent daily habits and improve focus'}`,
    `Typical wake time: ${ctx.wakeTime || '07:00'}, sleep time: ${ctx.sleepTime || '23:00'}`,
    `Total active habits: ${ctx.totalHabits ?? habits.length} (Completed today: ${ctx.completedToday ?? 0}, Pending today: ${ctx.pendingToday ?? 0})`,
    `Overall active streak: ${ctx.overallStreak ?? 0} days (Longest overall streak: ${ctx.longestOverallStreak ?? 0} days)`,
    `Completion rates: 7-day ${ctx.completionRate7d ?? 0}%, 14-day ${ctx.completionRate14d ?? 0}%, 30-day ${ctx.completionRate30d ?? 0}%`,
    `Recent trend: ${ctx.trendDirection ?? 'insufficient_data'}`,
    '',
    'Habits & completion history:',
    habitsText,
    '',
    'Current daily routine:',
    routineText,
  ].join('\n');
}

export async function analyzeHabitRequest(rawBody: unknown): Promise<AnalyzeResult> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      status: 503,
      body: {
        error:
          'AI Assistant is not configured yet because GEMINI_API_KEY is missing on the server. Add GEMINI_API_KEY in your Vercel Environment Variables (or Settings > Secrets) and redeploy. All other habit tracking features continue to work normally.',
      },
    };
  }

  if (!rawBody || typeof rawBody !== 'object') {
    return {
      status: 400,
      body: { error: 'Invalid JSON request payload.' },
    };
  }

  const { mode, context, message, history, routineGoal, wakeTime, sleepTime } = rawBody as Record<string, unknown>;
  if (typeof mode !== 'string' || !context || typeof context !== 'object') {
    return {
      status: 400,
      body: { error: 'Invalid request payload. Both "mode" and "context" are required.' },
    };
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
        model: GEMINI_MODEL,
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

      const parsed = parseJsonResponse(interaction.output_text);
      return {
        status: 200,
        body: { insights: parsed, generatedAt: new Date().toISOString() },
      };
    }

    if (mode === 'generate_routine') {
      const goalsText =
        typeof routineGoal === 'string' && routineGoal.trim()
          ? routineGoal.trim()
          : safeContext.primaryGoal || 'Build a balanced, productive daily routine';
      const wake =
        typeof wakeTime === 'string' && wakeTime.trim() ? wakeTime.trim() : safeContext.wakeTime || '07:00';
      const sleep =
        typeof sleepTime === 'string' && sleepTime.trim() ? sleepTime.trim() : safeContext.sleepTime || '23:00';

      const systemInstruction =
        'You are Cadence, a practical daily routine planner. Create realistic, sustainable schedules between the user wake time and sleep time, incorporating their existing habits where relevant without overcrowding the day. Use 24-hour HH:mm format for times.';

      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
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

      const parsed = parseJsonResponse(interaction.output_text);
      return {
        status: 200,
        body: { routinePlan: parsed, generatedAt: new Date().toISOString() },
      };
    }

    if (mode === 'chat') {
      const userMessage = typeof message === 'string' ? message.trim() : '';
      if (!userMessage) {
        return {
          status: 400,
          body: { error: 'Please enter a message.' },
        };
      }
      if (userMessage.length > 2000) {
        return {
          status: 400,
          body: { error: 'Message is too long (maximum 2000 characters).' },
        };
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
                Boolean(m) &&
                typeof m === 'object' &&
                ((m as { role?: unknown }).role === 'user' || (m as { role?: unknown }).role === 'assistant') &&
                typeof (m as { content?: unknown }).content === 'string' &&
                (m as { content: string }).content.trim().length > 0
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
        model: GEMINI_MODEL,
        system_instruction: systemInstruction,
        input: inputItems,
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        throw new Error('No response text returned by Gemini.');
      }

      return {
        status: 200,
        body: { reply },
      };
    }

    return {
      status: 400,
      body: { error: `Unsupported AI mode: ${mode}` },
    };
  } catch (error) {
    return mapGeminiError(error);
  }
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}
