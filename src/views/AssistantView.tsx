import React, { useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Send,
  Plus,
  AlertCircle,
  Loader2,
  CalendarPlus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type {
  AIInsights,
  ChatMessage,
  CompletionMap,
  GeneratedRoutineItem,
  GeneratedRoutinePlan,
  Habit,
  RoutineItem,
  SuggestedHabit,
  UserPreferences,
} from '../types';
import { formatTime12h, getTodayKey, makeId } from '../utils/dates';
import { buildAIContextPayload } from '../utils/stats';

interface AssistantViewProps {
  habits: Habit[];
  completions: CompletionMap;
  routines: RoutineItem[];
  preferences: UserPreferences;
  chatHistory: ChatMessage[];
  lastInsights: AIInsights | null;
  lastRoutinePlan: GeneratedRoutinePlan | null;
  onUpdateChatHistory: (messages: ChatMessage[]) => void;
  onSaveInsights: (insights: AIInsights) => void;
  onSaveRoutinePlan: (plan: GeneratedRoutinePlan) => void;
  onAddSuggestedHabit: (habit: SuggestedHabit) => void;
  onImportRoutineItems: (items: GeneratedRoutineItem[], replaceExisting: boolean) => void;
}

const QUICK_PROMPTS = [
  'Which habit am I struggling with most and how can I fix it?',
  'Give me a realistic 15-minute morning habit to build momentum.',
  'How can I improve my consistency this week?',
  'Give me practical motivation based on my recent progress.',
];

export const AssistantView: React.FC<AssistantViewProps> = ({
  habits,
  completions,
  routines,
  preferences,
  chatHistory,
  lastInsights,
  lastRoutinePlan,
  onUpdateChatHistory,
  onSaveInsights,
  onSaveRoutinePlan,
  onAddSuggestedHabit,
  onImportRoutineItems,
}) => {
  const todayKey = getTodayKey();
  const [activeTab, setActiveTab] = useState<'insights' | 'routine' | 'chat'>('insights');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Routine builder form state
  const [routineGoal, setRoutineGoal] = useState(preferences.primaryGoal);
  const [wakeTime, setWakeTime] = useState(preferences.wakeTime || '07:00');
  const [sleepTime, setSleepTime] = useState(preferences.sleepTime || '23:00');

  // Chat state
  const [inputMessage, setInputMessage] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  const aiContext = useMemo(
    () => buildAIContextPayload(habits, completions, routines, preferences, todayKey),
    [habits, completions, routines, preferences, todayKey]
  );

  const strugglingHabit = useMemo(() => {
    if (aiContext.habits.length === 0) return null;
    return [...aiContext.habits].sort((a, b) => a.completionRate14d - b.completionRate14d)[0];
  }, [aiContext.habits]);

  const callAI = async (payload: Record<string, unknown>) => {
    setError(null);
    setLoading(true);
    try {
      const response = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, context: aiContext }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || `Request failed with status ${response.status}`);
      }
      return data;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach the AI Assistant right now.';
      setError(msg);
      return null;
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateInsights = async () => {
    const data = await callAI({ mode: 'insights' });
    if (data?.insights) {
      onSaveInsights({ ...data.insights, generatedAt: data.generatedAt });
    }
  };

  const handleGenerateRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!routineGoal.trim()) {
      setError('Please describe your goals before generating a routine.');
      return;
    }
    const data = await callAI({
      mode: 'generate_routine',
      routineGoal: routineGoal.trim(),
      wakeTime,
      sleepTime,
    });
    if (data?.routinePlan) {
      onSaveRoutinePlan({ ...data.routinePlan, generatedAt: data.generatedAt });
    }
  };

  const handleSendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? inputMessage).trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: makeId('msg'),
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...chatHistory, userMsg];
    onUpdateChatHistory(nextHistory);
    setInputMessage('');

    const data = await callAI({
      mode: 'chat',
      message: text,
      history: chatHistory.map((m) => ({ role: m.role, content: m.content })),
    });

    if (data?.reply) {
      const assistantMsg: ChatMessage = {
        id: makeId('msg'),
        role: 'assistant',
        content: data.reply,
        timestamp: new Date().toISOString(),
      };
      onUpdateChatHistory([...nextHistory, assistantMsg]);
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
    }
  };

  return (
    <div className="space-y-6 animate-view-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            AI Habit Assistant
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Personalized coaching powered by your actual habit completion data.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#131C31] border border-transparent dark:border-slate-800 self-start">
          {(
            [
              { id: 'insights', label: 'Insights' },
              { id: 'routine', label: 'Routine Builder' },
              { id: 'chat', label: 'Coach Chat' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setError(null);
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Real Data Snapshot Sent to AI */}
      <div className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-4 sm:px-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
        <span>
          Active habits:{' '}
          <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {aiContext.totalHabits}
          </strong>
        </span>
        <span>
          14-day rate:{' '}
          <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {aiContext.completionRate14d}%
          </strong>
        </span>
        <span>
          Current streak:{' '}
          <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {aiContext.overallStreak}d
          </strong>
        </span>
        <span>
          Lowest habit:{' '}
          <strong className="text-slate-900 dark:text-slate-100">
            {strugglingHabit ? `${strugglingHabit.name} (${strugglingHabit.completionRate14d}%)` : 'None yet'}
          </strong>
        </span>
        <span>
          Routine items:{' '}
          <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {routines.length}
          </strong>
        </span>
      </div>

      {/* Error banner (honest, never replaced by fake AI output) */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-500/10 p-4 flex items-start gap-3"
        >
          <AlertCircle className="w-4.5 h-4.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="text-sm text-rose-800 dark:text-rose-200 leading-relaxed">
            <p className="font-medium">Unable to complete AI request</p>
            <p className="text-xs mt-0.5 opacity-90">{error}</p>
          </div>
        </div>
      )}

      {/* TAB 1: INSIGHTS */}
      {activeTab === 'insights' && (
        <div className="space-y-6">
          <div className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Personalized Habit Analysis
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Identify struggling habits, get tailored habit suggestions, and uncover realistic routine improvements based strictly on your tracked history.
              </p>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={handleGenerateInsights}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Analyzing...
                </>
              ) : (
                <>
                  {lastInsights ? <RefreshCw className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                  {lastInsights ? 'Refresh Analysis' : 'Analyze My Habits'}
                </>
              )}
            </button>
          </div>

          {lastInsights && (
            <div className="space-y-6">
              {/* Summary + Motivation */}
              <div className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Progress Summary
                  </h3>
                  {lastInsights.generatedAt && (
                    <span className="text-xs text-slate-400 font-mono">
                      Updated {new Date(lastInsights.generatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {lastInsights.summary}
                </p>
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-sm italic text-indigo-700 dark:text-indigo-300">
                    &ldquo;{lastInsights.motivationalMessage}&rdquo;
                  </p>
                </div>
              </div>

              {/* Strengths & Struggles */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
                    What&apos;s Working Well
                  </h3>
                  <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                    {lastInsights.strengths.map((item, i) => (
                      <li key={i} className="leading-relaxed">
                        <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400 mr-2">
                          0{i + 1}.
                        </span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
                    Habits Needing Attention
                  </h3>
                  {lastInsights.struggles.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No major friction habits flagged right now.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {lastInsights.struggles.map((s, i) => (
                        <li key={i} className="py-3 first:pt-0 last:pb-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {s.habitName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {s.observation}
                          </p>
                          <p className="text-xs text-indigo-700 dark:text-indigo-300 mt-1">
                            Try: {s.suggestion}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              {/* Suggested New Habits */}
              <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
                  Suggested Habits to Add
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {lastInsights.suggestedHabits.map((habit, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {habit.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {habit.category} · {habit.frequency} · {habit.targetDurationMinutes} min
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                          {habit.reason}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddSuggestedHabit(habit)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-indigo-200 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add to My Habits
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              {/* Routine Improvements & Productivity Tips */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
                    Routine Improvements
                  </h3>
                  <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                    {lastInsights.routineImprovements.map((tip, i) => (
                      <li key={i} className="leading-relaxed">
                        <span className="font-mono text-xs text-blue-600 dark:text-blue-400 mr-2">
                          0{i + 1}.
                        </span>
                        {tip}
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
                    Productivity Tips
                  </h3>
                  <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                    {lastInsights.productivityTips.map((tip, i) => (
                      <li key={i} className="leading-relaxed">
                        <span className="font-mono text-xs text-indigo-600 dark:text-indigo-400 mr-2">
                          0{i + 1}.
                        </span>
                        {tip}
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ROUTINE BUILDER */}
      {activeTab === 'routine' && (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerateRoutine}
            className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Generate a Realistic Daily Routine
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Tell the assistant your goals and schedule window. It will build a balanced timeline tailored to your active habits.
              </p>
            </div>

            <div>
              <label htmlFor="ai-routine-goal" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Your focus &amp; goals
              </label>
              <textarea
                id="ai-routine-goal"
                rows={2}
                value={routineGoal}
                onChange={(e) => setRoutineGoal(e.target.value)}
                placeholder="e.g., Balance university coding classes with morning exercise, better sleep, and daily reading"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 resize-none outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 items-end">
              <div>
                <label htmlFor="ai-wake-time" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Wake time
                </label>
                <input
                  id="ai-wake-time"
                  type="time"
                  value={wakeTime}
                  onChange={(e) => setWakeTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 font-mono tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="ai-sleep-time" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Sleep time
                </label>
                <input
                  id="ai-sleep-time"
                  type="time"
                  value={sleepTime}
                  onChange={(e) => setSleepTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 font-mono tabular-nums"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Building...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Generate Routine
                  </>
                )}
              </button>
            </div>
          </form>

          {lastRoutinePlan && (
            <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {lastRoutinePlan.title}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    {lastRoutinePlan.overview}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onImportRoutineItems(lastRoutinePlan.items, false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    Append All
                  </button>
                  <button
                    type="button"
                    onClick={() => onImportRoutineItems(lastRoutinePlan.items, true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 text-white cursor-pointer whitespace-nowrap"
                  >
                    Replace Routine
                  </button>
                </div>
              </div>

              <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {lastRoutinePlan.items.map((item, idx) => (
                  <li key={idx} className="px-6 py-4 flex items-start justify-between gap-4">
                    <div className="flex items-start gap-4 min-w-0">
                      <span className="w-18 shrink-0 text-xs font-mono tabular-nums font-medium text-indigo-600 dark:text-indigo-400 pt-0.5">
                        {formatTime12h(item.time)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="capitalize">{item.period}</span> · {item.durationMinutes} min
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                          {item.reason}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onImportRoutineItems([item], false)}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Add
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* TAB 3: COACH CHAT */}
      {activeTab === 'chat' && (
        <section className="rounded-xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 flex flex-col h-[560px]">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Coaching Conversation
            </h2>
            {chatHistory.length > 0 && (
              <button
                type="button"
                onClick={() => onUpdateChatHistory([])}
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {chatHistory.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto">
                <Sparkles className="w-6 h-6 text-indigo-600 dark:text-indigo-400 mb-3" />
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Ask your personal habit coach anything
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-5">
                  Responses use your real habit list, completion rates, streaks, and routine schedule.
                </p>
                <div className="flex flex-col gap-2 w-full">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleSendMessage(q)}
                      disabled={loading}
                      className="text-left text-xs px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chatHistory.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-indigo-600 dark:bg-indigo-500 text-white'
                        : 'bg-slate-100 dark:bg-[#0F172A] text-slate-800 dark:text-slate-200 border border-slate-200/70 dark:border-slate-800'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))
            )}
            {loading && (
              <div className="flex justify-start">
                <div className="rounded-xl px-4 py-3 bg-slate-100 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400 text-xs flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Thinking based on your habit history...
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              placeholder="Ask for routine advice, motivation, or habit ideas..."
              className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={loading || !inputMessage.trim()}
              aria-label="Send message"
              className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      )}
    </div>
  );
};
