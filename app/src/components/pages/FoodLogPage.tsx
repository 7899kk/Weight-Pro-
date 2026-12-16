'use client';

import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { useAppStore, getTodayDate, getFoodLogsForDate } from '@/stores/app-store';
import { foodDatabase, foodCategories } from '@/lib/food-database';
import type { FoodItem, FoodLogEntry, CustomFood } from '@/lib/types';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import {
  Search,
  Plus,
  X,
  Star,
  StarOff,
  ArrowLeft,
  Copy,
  ChevronDown,
  ChevronUp,
  Sparkles,
  UtensilsCrossed,
  AlertTriangle,
  Flame,
  Beef,
  Wheat,
  Droplets,
  ScanBarcode,
  Camera,
  Loader2,
  Package,
  CheckCircle2,
  Mic,
  MicOff,
  Clock,
  Trash2,
  ArrowRight,
  Image as ImageIcon,
  ClipboardPaste,
} from 'lucide-react';
import {
  analyzeFoodPhotoDirect,
  estimateFoodByNameDirect,
  compressImageFile,
  remainingPhotoScans,
  PHOTO_DAILY_LIMIT,
} from '@/lib/vision-ai';

// ---------------------------------------------------------------------------
// Unit conversion helpers
// ---------------------------------------------------------------------------

type Unit = 'g' | 'ml' | 'pieces' | 'cups' | 'tbsp';

function getGramsEquivalent(quantity: number, unit: Unit, food: FoodItem): number {
  switch (unit) {
    case 'g':
      return quantity;
    case 'ml':
      return quantity;
    case 'pieces':
      return quantity * 150;
    case 'cups':
      return food.isPer100ml ? quantity * 240 : quantity * 240;
    case 'tbsp':
      return quantity * 15;
    default:
      return quantity;
  }
}

function calcNutrients(food: FoodItem, quantity: number, unit: Unit) {
  const grams = getGramsEquivalent(quantity, unit, food);
  const factor = grams / 100;
  return {
    calories: Math.round(food.caloriesPer100g * factor),
    protein: Math.round(food.proteinPer100g * factor * 10) / 10,
    carbs: Math.round(food.carbsPer100g * factor * 10) / 10,
    fat: Math.round(food.fatPer100g * factor * 10) / 10,
  };
}

// Fuzzy search helper
function fuzzyMatch(query: string, text: string): boolean {
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  if (t.includes(q)) return true;
  let qi = 0;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) qi++;
  }
  return qi === q.length;
}

// ---------------------------------------------------------------------------
// Meal type helpers
// ---------------------------------------------------------------------------

type MealType = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';

const mealTabs: { value: MealType; label: string; emoji: string }[] = [
  { value: 'Breakfast', label: 'Breakfast', emoji: '🌅' },
  { value: 'Lunch', label: 'Lunch', emoji: '☀️' },
  { value: 'Dinner', label: 'Dinner', emoji: '🌙' },
  { value: 'Snacks', label: 'Snacks', emoji: '🍎' },
];

/** Auto-select meal based on current time */
function getMealByTime(): MealType {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return 'Breakfast';
  if (hour >= 11 && hour < 16) return 'Lunch';
  if (hour >= 16 && hour < 21) return 'Dinner';
  return 'Snacks';
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function FoodLogPage() {
  const { foodLogs, customFoods, favoriteFoods, healthConditions, addFoodLog, removeFoodLog, toggleFavoriteFood, addCustomFood, dailyGoals, navigateTo, apiKeys } = useAppStore();

  // ---- Local state ----
  const [selectedDate, setSelectedDate] = useState(getTodayDate());
  const [activeMeal, setActiveMeal] = useState<MealType>(getMealByTime);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [addFoodItem, setAddFoodItem] = useState<FoodItem | null>(null);
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [quantity, setQuantity] = useState(100);
  const [unit, setUnit] = useState<Unit>('g');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [showSearchResults, setShowSearchResults] = useState(false);

  // Voice input state
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  // Tab animation key
  const [tabAnimKey, setTabAnimKey] = useState(0);

  // Barcode scanner state
  const [barcodeDialogOpen, setBarcodeDialogOpen] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeScanning, setBarcodeScanning] = useState(false);
  const [barcodeResult, setBarcodeResult] = useState<{
    name: string;
    brand: string;
    barcode: string;
    caloriesPer100g: number;
    proteinPer100g: number;
    carbsPer100g: number;
    fatPer100g: number;
    fiberPer100g: number;
    sugarPer100g: number;
    sodiumPer100g: number;
    imageUrl: string;
    categories: string;
    source: string;
    servingQuantity: string;
  } | null>(null);
  const [barcodeServingQty, setBarcodeServingQty] = useState(1);
  const [barcodeError, setBarcodeError] = useState('');

  // Food photo state
  const [photoDialogOpen, setPhotoDialogOpen] = useState(false);
  const [photoAnalyzing, setPhotoAnalyzing] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [photoResult, setPhotoResult] = useState<{
    name: string;
    description: string;
    estimatedServingSize: string;
    caloriesPer100g: number;
    proteinPer100g: number;
    carbsPer100g: number;
    fatPer100g: number;
    fiberPer100g: number;
    sugarPer100g: number;
    sodiumPer100g: number;
    totalCalories: number;
    confidence: string;
    ingredients: string[];
    healthNotes: string;
    isIndianFood: boolean;
    provider?: string;
  } | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [photoFallbackName, setPhotoFallbackName] = useState('');
  const [photoEstimating, setPhotoEstimating] = useState(false);

  // Custom food form state
  const [customName, setCustomName] = useState('');
  const [customCal, setCustomCal] = useState('');
  const [customProtein, setCustomProtein] = useState('');
  const [customCarbs, setCustomCarbs] = useState('');
  const [customFat, setCustomFat] = useState('');
  const [aiEstimating, setAiEstimating] = useState(false);

  // ---- Derived data ----
  const allFoods = useMemo(() => {
    const custom: FoodItem[] = customFoods.map((cf) => ({
      id: cf.id,
      name: cf.name,
      category: cf.category || 'Custom',
      caloriesPer100g: cf.caloriesPer100g,
      proteinPer100g: cf.proteinPer100g,
      carbsPer100g: cf.carbsPer100g,
      fatPer100g: cf.fatPer100g,
    }));
    return [...foodDatabase, ...custom];
  }, [customFoods]);

  const filteredFoods = useMemo(() => {
    let foods = allFoods;
    if (selectedCategory) {
      foods = foods.filter((f) => f.category === selectedCategory);
    }
    if (searchQuery.trim()) {
      foods = foods.filter((f) => fuzzyMatch(searchQuery.trim(), f.name));
    }
    return foods;
  }, [allFoods, searchQuery, selectedCategory]);

  const todayLogs = useMemo(() => getFoodLogsForDate(selectedDate), [foodLogs, selectedDate]);

  const mealLogs = useMemo(
    () => todayLogs.filter((l) => l.meal === activeMeal),
    [todayLogs, activeMeal]
  );

  const mealTotals = useMemo(
    () =>
      mealLogs.reduce(
        (acc, l) => ({
          calories: acc.calories + l.calories,
          protein: acc.protein + l.protein,
          carbs: acc.carbs + l.carbs,
          fat: acc.fat + l.fat,
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 }
      ),
    [mealLogs]
  );

  // Per-meal calorie totals for tab badges
  const mealCalorieMap = useMemo(() => {
    const map: Record<MealType, number> = { Breakfast: 0, Lunch: 0, Dinner: 0, Snacks: 0 };
    todayLogs.forEach((l) => {
      if (map[l.meal as MealType] !== undefined) {
        map[l.meal as MealType] += l.calories;
      }
    });
    return map;
  }, [todayLogs]);

  const dayTotals = useMemo(
    () =>
      todayLogs.reduce(
        (acc, l) => ({
          calories: acc.calories + l.calories,
          protein: acc.protein + l.protein,
          carbs: acc.carbs + l.carbs,
          fat: acc.fat + l.fat,
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 }
      ),
    [todayLogs]
  );

  const calorieGoal = dailyGoals?.calorieGoal || 2000;

  // ---- Recent Foods (last 10 unique foods logged across all meals) ----
  const recentFoods = useMemo(() => {
    const seen = new Set<string>();
    const recent: { food: FoodItem; quantity: number; unit: string }[] = [];
    // Go through food logs in reverse chronological order
    const sortedLogs = [...foodLogs].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    for (const log of sortedLogs) {
      if (seen.has(log.foodId) || recent.length >= 10) continue;
      seen.add(log.foodId);
      const food = allFoods.find((f) => f.id === log.foodId);
      if (food) {
        recent.push({ food, quantity: log.quantity, unit: log.unit });
      }
    }
    return recent;
  }, [foodLogs, allFoods]);

  // ---- Health warnings ----
  const getHealthWarnings = useCallback(
    (food: FoodItem): string[] => {
      const warnings: string[] = [];
      const hc = healthConditions;
      if (!hc) return warnings;
      if ((hc.diabetesType1 || hc.diabetesType2) && food.healthWarnings?.some((w) => w.toLowerCase().includes('sugar'))) {
        warnings.push('🔴 High sugar — caution for diabetics');
      }
      if (hc.highBloodPressure && food.healthWarnings?.some((w) => w.toLowerCase().includes('sodium'))) {
        warnings.push('🔴 High sodium — caution for BP patients');
      }
      if (hc.heartCondition && food.healthWarnings?.some((w) => w.toLowerCase().includes('fat'))) {
        warnings.push('🔴 High fat — monitor for heart conditions');
      }
      return warnings;
    },
    [healthConditions]
  );

  // ---- Handlers ----
  const openAddSheet = useCallback((food: FoodItem) => {
    setAddFoodItem(food);
    setQuantity(food.isPer100ml ? 250 : 100);
    setUnit(food.isPer100ml ? 'ml' : 'g');
    setAddSheetOpen(true);
    setShowSearchResults(false);
    setSearchQuery('');
  }, []);

  const handleQuickAddRecent = useCallback((food: FoodItem, qty: number, unitStr: string) => {
    const u = (['g', 'ml', 'pieces', 'cups', 'tbsp'].includes(unitStr) ? unitStr : 'g') as Unit;
    const nutrients = calcNutrients(food, qty, u);
    const entry: FoodLogEntry = {
      id: crypto.randomUUID?.() ?? Date.now().toString(36),
      date: selectedDate,
      meal: activeMeal,
      foodId: food.id,
      foodName: food.name,
      quantity: qty,
      unit: u,
      calories: nutrients.calories,
      protein: nutrients.protein,
      carbs: nutrients.carbs,
      fat: nutrients.fat,
      timestamp: new Date().toISOString(),
    };
    addFoodLog(entry);
  }, [selectedDate, activeMeal, addFoodLog]);

  const handleAddFood = useCallback(() => {
    if (!addFoodItem) return;
    const nutrients = calcNutrients(addFoodItem, quantity, unit);
    const entry: FoodLogEntry = {
      id: crypto.randomUUID?.() ?? Date.now().toString(36),
      date: selectedDate,
      meal: activeMeal,
      foodId: addFoodItem.id,
      foodName: addFoodItem.name,
      quantity,
      unit,
      calories: nutrients.calories,
      protein: nutrients.protein,
      carbs: nutrients.carbs,
      fat: nutrients.fat,
      timestamp: new Date().toISOString(),
    };
    addFoodLog(entry);
    setAddSheetOpen(false);
    setAddFoodItem(null);
  }, [addFoodItem, quantity, unit, selectedDate, activeMeal, addFoodLog]);

  const handleCopyYesterday = useCallback(() => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() - 1);
    const yesterday = d.toISOString().split('T')[0];
    const yesterdayLogs = foodLogs.filter((l) => l.date === yesterday);
    yesterdayLogs.forEach((l) => {
      const newEntry: FoodLogEntry = {
        ...l,
        id: crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2),
        date: selectedDate,
        timestamp: new Date().toISOString(),
      };
      addFoodLog(newEntry);
    });
  }, [foodLogs, selectedDate, addFoodLog]);

  const handleAddCustomFood = useCallback(() => {
    if (!customName.trim() || !customCal) return;
    const food: CustomFood = {
      id: 'custom-' + (crypto.randomUUID?.() ?? Date.now().toString(36)),
      name: customName.trim(),
      caloriesPer100g: Number(customCal) || 0,
      proteinPer100g: Number(customProtein) || 0,
      carbsPer100g: Number(customCarbs) || 0,
      fatPer100g: Number(customFat) || 0,
      category: 'Custom',
      addedAt: new Date().toISOString(),
    };
    addCustomFood(food);
    setCustomName('');
    setCustomCal('');
    setCustomProtein('');
    setCustomCarbs('');
    setCustomFat('');
    setShowCustomForm(false);
    openAddSheet({
      id: food.id,
      name: food.name,
      category: food.category,
      caloriesPer100g: food.caloriesPer100g,
      proteinPer100g: food.proteinPer100g,
      carbsPer100g: food.carbsPer100g,
      fatPer100g: food.fatPer100g,
    });
  }, [customName, customCal, customProtein, customCarbs, customFat, addCustomFood, openAddSheet]);

  // ---- Voice Input ----
  const toggleVoiceInput = useCallback(() => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition = (window as unknown as { SpeechRecognition?: new () => SpeechRecognition; webkitSpeechRecognition?: new () => SpeechRecognition }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognition }).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-IN';

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const transcript = event.results[0]?.[0]?.transcript || '';
      setSearchQuery(transcript);
      setShowSearchResults(transcript.trim().length > 0);
      setIsListening(false);
    };

    recognition.onerror = () => {
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
    setIsListening(true);
  }, [isListening]);

  // ---- Barcode Scanner Handler ----
  const handleBarcodeLookup = useCallback(async () => {
    if (!barcodeInput.trim()) return;
    setBarcodeScanning(true);
    setBarcodeError('');
    setBarcodeResult(null);

    try {
      // Pass API keys so the backend can use AI to estimate nutrition when data is missing
      const params = new URLSearchParams({ barcode: barcodeInput.trim() });
      if (apiKeys?.groqApiKey) params.set('groqApiKey', apiKeys.groqApiKey);
      if (apiKeys?.geminiApiKey) params.set('geminiApiKey', apiKeys.geminiApiKey);
      if (apiKeys?.openRouterApiKey) params.set('openRouterApiKey', apiKeys.openRouterApiKey);
      const response = await fetch(`/api/barcode?${params.toString()}`);
      const data = await response.json();

      if (data.success && data.product) {
        setBarcodeResult(data.product);
      } else {
        setBarcodeError(data.error || 'Product not found. Try adding it as custom food.');
      }
    } catch {
      setBarcodeError('Connection failed. Check your internet and try again.');
    } finally {
      setBarcodeScanning(false);
    }
  }, [barcodeInput, apiKeys]);

  const handleStartBarcodeCamera = useCallback(() => {
    if ('BarcodeDetector' in window) {
      const video = document.createElement('video');
      (async () => {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' },
          });
          video.srcObject = stream;
          video.setAttribute('playsinline', 'true');
          await video.play();

          const barcodeDetector = new (window as unknown as { BarcodeDetector: new (opts?: { formats?: string[] }) => { detect: (img: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector({
            formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39'],
          });

          let detected = false;
          const scanInterval = setInterval(async () => {
            if (detected) {
              clearInterval(scanInterval);
              return;
            }
            try {
              const barcodes = await barcodeDetector.detect(video);
              if (barcodes.length > 0) {
                detected = true;
                clearInterval(scanInterval);
                stream.getTracks().forEach((t) => t.stop());
                const code = barcodes[0].rawValue;
                setBarcodeInput(code);
                setBarcodeScanning(true);
                setBarcodeError('');
                setBarcodeResult(null);
                try {
                  // Pass API keys for AI fallback
                  const camParams = new URLSearchParams({ barcode: code });
                  if (apiKeys?.groqApiKey) camParams.set('groqApiKey', apiKeys.groqApiKey);
                  if (apiKeys?.geminiApiKey) camParams.set('geminiApiKey', apiKeys.geminiApiKey);
                  if (apiKeys?.openRouterApiKey) camParams.set('openRouterApiKey', apiKeys.openRouterApiKey);
                  const response = await fetch(`/api/barcode?${camParams.toString()}`);
                  const data = await response.json();
                  if (data.success && data.product) {
                    setBarcodeResult(data.product);
                  } else {
                    setBarcodeError(data.error || 'Product not found.');
                  }
                } catch {
                  setBarcodeError('Connection failed.');
                } finally {
                  setBarcodeScanning(false);
                }
              }
            } catch {
              // continue scanning
            }
          }, 500);

          setTimeout(() => {
            if (!detected) {
              clearInterval(scanInterval);
              stream.getTracks().forEach((t) => t.stop());
              setBarcodeError('No barcode detected. Try entering it manually.');
            }
          }, 15000);
        } catch {
          setBarcodeError('Camera access denied. Please enter barcode manually.');
        }
      })();
    } else {
      setBarcodeError('Camera barcode scanning not supported in this browser. Please enter the barcode number manually.');
    }
  }, []);

  const handleAddBarcodeFood = useCallback(() => {
    if (!barcodeResult) return;
    const food: FoodItem = {
      id: `barcode-${barcodeResult.barcode}`,
      name: `${barcodeResult.brand ? barcodeResult.brand + ' ' : ''}${barcodeResult.name}`,
      category: barcodeResult.categories?.split(',')[0]?.trim() || 'Packaged',
      caloriesPer100g: barcodeResult.caloriesPer100g,
      proteinPer100g: barcodeResult.proteinPer100g,
      carbsPer100g: barcodeResult.carbsPer100g,
      fatPer100g: barcodeResult.fatPer100g,
    };
    // If the barcode result has a serving size, use it to set the quantity
    const servingStr = barcodeResult.servingQuantity;
    const servingMatch = servingStr?.match(/[\d.]+/);
    const defaultQty = servingMatch ? parseFloat(servingMatch[0]) : 100;
    openAddSheet(food);
    // Set quantity based on serving size and number of servings
    setQuantity(Math.round(defaultQty * barcodeServingQty));
    setBarcodeDialogOpen(false);
    setBarcodeResult(null);
    setBarcodeInput('');
    setBarcodeError('');
    setBarcodeServingQty(1);
  }, [barcodeResult, openAddSheet, barcodeServingQty]);

  // ---- Food Photo Handler ----
  // The APK has no server, so the image goes straight to Gemini (or Groq as a
  // backup) with the keys from Settings. A web deployment can still use
  // /api/food-photo.
  const runPhotoAnalysis = useCallback(
    async (imageDataUrl: string) => {
      setPhotoPreview(imageDataUrl);
      setPhotoDialogOpen(true);
      setPhotoAnalyzing(true);
      setPhotoError('');
      setPhotoResult(null);
      setPhotoFallbackName('');

      try {
        const key = (apiKeys?.geminiApiKey || '').trim();
        const groqKey = (apiKeys?.groqApiKey || '').trim();

        if (key || groqKey) {
          const direct = await analyzeFoodPhotoDirect(imageDataUrl, key, groqKey);
          if (direct.success && direct.food) {
            setPhotoResult({ ...direct.food });
          } else {
            setPhotoError(direct.error || 'Could not analyze the food. Try a clearer photo or describe the food below.');
          }
          return;
        }

        const response = await fetch('/api/food-photo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: imageDataUrl,
            groqApiKey: apiKeys?.groqApiKey || '',
            openRouterApiKey: apiKeys?.openRouterApiKey || '',
            geminiApiKey: apiKeys?.geminiApiKey || '',
          }),
        });
        const data = await response.json();

        if (data.success && data.food) {
          setPhotoResult({ ...data.food, provider: data.provider || 'unknown' });
        } else {
          setPhotoError(data.error || 'Could not analyze the food. Try a clearer photo or describe the food below.');
        }
      } catch {
        setPhotoError(
          'No AI key yet. Open Settings → AI Keys, paste your free Groq key, and try again. You can also type the food name below.',
        );
      } finally {
        setPhotoAnalyzing(false);
      }
    },
    [apiKeys],
  );

  const handlePhotoCapture = useCallback(
    (source: 'camera' | 'gallery') => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      if (source === 'camera') input.capture = 'environment';
      input.onchange = async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return;
        if (file.size > 15 * 1024 * 1024) {
          setPhotoError('Image must be less than 15MB');
          setPhotoDialogOpen(true);
          return;
        }

        try {
          const compressed = await compressImageFile(file);
          await runPhotoAnalysis(compressed);
        } catch {
          setPhotoError('Could not read that image. Please choose another one.');
          setPhotoDialogOpen(true);
        }
      };
      input.click();
    },
    [runPhotoAnalysis],
  );

  // ---- Paste a food photo from the clipboard ----
  const analyzeImageBlob = useCallback(
    async (blob: Blob) => {
      if (!blob.type.startsWith('image/')) {
        setPhotoError('That is not an image. Copy a food photo, then press Paste.');
        setPhotoDialogOpen(true);
        return;
      }
      if (blob.size > 15 * 1024 * 1024) {
        setPhotoError('Image must be less than 15MB');
        setPhotoDialogOpen(true);
        return;
      }
      try {
        const file = new File([blob], `pasted-${Date.now()}.jpg`, { type: blob.type || 'image/jpeg' });
        const compressed = await compressImageFile(file);
        await runPhotoAnalysis(compressed);
      } catch {
        setPhotoError('Could not read that image. Please try another one.');
        setPhotoDialogOpen(true);
      }
    },
    [runPhotoAnalysis],
  );

  const handlePastePhoto = useCallback(async () => {
    try {
      if (!navigator.clipboard || !navigator.clipboard.read) {
        throw new Error('no clipboard read');
      }
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((t) => t.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          await analyzeImageBlob(blob);
          return;
        }
      }
      setPhotoError('No image in the clipboard yet. Copy a food photo, then press Paste.');
      setPhotoDialogOpen(true);
    } catch {
      setPhotoError(
        'Clipboard is blocked. Long-press the food search box, choose Paste, or use Gallery to pick the photo.',
      );
      setPhotoDialogOpen(true);
    }
  }, [analyzeImageBlob]);

  // Keyboard / system paste (Ctrl+V on desktop, long-press paste on phones)
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const items = Array.from(event.clipboardData?.items || []);
      const imageItem = items.find((i) => i.type.startsWith('image/'));
      if (!imageItem) return;
      const file = imageItem.getAsFile();
      if (!file) return;
      event.preventDefault();
      void analyzeImageBlob(file);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [analyzeImageBlob]);

  const handleAddPhotoFood = useCallback(() => {
    if (!photoResult) return;
    const food: FoodItem = {
      id: `photo-${Date.now()}`,
      name: photoResult.name,
      category: photoResult.isIndianFood ? 'Indian' : 'Photo Scan',
      caloriesPer100g: photoResult.caloriesPer100g,
      proteinPer100g: photoResult.proteinPer100g,
      carbsPer100g: photoResult.carbsPer100g,
      fatPer100g: photoResult.fatPer100g,
    };
    openAddSheet(food);
    setPhotoDialogOpen(false);
    setPhotoResult(null);
    setPhotoPreview('');
    setPhotoError('');
    setPhotoFallbackName('');
  }, [photoResult, openAddSheet]);

  // ---- Fallback: estimate nutrition from a food name ----
  const handleEstimateFromName = useCallback(async () => {
    if (!photoFallbackName.trim()) return;
    setPhotoEstimating(true);
    setPhotoError('');

    try {
      const key = (apiKeys?.geminiApiKey || '').trim();
      const groqKey = (apiKeys?.groqApiKey || '').trim();
      if (key || groqKey) {
        const direct = await estimateFoodByNameDirect(photoFallbackName.trim(), key, groqKey);
        if (direct.success && direct.food) {
          setPhotoResult({ ...direct.food });
          setPhotoFallbackName('');
        } else {
          setPhotoError(direct.error || 'Could not estimate nutrition. Try being more specific with the food name.');
        }
        return;
      }

      const response = await fetch('/api/food-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          foodNameHint: photoFallbackName.trim(),
          groqApiKey: apiKeys?.groqApiKey || '',
          openRouterApiKey: apiKeys?.openRouterApiKey || '',
          geminiApiKey: apiKeys?.geminiApiKey || '',
        }),
      });
      const data = await response.json();

      if (data.success && data.food) {
        setPhotoResult({ ...data.food, provider: data.provider || 'groq-text-estimation' });
        setPhotoFallbackName('');
      } else {
        setPhotoError(data.error || 'Could not estimate nutrition. Try being more specific with the food name.');
      }
    } catch {
      setPhotoError('Connection failed. Please try again.');
    } finally {
      setPhotoEstimating(false);
    }
  }, [photoFallbackName, apiKeys]);

  // ---- Computed for add sheet ----
  const liveNutrients = useMemo(() => {
    if (!addFoodItem) return { calories: 0, protein: 0, carbs: 0, fat: 0 };
    return calcNutrients(addFoodItem, quantity, unit);
  }, [addFoodItem, quantity, unit]);

  const activeWarnings = useMemo(
    () => (addFoodItem ? getHealthWarnings(addFoodItem) : []),
    [addFoodItem, getHealthWarnings]
  );

  // ---- Date formatting ----
  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr + 'T00:00:00');
    const today = getTodayDate();
    const yesterday = (() => {
      const dt = new Date();
      dt.setDate(dt.getDate() - 1);
      return dt.toISOString().split('T')[0];
    })();
    if (dateStr === today) return 'Today';
    if (dateStr === yesterday) return 'Yesterday';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const changeDate = (days: number) => {
    const d = new Date(selectedDate + 'T00:00:00');
    d.setDate(d.getDate() + days);
    setSelectedDate(d.toISOString().split('T')[0]);
  };

  const calorieProgress = Math.min((dayTotals.calories / calorieGoal) * 100, 100);
  const isOverCalories = dayTotals.calories > calorieGoal;
  const remainingCalories = Math.max(0, calorieGoal - dayTotals.calories);

  // Meal tab change handler with animation
  const handleMealChange = useCallback((v: string) => {
    setActiveMeal(v as MealType);
    setTabAnimKey((k) => k + 1);
  }, []);

  return (
    <div className="flex flex-col min-h-screen bg-gradient-to-b from-pink-50/50 via-white to-white dark:from-gray-950 dark:via-gray-900 dark:to-gray-950">
      {/* ====== HEADER ====== */}
      <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm border-b">
        <div className="flex items-center justify-between px-3 pt-3 pb-2">
          <div className="flex items-center gap-1 min-w-0">
            <Button variant="ghost" size="icon" onClick={() => navigateTo('dashboard')} className="h-9 w-9 shrink-0">
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <h1 className="text-lg font-semibold truncate">Log Food</h1>
          </div>
          <div className="flex items-center gap-0.5 rounded-full bg-slate-100 dark:bg-slate-800 p-1 shrink-0">
            <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full" onClick={() => changeDate(-1)}>
              <ChevronDown className="h-4 w-4" />
            </Button>
            <span className="px-1 text-xs font-medium whitespace-nowrap">{formatDate(selectedDate)}</span>
            <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full" onClick={() => changeDate(1)}>
              <ChevronUp className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 px-3 pb-2.5 overflow-x-auto scrollbar-hide">
          <button
            onClick={() => {
              setBarcodeDialogOpen(true);
              setBarcodeInput('');
              setBarcodeResult(null);
              setBarcodeError('');
            }}
            className="flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium whitespace-nowrap active:scale-95 transition-transform"
          >
            <ScanBarcode className="h-4 w-4" /> Barcode
          </button>
          <button
            onClick={() => handlePhotoCapture('gallery')}
            className="flex items-center gap-1.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 px-3 py-1.5 text-xs font-medium whitespace-nowrap active:scale-95 transition-transform"
          >
            <ImageIcon className="h-4 w-4" /> Gallery
          </button>
          <button
            onClick={handlePastePhoto}
            className="flex items-center gap-1.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 px-3 py-1.5 text-xs font-medium whitespace-nowrap active:scale-95 transition-transform"
          >
            <ClipboardPaste className="h-4 w-4" /> Paste
          </button>
          <button
            onClick={handleCopyYesterday}
            className="flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium whitespace-nowrap active:scale-95 transition-transform"
          >
            <Copy className="h-4 w-4" /> Copy yesterday
          </button>
        </div>
      </header>

      {/* ====== DAILY SUMMARY BAR (sticky below header) ====== */}
      <div className="sticky top-[105px] z-20 bg-background/95 backdrop-blur-sm border-b px-4 py-2.5">
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-1.5">
            <Flame className="h-4 w-4 text-[#6366f1]" />
            <span className="text-sm font-bold">
              {dayTotals.calories} / {calorieGoal}
            </span>
            <span className="text-xs text-muted-foreground">cal</span>
            {!isOverCalories && (
              <span className="text-[10px] text-muted-foreground ml-1">
                ({remainingCalories} remaining)
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="text-[10px] h-5 gap-0.5 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-400 border-0">
              <Beef className="h-2.5 w-2.5" /> {dayTotals.protein.toFixed(0)}g
            </Badge>
            <Badge variant="secondary" className="text-[10px] h-5 gap-0.5 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border-0">
              <Wheat className="h-2.5 w-2.5" /> {dayTotals.carbs.toFixed(0)}g
            </Badge>
            <Badge variant="secondary" className="text-[10px] h-5 gap-0.5 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 border-0">
              <Droplets className="h-2.5 w-2.5" /> {dayTotals.fat.toFixed(0)}g
            </Badge>
          </div>
        </div>
        <Progress
          value={calorieProgress}
          className={`h-1.5 rounded-full ${isOverCalories ? '[&>[data-slot=progress-indicator]]:bg-red-500' : '[&>[data-slot=progress-indicator]]:bg-[#6366f1]'}`}
        />
        {isOverCalories && (
          <p className="text-[10px] text-red-500 mt-1 font-medium">
            ⚠️ Over by {dayTotals.calories - calorieGoal} cal
          </p>
        )}
      </div>

      {/* ====== MAIN CONTENT ====== */}
      <main className="flex-1 overflow-y-auto pb-24">
        {/* ---- Search Bar with Voice Input ---- */}
        <div className="px-4 pt-3 pb-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search foods or speak..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowSearchResults(e.target.value.trim().length > 0);
              }}
              onFocus={() => {
                if (searchQuery.trim()) setShowSearchResults(true);
              }}
              className="pl-9 pr-16 h-10 rounded-xl bg-muted/50 border-0 focus-visible:ring-1 focus-visible:ring-[#6366f1]"
            />
            {/* Voice input button */}
            <button
              className={`absolute right-9 top-1/2 -translate-y-1/2 p-1 rounded-full transition-colors ${
                isListening ? 'text-red-500 animate-pulse' : 'text-muted-foreground hover:text-foreground'
              }`}
              onClick={toggleVoiceInput}
              title="Voice search"
            >
              {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            {searchQuery && (
              <button
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                onClick={() => {
                  setSearchQuery('');
                  setShowSearchResults(false);
                }}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Search Results Dropdown */}
          {showSearchResults && searchQuery.trim() && (
            <div className="absolute left-4 right-4 z-40 mt-1 bg-popover border rounded-xl shadow-lg max-h-64 overflow-y-auto">
              {filteredFoods.length === 0 ? (
                <div className="p-4 text-center text-sm text-muted-foreground">No foods found</div>
              ) : (
                filteredFoods.slice(0, 20).map((food) => (
                  <button
                    key={food.id}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-accent/50 transition-colors text-left"
                    onClick={() => openAddSheet(food)}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{food.name}</div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-xs text-muted-foreground">{food.category}</span>
                        {/* Colored macro dots */}
                        <span className="inline-flex items-center gap-0.5 text-[10px]">
                          <span className="inline-block w-1.5 h-1.5 rounded-full bg-blue-500" />
                          {food.proteinPer100g}g
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[10px]">
                          <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-500" />
                          {food.carbsPer100g}g
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[10px]">
                          <span className="inline-block w-1.5 h-1.5 rounded-full bg-rose-500" />
                          {food.fatPer100g}g
                        </span>
                      </div>
                    </div>
                    <div className="text-sm font-semibold text-[#6366f1] ml-2 whitespace-nowrap">
                      {food.caloriesPer100g} cal{food.isPer100ml ? '/100ml' : '/100g'}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* ---- Category Quick Access ---- */}
        <div className="px-4 pb-2">
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none" style={{ scrollbarWidth: 'none' }}>
            <button
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                selectedCategory === null
                  ? 'bg-[#6366f1] text-white'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
              }`}
              onClick={() => setSelectedCategory(null)}
            >
              All
            </button>
            {foodCategories.map((cat) => (
              <button
                key={cat}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedCategory === cat
                    ? 'bg-[#6366f1] text-white'
                    : 'bg-muted text-muted-foreground hover:bg-muted/80'
                }`}
                onClick={() => setSelectedCategory(selectedCategory === cat ? null : cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* ---- Meal Tabs with calorie badges ---- */}
        <Tabs value={activeMeal} onValueChange={handleMealChange} className="px-4">
          <TabsList className="w-full h-auto rounded-xl bg-muted/50 p-1 gap-0.5">
            {mealTabs.map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                className="flex-1 text-xs data-[state=active]:bg-[#6366f1] data-[state=active]:text-white rounded-lg py-2 transition-all duration-200"
              >
                <span className="mr-1">{tab.emoji}</span>
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.label.slice(0, 3)}</span>
                {mealCalorieMap[tab.value] > 0 && (
                  <Badge
                    className={`ml-1 text-[9px] h-4 min-w-[20px] px-1 ${
                      activeMeal === tab.value
                        ? 'bg-white/20 text-white'
                        : 'bg-[#6366f1]/10 text-[#6366f1]'
                    }`}
                  >
                    {mealCalorieMap[tab.value]}
                  </Badge>
                )}
              </TabsTrigger>
            ))}
          </TabsList>

          {mealTabs.map((tab) => (
            <TabsContent key={tab.value} value={tab.value} className="mt-4">
              {/* ---- Recent Foods Section ---- */}
              {recentFoods.length > 0 && !searchQuery && !selectedCategory && (
                <div className="mb-4">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-semibold text-muted-foreground flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      Recent
                    </h3>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[10px] text-[#6366f1] gap-0.5 px-2"
                      onClick={() => navigateTo('food-database')}
                    >
                      View All <ArrowRight className="h-3 w-3" />
                    </Button>
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
                    {recentFoods.map(({ food, quantity: qty, unit: unitStr }) => (
                      <Card
                        key={food.id}
                        className="shrink-0 w-28 cursor-pointer hover:shadow-md transition-shadow border-muted"
                        onClick={() => openAddSheet(food)}
                      >
                        <CardContent className="p-2.5">
                          <div className="flex items-start justify-between">
                            <div className="text-[11px] font-medium truncate flex-1">{food.name}</div>
                            <button
                              className="shrink-0 ml-1"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFavoriteFood(food.id);
                              }}
                            >
                              <Star
                                className={`h-3 w-3 ${
                                  favoriteFoods.includes(food.id)
                                    ? 'fill-[#6366f1] text-[#6366f1]'
                                    : 'text-muted-foreground/40'
                                }`}
                              />
                            </button>
                          </div>
                          <div className="text-[10px] text-[#6366f1] font-bold mt-0.5">{food.caloriesPer100g} cal</div>
                          {/* Macro dots */}
                          <div className="flex items-center gap-1.5 mt-1">
                            <span className="inline-flex items-center gap-0.5 text-[9px] text-muted-foreground">
                              <span className="inline-block w-1.5 h-1.5 rounded-full bg-blue-500" />
                              {food.proteinPer100g}g
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-[9px] text-muted-foreground">
                              <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-500" />
                              {food.carbsPer100g}g
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-[9px] text-muted-foreground">
                              <span className="inline-block w-1.5 h-1.5 rounded-full bg-rose-500" />
                              {food.fatPer100g}g
                            </span>
                          </div>
                          {/* Quick-add button */}
                          <Button
                            size="sm"
                            className="w-full h-6 mt-1.5 rounded-md text-[10px] bg-[#6366f1] hover:bg-[#6366f1]/90 text-white gap-0.5"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleQuickAddRecent(food, qty, unitStr);
                            }}
                          >
                            <Plus className="h-3 w-3" /> {qty}{unitStr}
                          </Button>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              )}

              {/* ---- Favorites Section ---- */}
              {favoriteFoods.length > 0 && !searchQuery && (
                <div className="mb-4">
                  <h3 className="text-sm font-semibold text-muted-foreground mb-2 flex items-center gap-1">
                    <Star className="h-3.5 w-3.5 fill-[#6366f1] text-[#6366f1]" />
                    Favorites
                  </h3>
                  <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
                    {favoriteFoods
                      .map((fid) => allFoods.find((f) => f.id === fid))
                      .filter(Boolean)
                      .map((food) => (
                        <Card
                          key={food!.id}
                          className="shrink-0 w-32 cursor-pointer hover:shadow-md transition-shadow border-[#6366f1]/20"
                          onClick={() => openAddSheet(food!)}
                        >
                          <CardContent className="p-3">
                            <div className="flex items-start justify-between">
                              <div className="text-xs font-medium truncate flex-1">{food!.name}</div>
                              <button
                                className="shrink-0 ml-1"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleFavoriteFood(food!.id);
                                }}
                              >
                                <Star className="h-3 w-3 fill-[#6366f1] text-[#6366f1]" />
                              </button>
                            </div>
                            <div className="text-[10px] text-muted-foreground mt-0.5">{food!.category}</div>
                            <div className="text-xs font-bold text-[#6366f1] mt-1">{food!.caloriesPer100g} cal</div>
                            {/* Macro dots */}
                            <div className="flex items-center gap-1.5 mt-1">
                              <span className="inline-flex items-center gap-0.5 text-[9px] text-muted-foreground">
                                <span className="inline-block w-1.5 h-1.5 rounded-full bg-blue-500" />
                                {food!.proteinPer100g}g
                              </span>
                              <span className="inline-flex items-center gap-0.5 text-[9px] text-muted-foreground">
                                <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-500" />
                                {food!.carbsPer100g}g
                              </span>
                              <span className="inline-flex items-center gap-0.5 text-[9px] text-muted-foreground">
                                <span className="inline-block w-1.5 h-1.5 rounded-full bg-rose-500" />
                                {food!.fatPer100g}g
                              </span>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                  </div>
                </div>
              )}

              {/* ---- Category Browse (when category selected, no search) ---- */}
              {selectedCategory && !searchQuery && (
                <div className="mb-4">
                  <h3 className="text-sm font-semibold text-muted-foreground mb-2">
                    {selectedCategory}
                  </h3>
                  <div className="space-y-1.5 max-h-64 overflow-y-auto">
                    {filteredFoods.map((food) => (
                      <button
                        key={food.id}
                        className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-accent/50 transition-colors text-left"
                        onClick={() => openAddSheet(food)}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium truncate">{food.name}</div>
                          <div className="flex gap-2 text-[10px] text-muted-foreground mt-0.5">
                            <span>P: {food.proteinPer100g}g</span>
                            <span>C: {food.carbsPer100g}g</span>
                            <span>F: {food.fatPer100g}g</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 ml-2">
                          {food.healthWarnings && food.healthWarnings.length > 0 && (
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                          )}
                          <span className="text-sm font-semibold text-[#6366f1] whitespace-nowrap">
                            {food.caloriesPer100g}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* ---- Already Logged Foods (Enhanced) ---- */}
              <div className="mb-4" key={tabAnimKey}>
                <h3 className="text-sm font-semibold text-muted-foreground mb-2 flex items-center gap-1">
                  <UtensilsCrossed className="h-3.5 w-3.5" />
                  Logged for {tab.label}
                </h3>
                {mealLogs.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <div className="text-3xl mb-2">{tab.emoji}</div>
                    <p className="text-sm">No foods logged yet</p>
                    <p className="text-xs mt-1">Search or browse to add food</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {mealLogs.map((log) => {
                      const percentOfGoal = calorieGoal > 0 ? Math.min((log.calories / calorieGoal) * 100, 100) : 0;
                      const foodData = allFoods.find((f) => f.id === log.foodId);
                      const isFav = favoriteFoods.includes(log.foodId);

                      return (
                        <div
                          key={log.id}
                          className="px-3 py-2.5 rounded-lg bg-muted/30 transition-all duration-200"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-medium truncate">{log.foodName}</span>
                                <button
                                  className="shrink-0"
                                  onClick={() => toggleFavoriteFood(log.foodId)}
                                >
                                  <Star
                                    className={`h-3 w-3 ${
                                      isFav
                                        ? 'fill-[#6366f1] text-[#6366f1]'
                                        : 'text-muted-foreground/30 hover:text-muted-foreground'
                                    }`}
                                  />
                                </button>
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-[10px] text-muted-foreground">
                                  {log.quantity}{log.unit}
                                </span>
                                {/* Colored macro dots */}
                                <span className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground">
                                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-blue-500" />
                                  {log.protein}g
                                </span>
                                <span className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground">
                                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-500" />
                                  {log.carbs}g
                                </span>
                                <span className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground">
                                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-rose-500" />
                                  {log.fat}g
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 ml-2">
                              <span className="text-sm font-semibold text-[#6366f1]">{log.calories} cal</span>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                onClick={() => removeFoodLog(log.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                          {/* Mini progress bar showing % of daily calorie goal */}
                          <div className="mt-1.5">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1 rounded-full bg-muted overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[#6366f1] transition-all duration-300"
                                  style={{ width: `${percentOfGoal}%` }}
                                />
                              </div>
                              <span className="text-[9px] text-muted-foreground">{percentOfGoal.toFixed(0)}%</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {/* Meal total row */}
                    {mealLogs.length > 0 && (
                      <div className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#6366f1]/5 border border-[#6366f1]/20">
                        <span className="text-sm font-semibold">Meal Total</span>
                        <div className="flex items-center gap-3 text-xs">
                          <span className="text-[#6366f1] font-bold">{mealTotals.calories} cal</span>
                          <span>P: {mealTotals.protein.toFixed(1)}g</span>
                          <span>C: {mealTotals.carbs.toFixed(1)}g</span>
                          <span>F: {mealTotals.fat.toFixed(1)}g</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* ---- Can't find your food? ---- */}
              <div className="mt-4">
                <Button
                  variant="outline"
                  className="w-full h-11 rounded-xl border-dashed border-[#6366f1]/40 text-[#6366f1] hover:bg-[#6366f1]/10 gap-2"
                  onClick={() => setShowCustomForm(true)}
                >
                  <Plus className="h-4 w-4" />
                  Can&apos;t find your food? Add custom
                </Button>
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </main>

      {/* ====== ADD FOOD SHEET ====== */}
      <Sheet open={addSheetOpen} onOpenChange={setAddSheetOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl max-h-[85vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="text-lg">{addFoodItem?.name}</SheetTitle>
            <SheetDescription>
              {addFoodItem?.caloriesPer100g} cal per {addFoodItem?.isPer100ml ? '100ml' : '100g'} · {addFoodItem?.category}
            </SheetDescription>
          </SheetHeader>

          <div className="px-4 py-4 space-y-4">
            {/* Quantity & Unit */}
            <div className="flex gap-3">
              <div className="flex-1">
                <Label className="text-xs text-muted-foreground mb-1.5 block">Quantity</Label>
                <Input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                  className="h-11 rounded-xl text-center text-lg font-semibold"
                />
              </div>
              <div className="w-28">
                <Label className="text-xs text-muted-foreground mb-1.5 block">Unit</Label>
                <Select value={unit} onValueChange={(v) => setUnit(v as Unit)}>
                  <SelectTrigger className="h-11 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="g">grams</SelectItem>
                    <SelectItem value="ml">ml</SelectItem>
                    <SelectItem value="pieces">pieces</SelectItem>
                    <SelectItem value="cups">cups</SelectItem>
                    <SelectItem value="tbsp">tbsp</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Quick quantity buttons */}
            <div className="flex gap-2 flex-wrap">
              {[50, 100, 150, 200, 250].map((q) => (
                <Button
                  key={q}
                  variant="outline"
                  size="sm"
                  className={`rounded-full text-xs ${quantity === q ? 'border-[#6366f1] text-[#6366f1] bg-[#6366f1]/10' : ''}`}
                  onClick={() => setQuantity(q)}
                >
                  {q}{unit === 'g' || unit === 'ml' ? unit : 'g'}
                </Button>
              ))}
            </div>

            {/* Live Nutrient Preview */}
            <Card className="border-[#6366f1]/20 bg-[#6366f1]/5">
              <CardContent className="p-4">
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div>
                    <div className="text-2xl font-bold text-[#6366f1]">{liveNutrients.calories}</div>
                    <div className="text-[10px] text-muted-foreground">Calories</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold">{liveNutrients.protein}g</div>
                    <div className="text-[10px] text-muted-foreground">Protein</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold">{liveNutrients.carbs}g</div>
                    <div className="text-[10px] text-muted-foreground">Carbs</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold">{liveNutrients.fat}g</div>
                    <div className="text-[10px] text-muted-foreground">Fat</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Health Warnings */}
            {activeWarnings.length > 0 && (
              <div className="space-y-1.5">
                {activeWarnings.map((w, i) => (
                  <div key={i} className="flex items-center gap-2 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 text-xs font-medium">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    {w}
                  </div>
                ))}
              </div>
            )}

            {/* Favorite Toggle */}
            {addFoodItem && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full gap-2"
                onClick={() => toggleFavoriteFood(addFoodItem.id)}
              >
                {favoriteFoods.includes(addFoodItem.id) ? (
                  <>
                    <Star className="h-4 w-4 fill-[#6366f1] text-[#6366f1]" />
                    Remove from favorites
                  </>
                ) : (
                  <>
                    <StarOff className="h-4 w-4" />
                    Add to favorites
                  </>
                )}
              </Button>
            )}
          </div>

          <SheetFooter className="px-4 pb-6">
            <Button
              className="w-full h-12 rounded-xl bg-[#6366f1] hover:bg-[#6366f1]/90 text-white font-semibold text-base"
              onClick={handleAddFood}
            >
              <Plus className="h-5 w-5 mr-1" />
              Add to {activeMeal}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* ====== CUSTOM FOOD DIALOG ====== */}
      <Dialog open={showCustomForm} onOpenChange={setShowCustomForm}>
        <DialogContent className="rounded-2xl max-w-[calc(100%-2rem)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Custom Food</DialogTitle>
            <DialogDescription>Enter nutritional info per 100g</DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div>
              <Label className="text-xs mb-1 block">Food Name</Label>
              <Input
                placeholder="e.g. Homemade dal"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs mb-1 block">Calories /100g</Label>
                <Input
                  type="number"
                  placeholder="0"
                  value={customCal}
                  onChange={(e) => setCustomCal(e.target.value)}
                  className="rounded-xl"
                />
              </div>
              <div>
                <Label className="text-xs mb-1 block">Protein /100g</Label>
                <Input
                  type="number"
                  placeholder="0"
                  value={customProtein}
                  onChange={(e) => setCustomProtein(e.target.value)}
                  className="rounded-xl"
                />
              </div>
              <div>
                <Label className="text-xs mb-1 block">Carbs /100g</Label>
                <Input
                  type="number"
                  placeholder="0"
                  value={customCarbs}
                  onChange={(e) => setCustomCarbs(e.target.value)}
                  className="rounded-xl"
                />
              </div>
              <div>
                <Label className="text-xs mb-1 block">Fat /100g</Label>
                <Input
                  type="number"
                  placeholder="0"
                  value={customFat}
                  onChange={(e) => setCustomFat(e.target.value)}
                  className="rounded-xl"
                />
              </div>
            </div>

            {/* AI Estimate Button */}
            <Button
              variant="outline"
              className="w-full gap-2 border-dashed border-[#6366f1]/40 text-[#6366f1] hover:bg-[#6366f1]/10 rounded-xl"
              disabled={aiEstimating || !customName.trim()}
              onClick={async () => {
                if (!customName.trim()) {
                  toast.error('Please enter a food name first');
                  return;
                }
                setAiEstimating(true);
                try {
                  const res = await fetch('/api/ai/glm', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      messages: [
                        {
                          role: 'user',
                          content: `Estimate nutritional values per 100g for this food: ${customName}. Respond ONLY with JSON: {"caloriesPer100g":0,"proteinPer100g":0,"carbsPer100g":0,"fatPer100g":0}`,
                        },
                      ],
                    }),
                  });
                  const data = await res.json();
                  if (!data.success) {
                    toast.error(data.error || 'AI estimation failed');
                    return;
                  }
                  const content = data?.response || '';
                  const match = content.match(/\{[\s\S]*?\}/);
                  if (match) {
                    const parsed = JSON.parse(match[0]);
                    const cal = parsed.caloriesPer100g || parsed.calories || 0;
                    const pro = parsed.proteinPer100g || parsed.protein || 0;
                    const carb = parsed.carbsPer100g || parsed.carbs || 0;
                    const f = parsed.fatPer100g || parsed.fat || 0;
                    if (cal > 0) {
                      setCustomCal(String(Math.round(cal)));
                      setCustomProtein(String(Math.round(pro * 10) / 10));
                      setCustomCarbs(String(Math.round(carb * 10) / 10));
                      setCustomFat(String(Math.round(f * 10) / 10));
                      toast.success(`AI estimated nutrition values! (via ${data.provider || 'AI'})`);
                    } else {
                      toast.error('AI could not estimate calories for this food');
                    }
                  } else {
                    toast.error('Could not parse AI response');
                  }
                } catch {
                  toast.error('Failed to get AI estimate. Check your connection.');
                } finally {
                  setAiEstimating(false);
                }
              }}
            >
              {aiEstimating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {aiEstimating ? 'Estimating...' : 'Ask AI to Estimate'}
            </Button>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => setShowCustomForm(false)}
            >
              Cancel
            </Button>
            <Button
              className="rounded-xl bg-[#6366f1] hover:bg-[#6366f1]/90 text-white"
              onClick={handleAddCustomFood}
              disabled={!customName.trim() || !customCal}
            >
              Add Food
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ====== BARCODE SCANNER DIALOG ====== */}
      <Dialog open={barcodeDialogOpen} onOpenChange={setBarcodeDialogOpen}>
        <DialogContent className="rounded-2xl max-w-[calc(100%-2rem)] sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ScanBarcode className="h-5 w-5 text-[#6366f1]" />
              Scan Barcode
            </DialogTitle>
            <DialogDescription>Scan or enter barcode to find nutrition info</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="flex gap-2">
              <Input
                placeholder="Enter barcode number..."
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleBarcodeLookup(); }}
                className="h-11 rounded-xl"
              />
              <Button
                variant="outline"
                className="h-11 rounded-xl gap-1.5 shrink-0 border-[#6366f1]/40 text-[#6366f1] hover:bg-[#6366f1]/10"
                onClick={handleStartBarcodeCamera}
                disabled={barcodeScanning}
              >
                <Camera className="h-4 w-4" />
                Use Camera
              </Button>
            </div>

            <Button
              className="w-full h-11 rounded-xl text-white font-semibold"
              style={{ backgroundColor: '#6366f1' }}
              onClick={handleBarcodeLookup}
              disabled={barcodeScanning || !barcodeInput.trim()}
            >
              {barcodeScanning ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Searching...
                </>
              ) : (
                <>
                  <ScanBarcode className="h-4 w-4 mr-2" />
                  Search
                </>
              )}
            </Button>

            {barcodeScanning && (
              <div className="flex flex-col items-center justify-center py-6 gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-[#6366f1]" />
                <p className="text-sm text-muted-foreground">Looking up barcode...</p>
              </div>
            )}

            {barcodeError && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 text-sm">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {barcodeError}
              </div>
            )}

            {barcodeResult && (
              <Card className="border-[#6366f1]/20">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    {barcodeResult.imageUrl && (
                      <img
                        src={barcodeResult.imageUrl}
                        alt={barcodeResult.name}
                        className="w-16 h-16 rounded-lg object-cover border"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm truncate">{barcodeResult.name}</div>
                      {barcodeResult.brand && (
                        <div className="text-xs text-muted-foreground">{barcodeResult.brand}</div>
                      )}
                      <div className="flex items-center gap-1.5 mt-1">
                        <Package className="h-3 w-3 text-muted-foreground" />
                        <span className="text-[10px] text-muted-foreground font-mono">{barcodeResult.barcode}</span>
                      </div>
                    </div>
                  </div>

                  <Separator />

                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div>
                      <div className="text-lg font-bold text-[#6366f1]">{barcodeResult.caloriesPer100g}</div>
                      <div className="text-[10px] text-muted-foreground">Cal/100g</div>
                    </div>
                    <div>
                      <div className="text-lg font-bold">{barcodeResult.proteinPer100g}g</div>
                      <div className="text-[10px] text-muted-foreground">Protein</div>
                    </div>
                    <div>
                      <div className="text-lg font-bold">{barcodeResult.carbsPer100g}g</div>
                      <div className="text-[10px] text-muted-foreground">Carbs</div>
                    </div>
                    <div>
                      <div className="text-lg font-bold">{barcodeResult.fatPer100g}g</div>
                      <div className="text-[10px] text-muted-foreground">Fat</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2 rounded-lg bg-muted/50">
                      <div className="text-sm font-bold">{barcodeResult.fiberPer100g}g</div>
                      <div className="text-[10px] text-muted-foreground">Fiber</div>
                    </div>
                    <div className="p-2 rounded-lg bg-muted/50">
                      <div className="text-sm font-bold">{barcodeResult.sugarPer100g}g</div>
                      <div className="text-[10px] text-muted-foreground">Sugar</div>
                    </div>
                    <div className="p-2 rounded-lg bg-muted/50">
                      <div className="text-sm font-bold">{barcodeResult.sodiumPer100g}mg</div>
                      <div className="text-[10px] text-muted-foreground">Sodium</div>
                    </div>
                  </div>

                  {/* Calorie source badge */}
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="secondary"
                      className={`text-[10px] gap-1 ${
                        barcodeResult.source?.includes('AI')
                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400'
                          : 'bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-400'
                      }`}
                    >
                      <Package className="h-3 w-3" />
                      {barcodeResult.source?.includes('AI') ? 'AI Estimated' : 'Open Food Facts'}
                    </Badge>
                    {barcodeResult.caloriesPer100g === 0 && (
                      <Badge variant="secondary" className="text-[10px] gap-1 bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400">
                        <AlertTriangle className="h-3 w-3" />
                        No calorie data
                      </Badge>
                    )}
                  </div>

                  {/* Serving quantity input */}
                  {barcodeResult.servingQuantity && (
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-muted-foreground">Servings:</span>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 w-7 p-0 rounded-lg"
                          onClick={() => setBarcodeServingQty(Math.max(0.5, barcodeServingQty - 0.5))}
                        >
                          −
                        </Button>
                        <span className="text-sm font-medium min-w-[40px] text-center">{barcodeServingQty}×</span>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 w-7 p-0 rounded-lg"
                          onClick={() => setBarcodeServingQty(barcodeServingQty + 0.5)}
                        >
                          +
                        </Button>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        ({barcodeServingQty} × {barcodeResult.servingQuantity})
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between">
                    <div className="text-xs text-muted-foreground">
                      Total: <span className="font-bold text-[#6366f1]">{Math.round(barcodeResult.caloriesPer100g * (parseFloat(barcodeResult.servingQuantity?.match(/[\d.]+/)?.[0] || '100') || 100) * barcodeServingQty / 100)}</span> cal
                    </div>
                    <Button
                      className="h-9 rounded-xl text-white font-semibold"
                      style={{ backgroundColor: '#6366f1' }}
                      onClick={handleAddBarcodeFood}
                      disabled={barcodeResult.caloriesPer100g === 0}
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Add to Meal
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => setBarcodeDialogOpen(false)}
            >
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ====== FOOD PHOTO DIALOG ====== */}
      <Dialog open={photoDialogOpen} onOpenChange={setPhotoDialogOpen}>
        <DialogContent className="rounded-2xl max-w-[calc(100%-2rem)] sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Camera className="h-5 w-5 text-[#6366f1]" />
              Food Photo Analysis
            </DialogTitle>
            <DialogDescription>AI will identify the food and estimate calories</DialogDescription>
          </DialogHeader>

          <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-900/60 px-3 py-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              {remainingPhotoScans()} of {PHOTO_DAILY_LIMIT} photo scans left today
            </span>
            <span className="font-medium text-slate-700 dark:text-slate-300">Free daily limit</span>
          </div>

          <div className="space-y-4 py-2">
            {photoPreview && (
              <div className="relative rounded-xl overflow-hidden">
                <img
                  src={photoPreview}
                  alt="Food photo"
                  className="w-full max-h-48 object-cover rounded-xl"
                />
              </div>
            )}

            {photoAnalyzing && (
              <div className="flex flex-col items-center justify-center py-8 gap-3">
                <Loader2 className="h-10 w-10 animate-spin text-[#6366f1]" />
                <p className="text-sm font-medium text-muted-foreground">Step 1: Detecting food item...</p>
                <p className="text-xs text-muted-foreground">Step 2: Estimating calories &amp; nutrition</p>
              </div>
            )}

            {photoError && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 text-sm">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{photoError}</span>
              </div>
            )}

            {/* Fallback: Describe your food — shown when analysis fails or as alternative */}
            {!photoResult && !photoAnalyzing && (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                  <p className="text-xs text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" />
                    {photoError
                      ? 'Photo analysis failed. Describe your food and we\'ll estimate the calories using AI.'
                      : 'You can also describe your food to get an AI calorie estimate.'}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Input
                    placeholder="e.g. Chicken biryani, Masala dosa, Pizza..."
                    value={photoFallbackName}
                    onChange={(e) => setPhotoFallbackName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleEstimateFromName(); }}
                    className="h-10 rounded-xl"
                  />
                  <Button
                    onClick={handleEstimateFromName}
                    disabled={!photoFallbackName.trim() || photoEstimating}
                    className="h-10 rounded-xl shrink-0 text-white"
                    style={{ backgroundColor: '#6366f1' }}
                  >
                    {photoEstimating ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4 mr-1" />
                    )}
                    {photoEstimating ? 'Estimating...' : 'Estimate'}
                  </Button>
                </div>
              </div>
            )}

            {photoResult && (
              <Card className="border-[#6366f1]/20 overflow-hidden">
                {/* Food name and confidence header */}
                <div className="p-4 pb-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-base">{photoResult.name}</div>
                      {photoResult.description && (
                        <div className="text-xs text-muted-foreground mt-0.5">{photoResult.description}</div>
                      )}
                    </div>
                    <Badge
                      className={`text-[10px] shrink-0 border-0 ${
                        photoResult.confidence === 'high'
                          ? 'bg-pink-100 text-pink-700 dark:bg-pink-950/50 dark:text-pink-400'
                          : photoResult.confidence === 'medium'
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400'
                            : 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400'
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3 mr-0.5" />
                      {photoResult.confidence} confidence
                    </Badge>
                  </div>

                  {photoResult.provider && (
                    <div className="text-[10px] text-muted-foreground flex items-center gap-1">
                      <Sparkles className="h-3 w-3" />
                      Analyzed via {photoResult.provider.includes('gemini') ? 'Gemini Vision' : photoResult.provider === 'vlm+glm' ? 'VLM + GLM AI' : photoResult.provider === 'vlm' ? 'VLM AI' : photoResult.provider.includes('glm') ? 'GLM AI' : 'Groq AI'}
                      {photoResult.estimatedServingSize && (
                        <> · Serving: {photoResult.estimatedServingSize}</>
                      )}
                    </div>
                  )}
                </div>

                <Separator />

                {/* Calories per 100g — prominent display */}
                <div className="p-4 flex items-center justify-center gap-3 bg-[#6366f1]/5">
                  <Flame className="h-6 w-6 text-[#6366f1]" />
                  <div>
                    <div className="text-2xl font-bold text-[#6366f1]">{photoResult.caloriesPer100g}</div>
                    <div className="text-[10px] text-muted-foreground -mt-0.5">calories per 100g</div>
                  </div>
                </div>

                <Separator />

                {/* Macros row */}
                <CardContent className="p-4 space-y-3">
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/30">
                      <div className="text-lg font-bold text-blue-700 dark:text-blue-400">{photoResult.proteinPer100g}g</div>
                      <div className="text-[10px] text-muted-foreground">Protein</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30">
                      <div className="text-lg font-bold text-amber-700 dark:text-amber-400">{photoResult.carbsPer100g}g</div>
                      <div className="text-[10px] text-muted-foreground">Carbs</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30">
                      <div className="text-lg font-bold text-rose-700 dark:text-rose-400">{photoResult.fatPer100g}g</div>
                      <div className="text-[10px] text-muted-foreground">Fat</div>
                    </div>
                  </div>

                  {/* Secondary nutrients */}
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2 rounded-lg bg-muted/50">
                      <div className="text-sm font-bold">{photoResult.fiberPer100g}g</div>
                      <div className="text-[10px] text-muted-foreground">Fiber</div>
                    </div>
                    <div className="p-2 rounded-lg bg-muted/50">
                      <div className="text-sm font-bold">{photoResult.sugarPer100g}g</div>
                      <div className="text-[10px] text-muted-foreground">Sugar</div>
                    </div>
                    <div className="p-2 rounded-lg bg-muted/50">
                      <div className="text-sm font-bold">{photoResult.sodiumPer100g}mg</div>
                      <div className="text-[10px] text-muted-foreground">Sodium</div>
                    </div>
                  </div>

                  {photoResult.totalCalories > 0 && (
                    <div className="flex items-center justify-center gap-2 p-3 rounded-xl bg-[#6366f1]/5 border border-[#6366f1]/20">
                      <Flame className="h-5 w-5 text-[#6366f1]" />
                      <span className="text-lg font-bold text-[#6366f1]">{photoResult.totalCalories}</span>
                      <span className="text-sm text-muted-foreground">total calories estimated</span>
                    </div>
                  )}

                  {photoResult.ingredients && photoResult.ingredients.length > 0 && (
                    <div>
                      <div className="text-xs font-medium text-muted-foreground mb-1.5">Detected Ingredients</div>
                      <div className="flex flex-wrap gap-1.5">
                        {photoResult.ingredients.map((ingredient, i) => (
                          <Badge key={i} variant="secondary" className="text-[10px]">
                            {ingredient}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {photoResult.healthNotes && (
                    <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 text-xs">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      {photoResult.healthNotes}
                    </div>
                  )}

                  {photoResult.isIndianFood && (
                    <Badge className="bg-orange-100 text-orange-700 dark:bg-orange-950/50 dark:text-orange-400 text-xs gap-1">
                      <Sparkles className="h-3 w-3" />
                      Indian Cuisine Detected
                    </Badge>
                  )}

                  <Button
                    className="w-full h-12 rounded-xl text-white font-semibold text-base"
                    style={{ backgroundColor: '#6366f1' }}
                    onClick={handleAddPhotoFood}
                  >
                    <Plus className="h-5 w-5 mr-2" />
                    Log this food
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => setPhotoDialogOpen(false)}
            >
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
