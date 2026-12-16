'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useAppStore, getTodayDate } from '@/stores/app-store';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  ArrowLeft, Send, Mic, MicOff, Bot, User, Trash2, Sparkles,
  Utensils, ChefHat, Apple, Moon, Dumbbell, Clock,
  Loader2, X, ChevronDown, ChevronUp, Zap, Scale,
  Nut, Stethoscope, Flame, FlameKindling, Plus, Check,
  Activity, Droplets, BedDouble, Weight, Cpu, Download,
} from 'lucide-react';
import { toast } from 'sonner';
import { calculateBMI } from '@/lib/health-calculations';
import type { ChatMessage, FoodLogEntry } from '@/lib/types';
import * as XLSX from 'xlsx';

// =============================================================================
// Constants
// =============================================================================

const PINK = '#6366f1';

type AIProvider = 'auto' | 'groq' | 'openrouter' | 'gemini' | 'glm';

const AI_PROVIDERS: { value: AIProvider; label: string; color: string; description: string }[] = [
  { value: 'glm', label: 'GLM ✅', color: '#8b5cf6', description: 'Primary AI — always free, no key needed, always works' },
  { value: 'auto', label: 'Auto', color: '#8b5cf6', description: 'GLM first → falls back to external APIs if needed' },
  { value: 'groq', label: 'Groq', color: '#f55036', description: 'Llama3 via Groq API (needs key, optional)' },
  { value: 'openrouter', label: 'OpenRouter', color: '#22c55e', description: 'DeepSeek, Gemma, Qwen (needs key, optional)' },
  { value: 'gemini', label: 'Gemini', color: '#4285f4', description: 'Gemini Flash (needs key, optional)' },
];

const QUICK_SUGGESTIONS = [
  { label: 'What should I eat?', emoji: '🍽️' },
  { label: 'Plan my meals', emoji: '👨‍🍳' },
  { label: 'Analyze my diet', emoji: '🍎' },
  { label: 'Sleep tips', emoji: '😴' },
  { label: 'Exercise advice', emoji: '💪' },
  { label: 'Weight loss tips', emoji: '⚖️' },
  { label: 'Indian food calories', emoji: '🍛' },
  { label: 'Healthy snack ideas', emoji: '🥜' },
  { label: 'Excel Summary', emoji: '📊' },
  { label: 'Boost my energy', emoji: '⚡' },
];

// =============================================================================
// Robot Icon Component
// =============================================================================

function RobotIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="8" width="18" height="12" rx="3"/>
      <circle cx="9" cy="14" r="1.5" fill="currentColor"/>
      <circle cx="15" cy="14" r="1.5" fill="currentColor"/>
      <path d="M12 2v4"/>
      <circle cx="12" cy="2" r="1.5" fill="currentColor" stroke="none"/>
      <path d="M8 6l-2 2M16 6l2 2"/>
      <path d="M9 17h6"/>
    </svg>
  );
}

// =============================================================================
// Recipe Intent Detection
// =============================================================================

function detectRecipeIntent(text: string): boolean {
  const lower = text.toLowerCase();
  const recipeKeywords = ['recipe for', 'how to make', 'how to cook', 'recipe of', 'prepare', 'cook'];
  return recipeKeywords.some((kw) => lower.includes(kw));
}

function extractRecipeName(text: string): string {
  const lower = text.toLowerCase();
  const patterns = [
    /recipe for (.+)/i,
    /how to make (.+)/i,
    /how to cook (.+)/i,
    /recipe of (.+)/i,
    /prepare (.+)/i,
    /cook (.+)/i,
  ];
  for (const pattern of patterns) {
    const match = lower.match(pattern);
    if (match && match[1]) {
      return match[1].trim().replace(/[?.!]$/, '');
    }
  }
  return text.trim();
}

// =============================================================================
// Food Estimator Intent Detection
// =============================================================================

function detectFoodEstimateIntent(text: string): boolean {
  const lower = text.toLowerCase();
  const foodKeywords = ['calories in', 'nutrition of', 'nutrition for', 'how many calories', 'nutritional value of', 'macros in'];
  return foodKeywords.some((kw) => lower.includes(kw));
}

function extractFoodName(text: string): string {
  const lower = text.toLowerCase();
  const patterns = [
    /calories in (.+)/i,
    /nutrition (?:of|for) (.+)/i,
    /how many calories (?:in|are in|does) (.+)/i,
    /nutritional value of (.+)/i,
    /macros in (.+)/i,
  ];
  for (const pattern of patterns) {
    const match = lower.match(pattern);
    if (match && match[1]) {
      return match[1].trim().replace(/[?.!]$/, '');
    }
  }
  return text.trim();
}

// =============================================================================
// Food Data Parser — extracts JSON food data from AI responses
// =============================================================================

interface ParsedFoodData {
  name: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g?: number;
  sugarPer100g?: number;
  confidence?: string;
  note?: string;
}

function extractFoodJsonFromResponse(content: string): ParsedFoodData | null {
  // Try to find JSON in the response
  const jsonPatterns = [
    /\{[^{}]*"name"\s*:\s*"[^"]*"[^{}]*"caloriesPer100g"\s*:\s*\d+[^{}]*\}/s,
    /\{[^{}]*"caloriesPer100g"\s*:\s*\d+[^{}]*"name"\s*:\s*"[^"]*"[^{}]*\}/s,
  ];

  for (const pattern of jsonPatterns) {
    const match = content.match(pattern);
    if (match) {
      try {
        const parsed = JSON.parse(match[0]);
        if (parsed.name && typeof parsed.caloriesPer100g === 'number') {
          return parsed as ParsedFoodData;
        }
      } catch {
        // not valid JSON
      }
    }
  }

  // Try to parse the entire content as JSON
  try {
    const parsed = JSON.parse(content);
    if (parsed.name && typeof parsed.caloriesPer100g === 'number') {
      return parsed as ParsedFoodData;
    }
  } catch {
    // not valid JSON
  }

  return null;
}

// =============================================================================
// Markdown Renderer
// =============================================================================

function renderMarkdown(text: string): React.ReactNode[] {
  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Headers
    if (line.startsWith('### ')) {
      elements.push(
        <h4 key={i} className="font-bold text-sm mt-3 mb-1 text-foreground">
          {formatInlineMarkdown(line.replace('### ', ''))}
        </h4>
      );
      continue;
    }
    if (line.startsWith('## ')) {
      elements.push(
        <h3 key={i} className="font-bold text-base mt-3 mb-1 text-foreground">
          {formatInlineMarkdown(line.replace('## ', ''))}
        </h3>
      );
      continue;
    }
    if (line.startsWith('# ')) {
      elements.push(
        <h2 key={i} className="font-bold text-lg mt-2 mb-1 text-foreground">
          {formatInlineMarkdown(line.replace('# ', ''))}
        </h2>
      );
      continue;
    }

    // Bullet points
    if (line.trim().startsWith('- ') || line.trim().startsWith('• ')) {
      elements.push(
        <div key={i} className="flex items-start gap-1.5 ml-1 my-0.5">
          <span className="text-[#6366f1] mt-0.5 flex-shrink-0">&#8226;</span>
          <span>{formatInlineMarkdown(line.trim().replace(/^[-•]\s*/, ''))}</span>
        </div>
      );
      continue;
    }

    // Numbered list
    if (/^\d+\.\s/.test(line.trim())) {
      const numMatch = line.trim().match(/^(\d+)\.\s(.*)/);
      if (numMatch) {
        elements.push(
          <div key={i} className="flex items-start gap-2 ml-1 my-0.5">
            <span className="flex-shrink-0 w-5 h-5 rounded-full bg-pink-100 dark:bg-pink-900/30 text-pink-700 dark:text-pink-400 text-[10px] font-bold flex items-center justify-center mt-0.5">
              {numMatch[1]}
            </span>
            <span>{formatInlineMarkdown(numMatch[2])}</span>
          </div>
        );
        continue;
      }
    }

    // Empty line
    if (!line.trim()) {
      elements.push(<div key={i} className="h-2" />);
      continue;
    }

    // Regular paragraph
    elements.push(
      <p key={i} className="mb-0.5">
        {formatInlineMarkdown(line)}
      </p>
    );
  }

  return elements;
}

function formatInlineMarkdown(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  // Process bold, italic, and inline code
  const regex = /(\*\*(.+?)\*\*)|(\*(.+?)\*)|(`(.+?)`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIndex = 0;

  while ((match = regex.exec(text)) !== null) {
    // Add text before match
    if (match.index > lastIndex) {
      parts.push(<span key={keyIndex++}>{text.slice(lastIndex, match.index)}</span>);
    }

    if (match[1]) {
      // Bold
      parts.push(<strong key={keyIndex++} className="font-semibold text-foreground">{match[2]}</strong>);
    } else if (match[3]) {
      // Italic
      parts.push(<em key={keyIndex++} className="italic">{match[4]}</em>);
    } else if (match[5]) {
      // Inline code
      parts.push(
        <code key={keyIndex++} className="bg-black/10 dark:bg-white/10 px-1 py-0.5 rounded text-xs font-mono">
          {match[6]}
        </code>
      );
    }

    lastIndex = match.index + match[0].length;
  }

  // Add remaining text
  if (lastIndex < text.length) {
    parts.push(<span key={keyIndex++}>{text.slice(lastIndex)}</span>);
  }

  return parts;
}

// =============================================================================
// Typing Indicator Component
// =============================================================================

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 px-1 py-1">
      <div className="w-2 h-2 rounded-full bg-[#6366f1] animate-bounce" style={{ animationDelay: '0ms' }} />
      <div className="w-2 h-2 rounded-full bg-[#6366f1] animate-bounce" style={{ animationDelay: '150ms' }} />
      <div className="w-2 h-2 rounded-full bg-[#6366f1] animate-bounce" style={{ animationDelay: '300ms' }} />
    </div>
  );
}

// =============================================================================
// Date Separator Component
// =============================================================================

function DateSeparator({ date }: { date: string }) {
  const today = getTodayDate();
  const yesterday = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().split('T')[0];
  })();

  let label: string;
  if (date === today) {
    label = 'Today';
  } else if (date === yesterday) {
    label = 'Yesterday';
  } else {
    label = new Date(date + 'T00:00:00').toLocaleDateString('en', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  }

  return (
    <div className="flex items-center gap-3 py-2">
      <div className="flex-1 h-px bg-gray-200 dark:bg-gray-700" />
      <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">{label}</span>
      <div className="flex-1 h-px bg-gray-200 dark:bg-gray-700" />
    </div>
  );
}

// =============================================================================
// Log From Chat Button Component
// =============================================================================

function LogFromChatButton({ foodData, onLog }: { foodData: ParsedFoodData; onLog: (food: ParsedFoodData, quantity: number) => void }) {
  const [quantity, setQuantity] = useState(100);
  const [isLogged, setIsLogged] = useState(false);

  const totalCalories = Math.round((foodData.caloriesPer100g * quantity) / 100);
  const totalProtein = Math.round((foodData.proteinPer100g * quantity) / 100 * 10) / 10;
  const totalCarbs = Math.round((foodData.carbsPer100g * quantity) / 100 * 10) / 10;
  const totalFat = Math.round((foodData.fatPer100g * quantity) / 100 * 10) / 10;

  const handleLog = () => {
    onLog(foodData, quantity);
    setIsLogged(true);
    setTimeout(() => setIsLogged(false), 3000);
  };

  return (
    <div className="mt-2 p-2.5 bg-white/80 dark:bg-gray-800/80 rounded-xl border border-pink-200 dark:border-pink-800/50">
      <div className="flex items-center gap-2 mb-2">
        <Plus className="w-3.5 h-3.5 text-[#6366f1]" />
        <span className="text-xs font-medium text-foreground">Log this food</span>
        {foodData.confidence && (
          <Badge variant="outline" className="text-[9px] h-4 px-1 border-pink-300 dark:border-pink-700 text-pink-600 dark:text-pink-400">
            {foodData.confidence} confidence
          </Badge>
        )}
      </div>
      <div className="flex items-center gap-2 mb-2">
        <div className="flex items-center gap-1.5 flex-1">
          <Input
            type="number"
            value={quantity}
            onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
            className="h-7 w-20 text-xs rounded-lg border-pink-200 dark:border-pink-800"
            min={1}
          />
          <span className="text-[10px] text-muted-foreground">g</span>
        </div>
        <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
          <span>{totalCalories} kcal</span>
          <span>P: {totalProtein}g</span>
          <span>C: {totalCarbs}g</span>
          <span>F: {totalFat}g</span>
        </div>
      </div>
      <Button
        size="sm"
        onClick={handleLog}
        disabled={isLogged}
        className={`h-7 text-xs gap-1 rounded-lg ${
          isLogged
            ? 'bg-pink-100 dark:bg-pink-900/30 text-pink-700 dark:text-pink-400 hover:bg-pink-100'
            : 'bg-[#6366f1] hover:bg-pink-600 text-white'
        }`}
      >
        {isLogged ? (
          <>
            <Check className="w-3 h-3" />
            Logged!
          </>
        ) : (
          <>
            <Plus className="w-3 h-3" />
            Log Food
          </>
        )}
      </Button>
    </div>
  );
}

// =============================================================================
// Recipe Structured View Component
// =============================================================================

function RecipeView({ content }: { content: string }) {
  const lines = content.split('\n').filter((l) => l.trim());
  const title = lines[0]?.replace(/^#+\s*/, '') || 'Recipe';
  const rest = lines.slice(1);

  const ingredients: string[] = [];
  const instructions: string[] = [];
  const tips: string[] = [];
  let currentSection: 'ingredients' | 'instructions' | 'tips' | null = null;

  for (const line of rest) {
    const trimmed = line.trim();
    const lower = trimmed.toLowerCase();

    if (lower.includes('ingredient') || lower.includes('you will need') || lower.includes('what you need')) {
      currentSection = 'ingredients';
      continue;
    }
    if (lower.includes('instruction') || lower.includes('direction') || lower.includes('step') || lower.includes('method') || lower.includes('preparation')) {
      currentSection = 'instructions';
      continue;
    }
    if (lower.includes('tip') || lower.includes('note') || lower.includes('pro tip')) {
      currentSection = 'tips';
      continue;
    }

    if (currentSection === 'ingredients') {
      ingredients.push(trimmed.replace(/^[-•*]\s*/, '').replace(/^\d+\.\s*/, ''));
    } else if (currentSection === 'instructions') {
      instructions.push(trimmed.replace(/^[-•*]\s*/, ''));
    } else if (currentSection === 'tips') {
      tips.push(trimmed.replace(/^[-•*]\s*/, ''));
    }
  }

  if (ingredients.length === 0 && instructions.length === 0) {
    return (
      <div className="space-y-1">
        {lines.map((line, i) => (
          <p key={i} className="text-sm whitespace-pre-wrap">{line}</p>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h4 className="font-bold text-[#6366f1] flex items-center gap-1.5">
        <ChefHat className="w-4 h-4" />
        {title}
      </h4>

      {ingredients.length > 0 && (
        <div>
          <h5 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Ingredients</h5>
          <ul className="space-y-0.5">
            {ingredients.map((ing, i) => (
              <li key={i} className="text-sm flex items-start gap-1.5">
                <span className="text-[#6366f1] mt-1">&#8226;</span>
                <span>{ing}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {instructions.length > 0 && (
        <div>
          <h5 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Instructions</h5>
          <ol className="space-y-1">
            {instructions.map((step, i) => (
              <li key={i} className="text-sm flex items-start gap-2">
                <span className="flex-shrink-0 w-5 h-5 rounded-full bg-pink-100 dark:bg-pink-900/30 text-pink-700 dark:text-pink-400 text-[10px] font-bold flex items-center justify-center">
                  {i + 1}
                </span>
                <span>{step.replace(/^\d+\.\s*/, '')}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {tips.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-900/10 rounded-lg p-2 border border-amber-200 dark:border-amber-800">
          <h5 className="text-xs font-semibold text-amber-700 dark:text-amber-400 mb-1">Tips</h5>
          {tips.map((tip, i) => (
            <p key={i} className="text-xs text-amber-700 dark:text-amber-400">{tip}</p>
          ))}
        </div>
      )}
    </div>
  );
}

// =============================================================================
// Food Estimate Structured View Component
// =============================================================================

function FoodEstimateView({ foodName, content }: { foodName: string; content: string }) {
  const caloriesMatch = content.match(/(\d+)\s*(?:kcal|calories?)/i);
  const proteinMatch = content.match(/(\d+(?:\.\d+)?)\s*g\s*(?:protein)/i);
  const carbsMatch = content.match(/(\d+(?:\.\d+)?)\s*g\s*(?:carb|carbohydrate)/i);
  const fatMatch = content.match(/(\d+(?:\.\d+)?)\s*g\s*(?:fat)/i);

  const nutritionFacts = [
    { label: 'Calories', value: caloriesMatch?.[1] || '—', unit: 'kcal', color: '#ef4444' },
    { label: 'Protein', value: proteinMatch?.[1] || '—', unit: 'g', color: '#3b82f6' },
    { label: 'Carbs', value: carbsMatch?.[1] || '—', unit: 'g', color: '#f59e0b' },
    { label: 'Fat', value: fatMatch?.[1] || '—', unit: 'g', color: '#6366f1' },
  ];

  return (
    <div className="space-y-3">
      <h4 className="font-bold text-[#6366f1] flex items-center gap-1.5">
        <Apple className="w-4 h-4" />
        {foodName}
      </h4>

      <div className="grid grid-cols-2 gap-2">
        {nutritionFacts.map((nf) => (
          <div key={nf.label} className="bg-white/50 dark:bg-gray-800/50 rounded-lg p-2 border border-gray-200 dark:border-gray-700">
            <p className="text-[10px] text-muted-foreground">{nf.label}</p>
            <p className="text-lg font-bold" style={{ color: nf.color }}>
              {nf.value} <span className="text-xs font-normal text-muted-foreground">{nf.unit}</span>
            </p>
          </div>
        ))}
      </div>

      <div className="text-xs text-muted-foreground mt-1">
        {content.split('\n').filter((l) => l.trim() && !l.match(/\d+\s*(?:kcal|calories?|g\s*(?:protein|carb|fat))/i)).slice(0, 3).map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>
    </div>
  );
}

// =============================================================================
// AI Chat Page Component
// =============================================================================

export default function AIChatPage() {
  const {
    chatMessages, addChatMessage, clearChatMessages,
    currentUser, bodyStats, healthConditions, lifestyle,
    dailyGoals, foodLogs, weightLogs, hydrationLogs,
    workoutLogs, sleepLogs, todaySteps, goBack, apiKeys,
    addFoodLog,
  } = useAppStore();

  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [recognitionInstance, setRecognitionInstance] = useState<Record<string, unknown> | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<AIProvider>('glm');
  const [contextExpanded, setContextExpanded] = useState(false);
  const [sendAnimating, setSendAnimating] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  const today = getTodayDate();

  // ===========================================================================
  // Auto-scroll to bottom on new messages
  // ===========================================================================

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages]);

  // ===========================================================================
  // Auto-resize textarea
  // ===========================================================================

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
      inputRef.current.style.height = Math.min(inputRef.current.scrollHeight, 80) + 'px';
    }
  }, [inputText]);

  // ===========================================================================
  // Focus input on mount
  // ===========================================================================

  useEffect(() => {
    // Small delay to ensure the component is fully rendered
    const timer = setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
      }
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  // ===========================================================================
  // Compute User Context for AI
  // ===========================================================================

  const userContext = useMemo(() => {
    const todayFood = foodLogs.filter((f) => f.date === today);
    const todayCaloriesEaten = todayFood.reduce((s, f) => s + f.calories, 0);
    const todayWater = hydrationLogs.filter((h) => h.date === today).reduce((s, h) => s + (h.waterMl ?? h.amountMl ?? 0), 0);
    const todaySleepLog = sleepLogs.filter((s) => s.date === today);
    const lastSleepHours = todaySleepLog.length > 0 ? todaySleepLog[todaySleepLog.length - 1].totalHours : 0;
    const todayWeightLog = weightLogs.filter((w) => w.date === today);
    const latestWeight = todayWeightLog.length > 0
      ? todayWeightLog[todayWeightLog.length - 1].weightKg ?? todayWeightLog[todayWeightLog.length - 1].weight
      : bodyStats?.currentWeight;

    const calorieGoal = dailyGoals?.calorieGoal || 2000;

    const activeConditions: string[] = [];
    if (healthConditions) {
      if (healthConditions.diabetesType1) activeConditions.push('Type 1 Diabetes');
      if (healthConditions.diabetesType2) activeConditions.push('Type 2 Diabetes');
      if (healthConditions.highBloodPressure) activeConditions.push('High Blood Pressure');
      if (healthConditions.pcos) activeConditions.push('PCOS');
      if (healthConditions.thyroidHypo) activeConditions.push('Hypothyroidism');
      if (healthConditions.thyroidHyper) activeConditions.push('Hyperthyroidism');
      if (healthConditions.highCholesterol) activeConditions.push('High Cholesterol');
      if (healthConditions.heartCondition) activeConditions.push('Heart Condition');
    }

    const age = currentUser?.dateOfBirth
      ? Math.floor((Date.now() - new Date(currentUser.dateOfBirth).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
      : currentUser?.age || null;

    return {
      name: currentUser?.name,
      age,
      gender: currentUser?.gender,
      height: bodyStats?.height,
      weight: bodyStats?.currentWeight,
      bmi: bodyStats ? calculateBMI(bodyStats.currentWeight, bodyStats.height) : null,
      targetWeight: bodyStats?.targetWeight,
      activityLevel: lifestyle?.activityLevel,
      goal: lifestyle?.goal,
      dietaryPreference: lifestyle?.dietaryPreference,
      allergies: lifestyle?.allergies,
      healthConditions: activeConditions.length > 0 ? activeConditions.join(', ') : 'None',
      calorieGoal,
      caloriesEaten: todayCaloriesEaten,
      caloriesRemaining: calorieGoal - todayCaloriesEaten,
      steps: todaySteps,
      waterMl: todayWater,
      sleepHours: lastSleepHours,
      latestWeight,
    };
  }, [currentUser, bodyStats, healthConditions, lifestyle, dailyGoals, foodLogs, hydrationLogs, sleepLogs, todaySteps, today, weightLogs]);

  // ===========================================================================
  // Context summary data
  // ===========================================================================

  const contextSummary = useMemo(() => {
    const items: { label: string; value: string; icon: React.ReactNode; color: string }[] = [];

    items.push({
      label: 'Calories',
      value: `${userContext.caloriesEaten}/${userContext.calorieGoal}`,
      icon: <Flame className="w-3 h-3" />,
      color: '#ef4444',
    });
    items.push({
      label: 'Steps',
      value: `${userContext.steps}`,
      icon: <Activity className="w-3 h-3" />,
      color: '#f59e0b',
    });
    items.push({
      label: 'Water',
      value: `${userContext.waterMl}ml`,
      icon: <Droplets className="w-3 h-3" />,
      color: '#3b82f6',
    });
    items.push({
      label: 'Sleep',
      value: `${userContext.sleepHours}h`,
      icon: <BedDouble className="w-3 h-3" />,
      color: '#8b5cf6',
    });
    if (userContext.latestWeight) {
      items.push({
        label: 'Weight',
        value: `${userContext.latestWeight}kg`,
        icon: <Weight className="w-3 h-3" />,
        color: '#6366f1',
      });
    }

    return items;
  }, [userContext]);

  // ===========================================================================
  // Handle Log Food from Chat
  // ===========================================================================

  const handleLogFood = useCallback((foodData: ParsedFoodData, quantity: number) => {
    const entry: FoodLogEntry = {
      id: crypto.randomUUID?.() ?? Date.now().toString(36),
      date: today,
      meal: 'Snacks',
      foodId: `ai-${Date.now()}`,
      foodName: foodData.name,
      quantity,
      unit: 'g',
      calories: Math.round((foodData.caloriesPer100g * quantity) / 100),
      protein: Math.round((foodData.proteinPer100g * quantity) / 100 * 10) / 10,
      carbs: Math.round((foodData.carbsPer100g * quantity) / 100 * 10) / 10,
      fat: Math.round((foodData.fatPer100g * quantity) / 100 * 10) / 10,
      fiber: foodData.fiberPer100g ? Math.round((foodData.fiberPer100g * quantity) / 100 * 10) / 10 : undefined,
      sugar: foodData.sugarPer100g ? Math.round((foodData.sugarPer100g * quantity) / 100 * 10) / 10 : undefined,
      timestamp: new Date().toISOString(),
    };

    addFoodLog(entry);
    toast.success(`${foodData.name} logged!`, {
      description: `${Math.round((foodData.caloriesPer100g * quantity) / 100)} kcal added to Snacks`,
    });
  }, [addFoodLog, today]);

  // ===========================================================================
  // Send Message
  // ===========================================================================

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || isLoading) return;

    // Handle Excel Summary locally
    if (text.trim().toLowerCase() === 'excel summary') {
      handleExportChatSummary();
      const aiMessage: ChatMessage = {
        id: crypto.randomUUID?.() ?? Date.now().toString(36),
        role: 'assistant',
        content: '📊 **Excel Summary exported!** Your health data and chat history have been downloaded as an XLSX file. The file includes:\n\n- **AI Chat History** — All our conversations\n- **Daily Summary** — Today\'s calories, steps, water, sleep, and weight\n\nYou can also click the download icon in the header anytime!',
        timestamp: new Date().toISOString(),
      };
      addChatMessage(aiMessage);
      return;
    }

    const userMessage: ChatMessage = {
      id: crypto.randomUUID?.() ?? Date.now().toString(36),
      role: 'user',
      content: text.trim(),
      timestamp: new Date().toISOString(),
    };

    addChatMessage(userMessage);
    setInputText('');
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
    }

    setIsLoading(true);

    try {
      const messages = [...chatMessages, userMessage].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const requestBody: Record<string, unknown> = {
        messages,
        userContext,
        groqApiKey: apiKeys?.groqApiKey || '',
        openRouterApiKey: apiKeys?.openRouterApiKey || '',
        geminiApiKey: apiKeys?.geminiApiKey || '',
      };

      // Add provider if not 'auto' — GLM is the default and primary
      if (selectedProvider !== 'auto') {
        requestBody.provider = selectedProvider;
      }

      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      const data = await response.json();

      if (data.success && data.response) {
        const aiMessage: ChatMessage = {
          id: crypto.randomUUID?.() ?? Date.now().toString(36),
          role: 'assistant',
          content: data.response,
          timestamp: new Date().toISOString(),
        };
        addChatMessage(aiMessage);
      } else {
        throw new Error(data.error || 'AI response failed');
      }
    } catch (error) {
      console.error('AI Chat error:', error);
      toast.error('Failed to get AI response. Please try again.');

      // Add fallback AI message
      const fallbackMessage: ChatMessage = {
        id: crypto.randomUUID?.() ?? Date.now().toString(36),
        role: 'assistant',
        content: getFallbackResponse(text.trim()),
        timestamp: new Date().toISOString(),
      };
      addChatMessage(fallbackMessage);
    } finally {
      setIsLoading(false);
      // Re-focus input after sending
      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
        }
      }, 100);
    }
  }, [chatMessages, addChatMessage, userContext, isLoading, apiKeys, selectedProvider]);

  // ===========================================================================
  // Fallback AI Responses
  // ===========================================================================

  function getFallbackResponse(userText: string): string {
    const lower = userText.toLowerCase();

    if (detectRecipeIntent(lower)) {
      const recipeName = extractRecipeName(userText);
      return `Here's a simple recipe for ${recipeName}:\n\n**Ingredients:**\n- 200g main ingredient\n- 1 tbsp oil\n- Salt and pepper to taste\n- Herbs and spices\n\n**Instructions:**\n1. Prep all ingredients\n2. Heat oil in a pan\n3. Cook the main ingredient until done\n4. Season with salt, pepper, and spices\n5. Serve hot with your favorite side\n\n**Tip:** For a healthier version, try baking instead of frying!`;
    }

    if (detectFoodEstimateIntent(lower)) {
      const foodName = extractFoodName(userText);
      return `**${foodName}** (estimated per 100g serving):\n\n- Calories: ~150 kcal\n- Protein: ~5g\n- Carbs: ~20g\n- Fat: ~5g\n\nNote: These are rough estimates. Actual values may vary based on preparation method and brand. For precise tracking, check the food label or database.`;
    }

    if (lower.includes('sleep')) {
      return `Here are some sleep tips based on your data:\n\n1. **Consistent schedule** - Try to sleep and wake at the same time daily\n2. **Limit screens** - Avoid blue light 1 hour before bed\n3. **Cool room** - Keep bedroom temp between 18-22°C\n4. **Light dinner** - Eat your last meal 2-3 hours before bed\n5. **Relaxation** - Try deep breathing or meditation before sleep\n\nYour current sleep goal is ${dailyGoals?.sleepGoalHours || 7} hours. How many hours are you getting?`;
    }

    if (lower.includes('exercise') || lower.includes('workout')) {
      return `Here's some exercise advice:\n\n1. **Consistency beats intensity** - Aim for 150 min moderate activity/week\n2. **Mix it up** - Combine cardio, strength, and flexibility\n3. **Progressive overload** - Gradually increase difficulty\n4. **Rest days matter** - Allow 1-2 rest days per week\n5. **Stay hydrated** - Drink water before, during, and after exercise\n\nBased on your activity level (${lifestyle?.activityLevel || 'Sedentary'}), I'd recommend starting with 30-minute walks daily and gradually adding strength training.`;
    }

    if (lower.includes('eat') || lower.includes('diet') || lower.includes('meal') || lower.includes('food')) {
      return `Here's some dietary guidance:\n\n1. **Balanced meals** - Include protein, complex carbs, and healthy fats\n2. **Portion control** - Use smaller plates and eat mindfully\n3. **Meal timing** - Try eating at consistent times\n4. **Hydration** - Drink water throughout the day\n5. **Whole foods** - Prefer whole grains, fruits, and vegetables\n\nYour daily calorie goal is ${dailyGoals?.calorieGoal || 2000} kcal. Today you've consumed ${userContext.caloriesEaten} kcal, with ${userContext.caloriesRemaining} kcal remaining.`;
    }

    return `Thanks for your message! I'm here to help with your health and nutrition questions.\n\nI can help you with:\n- 🍽️ Meal planning and food recommendations\n- 📊 Diet analysis and nutritional guidance\n- 😴 Sleep improvement tips\n- 💪 Exercise and workout advice\n- 🍳 Healthy recipes\n\nWhat would you like to know more about?`;
  }

  // ===========================================================================
  // Voice Input (Web Speech API)
  // ===========================================================================

  const toggleVoiceInput = useCallback(() => {
    if (isListening && recognitionInstance) {
      (recognitionInstance as { stop: () => void }).stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition = (window as unknown as Record<string, unknown>).SpeechRecognition || (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      toast.error('Voice input is not supported in this browser. Please type your message instead.');
      return;
    }

    const recognition = new (SpeechRecognition as new () => { start: () => void; stop: () => void; onresult: ((event: unknown) => void) | null; onerror: ((event: unknown) => void) | null; onend: (() => void) | null; continuous: boolean; interimResults: boolean; lang: string })();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = (event: unknown) => {
      const e = event as { results: { transcript: string }[][] };
      if (e.results && e.results[0] && e.results[0][0]) {
        const transcript = e.results[0][0].transcript;
        setInputText(transcript);
        // Focus the input after voice input
        setTimeout(() => {
          if (inputRef.current) {
            inputRef.current.focus();
          }
        }, 100);
      }
      setIsListening(false);
    };

    recognition.onerror = () => {
      setIsListening(false);
      toast.error('Voice input failed. Please try again or type your message.');
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    setRecognitionInstance(recognition as unknown as Record<string, unknown>);
    setIsListening(true);

    try {
      (recognition as { start: () => void }).start();
    } catch {
      setIsListening(false);
      toast.error('Could not start voice input. Please check microphone permissions.');
    }
  }, [isListening, recognitionInstance]);

  // ===========================================================================
  // Handle Submit
  // ===========================================================================

  const handleSubmit = useCallback((e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() || isLoading) return;
    setSendAnimating(true);
    setTimeout(() => setSendAnimating(false), 300);
    sendMessage(inputText);
  }, [inputText, isLoading, sendMessage]);

  // ===========================================================================
  // Handle Quick Suggestion
  // ===========================================================================

  const handleSuggestion = useCallback((text: string) => {
    sendMessage(text);
  }, [sendMessage]);

  // ===========================================================================
  // Handle Clear Chat
  // ===========================================================================

  const handleClearChat = useCallback(() => {
    clearChatMessages();
    toast.success('Chat cleared');
  }, [clearChatMessages]);

  // ===========================================================================
  // Handle Export Chat Summary to Excel
  // ===========================================================================

  const handleExportChatSummary = useCallback(() => {
    const wb = XLSX.utils.book_new();

    // AI Insights sheet
    const insightsData = chatMessages.map(m => ({
      Date: m.timestamp ? new Date(m.timestamp).toLocaleDateString() : '',
      Time: m.timestamp ? new Date(m.timestamp).toLocaleTimeString() : '',
      Role: m.role === 'user' ? 'You' : 'AI',
      Message: m.content.substring(0, 500),
    }));
    const ws1 = XLSX.utils.json_to_sheet(insightsData);
    XLSX.utils.book_append_sheet(wb, ws1, 'AI Chat History');

    // Today's Summary
    const summaryData = [{
      Date: today,
      'Calories Eaten': userContext.caloriesEaten,
      'Calorie Goal': userContext.calorieGoal,
      'Remaining': userContext.caloriesRemaining,
      'Steps': userContext.steps,
      'Water (ml)': userContext.waterMl,
      'Sleep (hrs)': userContext.sleepHours,
      'Weight (kg)': userContext.latestWeight || 'N/A',
    }];
    const ws2 = XLSX.utils.json_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, ws2, 'Daily Summary');

    // Food Logs sheet
    const todayFood = foodLogs.filter((f) => f.date === today);
    if (todayFood.length > 0) {
      const foodData = todayFood.map(f => ({
        Meal: f.meal,
        Food: f.foodName,
        Quantity: f.quantity,
        Unit: f.unit || 'g',
        Calories: f.calories,
        Protein: f.protein || 0,
        Carbs: f.carbs || 0,
        Fat: f.fat || 0,
      }));
      const ws3 = XLSX.utils.json_to_sheet(foodData);
      XLSX.utils.book_append_sheet(wb, ws3, 'Food Log');
    }

    XLSX.writeFile(wb, `healthtracker_ai_summary_${today}.xlsx`);
    toast.success('Excel summary downloaded!');
  }, [chatMessages, today, userContext, foodLogs]);

  // ===========================================================================
  // Format Time
  // ===========================================================================

  function formatTimestamp(ts: string): string {
    const date = new Date(ts);
    return date.toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit', hour12: true });
  }

  // ===========================================================================
  // Get selected provider info
  // ===========================================================================

  const currentProviderInfo = AI_PROVIDERS.find((p) => p.value === selectedProvider) || AI_PROVIDERS[0];

  // ===========================================================================
  // Group messages by date
  // ===========================================================================

  const groupedMessages = useMemo(() => {
    const groups: { date: string; messages: ChatMessage[] }[] = [];
    for (const msg of chatMessages) {
      const msgDate = msg.timestamp.split('T')[0];
      const lastGroup = groups[groups.length - 1];
      if (lastGroup && lastGroup.date === msgDate) {
        lastGroup.messages.push(msg);
      } else {
        groups.push({ date: msgDate, messages: [msg] });
      }
    }
    return groups;
  }, [chatMessages]);

  // ===========================================================================
  // Render Message
  // ===========================================================================

  function renderMessageContent(message: ChatMessage) {
    const isRecipe = message.role === 'assistant' && detectRecipeIntent(message.content);
    const isFoodEstimate = message.role === 'assistant' && detectFoodEstimateIntent(message.content);

    if (isRecipe) {
      return <RecipeView content={message.content} />;
    }

    if (isFoodEstimate) {
      return <FoodEstimateView foodName={extractFoodName(message.content)} content={message.content} />;
    }

    // Regular markdown rendering
    return (
      <div className="text-sm leading-relaxed">
        {renderMarkdown(message.content)}
      </div>
    );
  }

  // ===========================================================================
  // Render
  // ===========================================================================

  return (
    <div className="flex flex-col h-screen bg-gradient-to-b from-pink-50/50 via-white to-white dark:from-gray-950 dark:via-gray-900 dark:to-gray-950">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-white/80 dark:bg-gray-950/80 backdrop-blur-md border-b border-pink-100 dark:border-gray-800">
        <div className="max-w-lg mx-auto px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="icon" onClick={goBack} className="h-9 w-9">
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-pink-100 dark:bg-pink-900/30 flex items-center justify-center">
                  <RobotIcon className="w-4 h-4 text-[#6366f1]" />
                </div>
                <div>
                  <h1 className="text-sm font-bold text-gray-900 dark:text-white">WEIGHT PRO AI</h1>
                  <p className="text-[10px] text-muted-foreground">Your personal health assistant</p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {/* AI Engine Selector */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-7 gap-1.5 text-[10px] px-2 border-pink-200 dark:border-pink-800">
                    <Cpu className="w-3 h-3" />
                    <Badge
                      className="h-3.5 w-3.5 p-0 rounded-full border-0"
                      style={{ backgroundColor: currentProviderInfo.color }}
                    />
                    {currentProviderInfo.label}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  {AI_PROVIDERS.map((provider) => (
                    <DropdownMenuItem
                      key={provider.value}
                      onClick={() => setSelectedProvider(provider.value)}
                      className="flex items-center gap-2 cursor-pointer"
                    >
                      <Badge
                        className="h-3 w-3 p-0 rounded-full border-0 flex-shrink-0"
                        style={{ backgroundColor: provider.color }}
                      />
                      <div className="flex-1">
                        <div className="text-xs font-medium">{provider.label}</div>
                        <div className="text-[10px] text-muted-foreground">{provider.description}</div>
                      </div>
                      {selectedProvider === provider.value && (
                        <Check className="w-3.5 h-3.5 text-[#6366f1]" />
                      )}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              {chatMessages.length > 0 && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleExportChatSummary}
                  className="h-8 w-8 text-muted-foreground hover:text-pink-600"
                  title="Export chat summary to Excel"
                >
                  <Download className="w-4 h-4" />
                </Button>
              )}

              {chatMessages.length > 0 && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleClearChat}
                  className="h-8 w-8 text-muted-foreground hover:text-red-500"
                  title="Clear chat"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Conversation Context Summary */}
      <Collapsible open={contextExpanded} onOpenChange={setContextExpanded} className="border-b border-pink-100 dark:border-gray-800 bg-white/50 dark:bg-gray-950/50">
        <div className="max-w-lg mx-auto px-4">
          <CollapsibleTrigger asChild>
            <button className="w-full flex items-center justify-between py-2 text-xs text-muted-foreground hover:text-foreground transition-colors">
              <div className="flex items-center gap-1.5">
                <Activity className="w-3 h-3" />
                <span>AI knows your health context</span>
                <div className="flex items-center gap-1">
                  {contextSummary.slice(0, 3).map((item) => (
                    <Badge
                      key={item.label}
                      variant="outline"
                      className="text-[9px] h-4 px-1 gap-0.5"
                      style={{ borderColor: item.color + '40', color: item.color }}
                    >
                      {item.icon}
                      {item.value}
                    </Badge>
                  ))}
                </div>
              </div>
              {contextExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="pb-3 grid grid-cols-5 gap-2">
              {contextSummary.map((item) => (
                <div
                  key={item.label}
                  className="flex flex-col items-center gap-0.5 p-2 rounded-lg bg-gray-50 dark:bg-gray-800/50"
                >
                  <div className="flex items-center gap-1" style={{ color: item.color }}>
                    {item.icon}
                    <span className="text-[9px] font-medium">{item.label}</span>
                  </div>
                  <span className="text-xs font-bold text-foreground">{item.value}</span>
                </div>
              ))}
            </div>
          </CollapsibleContent>
        </div>
      </Collapsible>

      {/* Messages Area */}
      <div className="flex-1 overflow-hidden max-w-lg mx-auto w-full">
        <ScrollArea className="h-full">
          <div className="px-4 py-4 space-y-4">
            {/* Welcome message if no messages */}
            {chatMessages.length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="w-16 h-16 rounded-full bg-pink-100 dark:bg-pink-900/30 flex items-center justify-center mb-4">
                  <RobotIcon className="w-8 h-8 text-[#6366f1]" />
                </div>
                <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-2">WEIGHT PRO AI</h2>
                <p className="text-sm text-muted-foreground max-w-xs mb-6">
                  Ask me about nutrition, meal plans, exercise tips, sleep advice, or healthy recipes!
                </p>

                {/* Quick Suggestions - 2 rows */}
                <div className="w-full max-w-sm space-y-2">
                  <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                    {QUICK_SUGGESTIONS.slice(0, 5).map((suggestion) => (
                      <Button
                        key={suggestion.label}
                        variant="outline"
                        size="sm"
                        onClick={() => handleSuggestion(suggestion.label)}
                        className="gap-1.5 border-pink-200 dark:border-pink-800 text-pink-700 dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-900/20 text-xs whitespace-nowrap flex-shrink-0"
                      >
                        <span>{suggestion.emoji}</span>
                        {suggestion.label}
                      </Button>
                    ))}
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                    {QUICK_SUGGESTIONS.slice(5).map((suggestion) => (
                      <Button
                        key={suggestion.label}
                        variant="outline"
                        size="sm"
                        onClick={() => handleSuggestion(suggestion.label)}
                        className="gap-1.5 border-pink-200 dark:border-pink-800 text-pink-700 dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-900/20 text-xs whitespace-nowrap flex-shrink-0"
                      >
                        <span>{suggestion.emoji}</span>
                        {suggestion.label}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Chat Messages with Date Separators */}
            {groupedMessages.map((group) => (
              <div key={group.date}>
                <DateSeparator date={group.date} />
                {group.messages.map((message) => {
                  const isUser = message.role === 'user';
                  const foodData = !isUser ? extractFoodJsonFromResponse(message.content) : null;

                  return (
                    <div
                      key={message.id}
                      className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-3`}
                    >
                      <div className={`flex items-start gap-2 max-w-[85%] ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
                        {/* Avatar */}
                        <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${
                          isUser
                            ? 'bg-pink-500 text-white'
                            : 'bg-gradient-to-br from-pink-200 to-pink-300 dark:from-pink-700 dark:to-pink-800 text-pink-700 dark:text-pink-200'
                        }`}>
                          {isUser ? <User className="w-3.5 h-3.5" /> : <RobotIcon className="w-3.5 h-3.5" />}
                        </div>

                        {/* Message Bubble */}
                        <div className={`rounded-2xl px-3.5 py-2.5 ${
                          isUser
                            ? 'bg-[#6366f1] text-white rounded-tr-sm'
                            : 'bg-gradient-to-br from-pink-50 to-white dark:from-gray-800 dark:to-gray-850 text-gray-900 dark:text-white rounded-tl-sm border border-pink-200/50 dark:border-gray-700/50'
                        }`}>
                          {renderMessageContent(message)}

                          {/* Log from Chat button */}
                          {foodData && (
                            <LogFromChatButton foodData={foodData} onLog={handleLogFood} />
                          )}

                          <div className={`flex items-center gap-1 mt-1.5 ${
                            isUser ? 'justify-end' : 'justify-start'
                          }`}>
                            <Clock className={`w-2.5 h-2.5 ${isUser ? 'text-pink-100' : 'text-muted-foreground'}`} />
                            <span className={`text-[10px] ${isUser ? 'text-pink-100' : 'text-muted-foreground'}`}>
                              {formatTimestamp(message.timestamp)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}

            {/* Typing Indicator */}
            {isLoading && (
              <div className="flex justify-start mb-3">
                <div className="flex items-start gap-2 max-w-[85%]">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-pink-200 to-pink-300 dark:from-pink-700 dark:to-pink-800 flex items-center justify-center flex-shrink-0">
                    <RobotIcon className="w-3.5 h-3.5 text-pink-700 dark:text-pink-200" />
                  </div>
                  <div className="bg-gradient-to-br from-pink-50 to-white dark:from-gray-800 dark:to-gray-850 rounded-2xl rounded-tl-sm px-4 py-3 border border-pink-200/50 dark:border-gray-700/50">
                    <TypingIndicator />
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>
      </div>

      {/* Quick Suggestions (when chat has messages) */}
      {chatMessages.length > 0 && !isLoading && (
        <div className="border-t border-pink-100 dark:border-gray-800 bg-white/80 dark:bg-gray-950/80">
          <div className="max-w-lg mx-auto px-4 py-2">
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
              {QUICK_SUGGESTIONS.map((suggestion) => (
                <Button
                  key={suggestion.label}
                  variant="outline"
                  size="sm"
                  onClick={() => handleSuggestion(suggestion.label)}
                  className="gap-1 border-pink-200 dark:border-pink-800 text-pink-700 dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-900/20 text-xs whitespace-nowrap flex-shrink-0"
                >
                  <span>{suggestion.emoji}</span>
                  {suggestion.label}
                </Button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Input Area — always visible, above everything */}
      <div className="sticky bottom-0 z-40 border-t border-pink-100 dark:border-gray-800 bg-white dark:bg-gray-950 safe-area-pb">
        <div className="max-w-lg mx-auto px-4 py-3">
          <form onSubmit={handleSubmit} className="flex items-end gap-2">
            {/* Voice Input Button */}
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={toggleVoiceInput}
              className={`flex-shrink-0 h-10 w-10 rounded-full ${
                isListening
                  ? 'bg-red-100 dark:bg-red-900/30 border-red-300 dark:border-red-800 text-red-500 animate-pulse'
                  : 'border-pink-200 dark:border-pink-800 text-pink-600 dark:text-pink-400 hover:bg-pink-50 dark:hover:bg-pink-900/20'
              }`}
              title={isListening ? 'Stop listening' : 'Voice input'}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </Button>

            {/* Text Input */}
            <div className="flex-1 relative">
              <textarea
                ref={inputRef}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Ask about nutrition, meals, exercise..."
                className="flex w-full rounded-full border border-pink-200 dark:border-pink-800 bg-background px-4 py-2.5 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366f1]/20 focus-visible:border-[#6366f1] disabled:cursor-not-allowed disabled:opacity-50 resize-none overflow-hidden"
                rows={1}
                disabled={isLoading}
                style={{ minHeight: '40px', maxHeight: '80px' }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
              />
              {/* Character count */}
              {inputText.length > 0 && (
                <span className="absolute right-3 bottom-1 text-[9px] text-muted-foreground/50">
                  {inputText.length}
                </span>
              )}
            </div>

            {/* Send Button */}
            <Button
              type="submit"
              disabled={!inputText.trim() || isLoading}
              className={`flex-shrink-0 h-10 w-10 rounded-full text-white disabled:opacity-50 transition-all duration-200 ${
                sendAnimating ? 'scale-90' : 'scale-100'
              }`}
              style={{ background: inputText.trim() && !isLoading ? 'linear-gradient(135deg, #6366f1 0%, #7c3aed 100%)' : undefined, backgroundColor: !inputText.trim() || isLoading ? '#6366f1' : undefined }}
              size="icon"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className={`w-4 h-4 transition-transform duration-200 ${sendAnimating ? 'translate-x-0.5 -translate-y-0.5' : ''}`} />
              )}
            </Button>
          </form>

          {/* Listening indicator */}
          {isListening && (
            <div className="flex items-center justify-center gap-2 mt-2">
              <div className="flex items-center gap-1">
                <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-bounce" style={{ animationDelay: '0ms' }} />
                <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-bounce" style={{ animationDelay: '150ms' }} />
                <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
              <span className="text-xs text-red-500 font-medium">Listening...</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
