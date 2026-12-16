'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { toast } from 'sonner';
import { useAppStore, getTodayDate } from '@/stores/app-store';
import { foodDatabase, foodCategories } from '@/lib/food-database';
import type { FoodItem, FoodLogEntry, CustomFood } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import {
  Search,
  ArrowLeft,
  Plus,
  X,
  Star,
  StarOff,
  Sparkles,
  Loader2,
  AlertTriangle,
  Flame,
  Beef,
  Wheat,
  Droplets,
  ArrowUpDown,
  GitCompare,
  TrendingUp,
} from 'lucide-react';

// ---------------------------------------------------------------------------
// Unit helpers
// ---------------------------------------------------------------------------

type Unit = 'g' | 'ml' | 'pieces' | 'cups' | 'tbsp';

function getGramsEquivalent(quantity: number, unit: Unit, food: FoodItem): number {
  switch (unit) {
    case 'g': return quantity;
    case 'ml': return quantity;
    case 'pieces': return quantity * 150;
    case 'cups': return quantity * 240;
    case 'tbsp': return quantity * 15;
    default: return quantity;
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

// Color coding by calorie density
function getCalorieColor(cal: number): { bg: string; text: string; border: string } {
  if (cal < 100) return { bg: 'bg-rose-50 dark:bg-rose-950/30', text: 'text-rose-700 dark:text-rose-400', border: 'border-rose-200 dark:border-rose-800' };
  if (cal <= 300) return { bg: 'bg-amber-50 dark:bg-amber-950/30', text: 'text-amber-700 dark:text-amber-400', border: 'border-amber-200 dark:border-amber-800' };
  return { bg: 'bg-red-50 dark:bg-red-950/30', text: 'text-red-700 dark:text-red-400', border: 'border-red-200 dark:border-red-800' };
}

function getCalorieBadge(cal: number): { label: string; variant: 'default' | 'secondary' | 'destructive' } {
  if (cal < 100) return { label: 'Low cal', variant: 'secondary' };
  if (cal <= 300) return { label: 'Medium', variant: 'default' };
  return { label: 'High cal', variant: 'destructive' };
}

// Sort types
type SortOption = 'name-asc' | 'cal-low' | 'cal-high' | 'protein-high';

// Popular Indian food searches
const POPULAR_SEARCHES = [
  'Roti', 'Rice', 'Dal', 'Idli', 'Dosa', 'Sambar', 'Biryani',
  'Paneer', 'Chicken', 'Chapati', 'Poha', 'Upma', 'Paratha',
  'Curry', 'Naan', 'Raita', 'Chutney', 'Samosa', 'Vada',
];

// Category icons
const categoryIcons: Record<string, string> = {
  'Grains & Carbs': '🌾',
  'Proteins': '🥩',
  'Vegetables': '🥬',
  'Fruits': '🍎',
  'Dairy': '🥛',
  'Snacks & Street Food': '🍿',
  'Sweets & Desserts': '🍰',
  'Drinks': '🥤',
  'Nuts, Seeds & Oils': '🥜',
  'Condiments & Spices': '🧂',
  'Indian Meals & Curries': '🍛',
  'South Indian Specials': '🥘',
  'Chutneys & Pickles': '🫙',
  'Custom': '✨',
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function FoodDatabasePage() {
  const { customFoods, favoriteFoods, healthConditions, addFoodLog, toggleFavoriteFood, addCustomFood, navigateTo, apiKeys, dailyGoals } = useAppStore();

  // ---- State ----
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [detailFood, setDetailFood] = useState<FoodItem | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [quantity, setQuantity] = useState(100);
  const [unit, setUnit] = useState<Unit>('g');
  const [selectedMeal, setSelectedMeal] = useState<'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks'>('Lunch');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [sortOption, setSortOption] = useState<SortOption>('name-asc');
  const [compareFoods, setCompareFoods] = useState<FoodItem[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  // Custom food form
  const [customName, setCustomName] = useState('');
  const [customCal, setCustomCal] = useState('');
  const [customProtein, setCustomProtein] = useState('');
  const [customCarbs, setCustomCarbs] = useState('');
  const [customFat, setCustomFat] = useState('');
  const [aiEstimating, setAiEstimating] = useState(false);

  // ---- Derived ----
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

  // Category counts
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    allFoods.forEach((f) => {
      counts[f.category] = (counts[f.category] || 0) + 1;
    });
    return counts;
  }, [allFoods]);

  const filteredFoods = useMemo(() => {
    let foods = allFoods;
    if (selectedCategory) {
      foods = foods.filter((f) => f.category === selectedCategory);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      foods = foods.filter((f) => f.name.toLowerCase().includes(q));
    }
    // Sort
    switch (sortOption) {
      case 'name-asc':
        foods = [...foods].sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'cal-low':
        foods = [...foods].sort((a, b) => a.caloriesPer100g - b.caloriesPer100g);
        break;
      case 'cal-high':
        foods = [...foods].sort((a, b) => b.caloriesPer100g - a.caloriesPer100g);
        break;
      case 'protein-high':
        foods = [...foods].sort((a, b) => b.proteinPer100g - a.proteinPer100g);
        break;
    }
    return foods;
  }, [allFoods, searchQuery, selectedCategory, sortOption]);

  // Group by category
  const groupedFoods = useMemo(() => {
    const groups: Record<string, FoodItem[]> = {};
    filteredFoods.forEach((f) => {
      if (!groups[f.category]) groups[f.category] = [];
      groups[f.category].push(f);
    });
    return groups;
  }, [filteredFoods]);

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
  const openDetail = useCallback((food: FoodItem) => {
    setDetailFood(food);
    setQuantity(food.isPer100ml ? 250 : 100);
    setUnit(food.isPer100ml ? 'ml' : 'g');
    setDetailOpen(true);
  }, []);

  const handleQuickAdd = useCallback(() => {
    if (!detailFood) return;
    const nutrients = calcNutrients(detailFood, quantity, unit);
    const entry: FoodLogEntry = {
      id: crypto.randomUUID?.() ?? Date.now().toString(36),
      date: getTodayDate(),
      meal: selectedMeal,
      foodId: detailFood.id,
      foodName: detailFood.name,
      quantity,
      unit,
      calories: nutrients.calories,
      protein: nutrients.protein,
      carbs: nutrients.carbs,
      fat: nutrients.fat,
      timestamp: new Date().toISOString(),
    };
    addFoodLog(entry);
    setDetailOpen(false);
    setDetailFood(null);
  }, [detailFood, quantity, unit, selectedMeal, addFoodLog]);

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
  }, [customName, customCal, customProtein, customCarbs, customFat, addCustomFood]);

  // Compare handler
  const toggleCompare = useCallback((food: FoodItem) => {
    setCompareFoods((prev) => {
      if (prev.find((f) => f.id === food.id)) {
        return prev.filter((f) => f.id !== food.id);
      }
      if (prev.length >= 2) return prev;
      return [...prev, food];
    });
  }, []);

  // ---- Live nutrients for detail sheet ----
  const liveNutrients = useMemo(() => {
    if (!detailFood) return { calories: 0, protein: 0, carbs: 0, fat: 0 };
    return calcNutrients(detailFood, quantity, unit);
  }, [detailFood, quantity, unit]);

  const detailWarnings = useMemo(
    () => (detailFood ? getHealthWarnings(detailFood) : []),
    [detailFood, getHealthWarnings]
  );

  const calorieGoal = dailyGoals?.calorieGoal || 2000;

  // ---- Food item card renderer ----
  const renderFoodCard = (food: FoodItem) => {
    const calColor = getCalorieColor(food.caloriesPer100g);
    const calBadge = getCalorieBadge(food.caloriesPer100g);
    const warnings = getHealthWarnings(food);
    const isFav = favoriteFoods.includes(food.id);
    const isCompareSelected = compareFoods.some((f) => f.id === food.id);

    return (
      <Card
        key={food.id}
        className={`cursor-pointer hover:shadow-md transition-all ${calColor.border} ${calColor.bg} ${isCompareSelected ? 'ring-2 ring-[#6366f1]' : ''}`}
        onClick={() => openDetail(food)}
      >
        <CardContent className="p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold truncate">{food.name}</span>
                {isFav && (
                  <Star className="h-3 w-3 fill-[#6366f1] text-[#6366f1] shrink-0" />
                )}
              </div>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <span className={`text-sm font-bold ${calColor.text}`}>
                  {food.caloriesPer100g} cal{food.isPer100ml ? '/100ml' : '/100g'}
                </span>
                <div className="flex gap-1.5 text-[10px] text-muted-foreground">
                  <span className="flex items-center gap-0.5"><Beef className="h-2.5 w-2.5" /> {food.proteinPer100g}g</span>
                  <span className="flex items-center gap-0.5"><Wheat className="h-2.5 w-2.5" /> {food.carbsPer100g}g</span>
                  <span className="flex items-center gap-0.5"><Droplets className="h-2.5 w-2.5" /> {food.fatPer100g}g</span>
                </div>
              </div>
            </div>
            <div className="flex flex-col items-end gap-1 shrink-0">
              <Badge
                variant={calBadge.variant === 'destructive' ? 'destructive' : 'secondary'}
                className={`text-[9px] h-5 ${calBadge.variant === 'default' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-0' : ''}`}
              >
                {calBadge.label}
              </Badge>
              {food.healthWarnings && food.healthWarnings.length > 0 && (
                <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
              )}
              {warnings.length > 0 && (
                <div className="flex flex-col gap-0.5 items-end">
                  {warnings.map((w, i) => (
                    <span key={i} className="text-[9px] text-red-500 font-medium leading-tight">{w}</span>
                  ))}
                </div>
              )}
            </div>
          </div>
          {/* Compare checkbox */}
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-muted/50">
            <button
              className={`text-[10px] flex items-center gap-1 px-1.5 py-0.5 rounded-full transition-colors ${
                isCompareSelected
                  ? 'bg-[#6366f1]/10 text-[#6366f1]'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
              }`}
              onClick={(e) => {
                e.stopPropagation();
                toggleCompare(food);
              }}
            >
              <GitCompare className="h-3 w-3" />
              {isCompareSelected ? 'Selected' : 'Compare'}
            </button>
            <button
              className="text-muted-foreground hover:text-[#6366f1]"
              onClick={(e) => {
                e.stopPropagation();
                toggleFavoriteFood(food.id);
              }}
            >
              <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-[#6366f1] text-[#6366f1]' : ''}`} />
            </button>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="flex flex-col min-h-screen bg-background">
      {/* ====== HEADER ====== */}
      <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigateTo('dashboard')} className="h-9 w-9 shrink-0">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-xl font-bold">Food Database</h1>
          <Badge variant="secondary" className="ml-auto text-[10px]">
            {allFoods.length} foods
          </Badge>
        </div>

        {/* Search */}
        <div className="relative mt-2">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search 337+ foods..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 pr-9 h-10 rounded-xl bg-muted/50 border-0 focus-visible:ring-1 focus-visible:ring-[#6366f1]"
          />
          {searchQuery && (
            <button
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              onClick={() => setSearchQuery('')}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Sort & Compare controls */}
        <div className="flex items-center gap-2 mt-2">
          <Select value={sortOption} onValueChange={(v) => setSortOption(v as SortOption)}>
            <SelectTrigger className="h-8 w-auto text-xs rounded-lg border-muted bg-muted/30">
              <ArrowUpDown className="h-3 w-3 mr-1" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="name-asc">Name A-Z</SelectItem>
              <SelectItem value="cal-low">Calories (Low→High)</SelectItem>
              <SelectItem value="cal-high">Calories (High→Low)</SelectItem>
              <SelectItem value="protein-high">Protein (High→Low)</SelectItem>
            </SelectContent>
          </Select>
          {compareFoods.length === 2 && (
            <Button
              size="sm"
              className="h-8 text-xs gap-1 bg-[#6366f1] hover:bg-[#6366f1]/90 text-white rounded-lg"
              onClick={() => setCompareOpen(true)}
            >
              <GitCompare className="h-3 w-3" />
              Compare ({compareFoods.length})
            </Button>
          )}
          {compareFoods.length > 0 && compareFoods.length < 2 && (
            <Badge variant="secondary" className="text-[10px] h-6">
              {compareFoods.length}/2 selected to compare
            </Badge>
          )}
        </div>
      </header>

      {/* ====== Popular Searches ====== */}
      {!searchQuery && !selectedCategory && (
        <div className="px-4 pt-3 pb-1">
          <h3 className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1">
            <TrendingUp className="h-3 w-3" />
            Popular Searches
          </h3>
          <div className="flex gap-1.5 flex-wrap">
            {POPULAR_SEARCHES.map((term) => (
              <button
                key={term}
                className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-muted/50 text-muted-foreground hover:bg-[#6366f1]/10 hover:text-[#6366f1] transition-colors"
                onClick={() => setSearchQuery(term)}
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ====== Category Filter Chips with counts ====== */}
      <div className="px-4 pt-3 pb-1">
        <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
          <button
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
              selectedCategory === null
                ? 'bg-[#6366f1] text-white'
                : 'bg-muted text-muted-foreground hover:bg-muted/80'
            }`}
            onClick={() => setSelectedCategory(null)}
          >
            All ({allFoods.length})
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
              {categoryIcons[cat] || '📦'} {cat} ({categoryCounts[cat] || 0})
            </button>
          ))}
        </div>
      </div>

      {/* ====== Food List ====== */}
      <main className="flex-1 overflow-y-auto px-4 pt-3 pb-24">
        {filteredFoods.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <div className="text-4xl mb-3">🔍</div>
            <p className="text-sm font-medium">No foods found</p>
            <p className="text-xs mt-1">Try a different search or category</p>
          </div>
        ) : (
          Object.entries(groupedFoods).map(([category, foods]) => (
            <div key={category} className="mb-5">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-base">{categoryIcons[category] || '📦'}</span>
                <h3 className="text-sm font-bold text-foreground">{category}</h3>
                <Badge variant="secondary" className="text-[10px] h-5">{foods.length}</Badge>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {foods.map((food) => renderFoodCard(food))}
              </div>
            </div>
          ))
        )}
      </main>

      {/* ---- Custom Foods Section + Add Button (sticky bottom) ---- */}
      <div className="fixed bottom-0 left-0 right-0 z-20 bg-background/95 backdrop-blur-sm border-t px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs text-muted-foreground whitespace-nowrap">
              {customFoods.length} custom food{customFoods.length !== 1 ? 's' : ''}
            </span>
            {compareFoods.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 text-[10px] text-muted-foreground"
                onClick={() => setCompareFoods([])}
              >
                Clear compare ({compareFoods.length})
              </Button>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 gap-1.5 border-[#6366f1]/40 text-[#6366f1] hover:bg-[#6366f1]/10 rounded-xl"
            onClick={() => setShowCustomForm(true)}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Custom Food
          </Button>
        </div>
      </div>

      {/* ====== FOOD DETAIL SHEET ====== */}
      <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl max-h-[85vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="text-lg">{detailFood?.name}</SheetTitle>
            <SheetDescription>
              {detailFood?.category} · {detailFood?.isPer100ml ? 'Per 100ml' : 'Per 100g'}
            </SheetDescription>
          </SheetHeader>

          <div className="px-4 py-4 space-y-4">
            {/* Full nutritional info per 100g */}
            <Card className="border-[#6366f1]/20">
              <CardContent className="p-4">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase mb-3">Nutrition per {detailFood?.isPer100ml ? '100ml' : '100g'}</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center gap-2">
                    <Flame className="h-4 w-4 text-[#6366f1]" />
                    <div>
                      <div className="text-lg font-bold text-[#6366f1]">{detailFood?.caloriesPer100g}</div>
                      <div className="text-[10px] text-muted-foreground">Calories</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Beef className="h-4 w-4 text-blue-500" />
                    <div>
                      <div className="text-lg font-bold">{detailFood?.proteinPer100g}g</div>
                      <div className="text-[10px] text-muted-foreground">Protein</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Wheat className="h-4 w-4 text-amber-500" />
                    <div>
                      <div className="text-lg font-bold">{detailFood?.carbsPer100g}g</div>
                      <div className="text-[10px] text-muted-foreground">Carbs</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Droplets className="h-4 w-4 text-rose-500" />
                    <div>
                      <div className="text-lg font-bold">{detailFood?.fatPer100g}g</div>
                      <div className="text-[10px] text-muted-foreground">Fat</div>
                    </div>
                  </div>
                </div>

                {/* Macro ratio bar */}
                {detailFood && (
                  <div className="mt-3">
                    <div className="flex h-2 rounded-full overflow-hidden">
                      {(() => {
                        const p = detailFood.proteinPer100g * 4;
                        const c = detailFood.carbsPer100g * 4;
                        const f = detailFood.fatPer100g * 9;
                        const total = p + c + f || 1;
                        return (
                          <>
                            <div className="bg-blue-500" style={{ width: `${(p / total) * 100}%` }} />
                            <div className="bg-amber-500" style={{ width: `${(c / total) * 100}%` }} />
                            <div className="bg-rose-500" style={{ width: `${(f / total) * 100}%` }} />
                          </>
                        );
                      })()}
                    </div>
                    <div className="flex justify-between mt-1">
                      <span className="text-[9px] text-blue-500">Protein {detailFood.proteinPer100g > 0 ? Math.round((detailFood.proteinPer100g * 4 / ((detailFood.proteinPer100g * 4 + detailFood.carbsPer100g * 4 + detailFood.fatPer100g * 9) || 1)) * 100) : 0}%</span>
                      <span className="text-[9px] text-amber-500">Carbs {detailFood.carbsPer100g > 0 ? Math.round((detailFood.carbsPer100g * 4 / ((detailFood.proteinPer100g * 4 + detailFood.carbsPer100g * 4 + detailFood.fatPer100g * 9) || 1)) * 100) : 0}%</span>
                      <span className="text-[9px] text-rose-500">Fat {detailFood.fatPer100g > 0 ? Math.round((detailFood.fatPer100g * 9 / ((detailFood.proteinPer100g * 4 + detailFood.carbsPer100g * 4 + detailFood.fatPer100g * 9) || 1)) * 100) : 0}%</span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* % of daily calorie goal */}
            {detailFood && calorieGoal > 0 && (
              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/30">
                <div className="text-xs text-muted-foreground">% of daily calorie goal ({calorieGoal})</div>
                <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#6366f1] transition-all"
                    style={{ width: `${Math.min((detailFood.caloriesPer100g / calorieGoal) * 100, 100)}%` }}
                  />
                </div>
                <span className="text-xs font-semibold">{Math.round((detailFood.caloriesPer100g / calorieGoal) * 100)}%</span>
              </div>
            )}

            {/* Health Warnings in highlighted box */}
            {(detailFood?.healthWarnings?.length ?? 0) > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                <h4 className="text-xs font-semibold text-amber-700 dark:text-amber-400 mb-2 flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Health Warnings
                </h4>
                <div className="space-y-1.5">
                  {detailFood?.healthWarnings?.map((w, i) => (
                    <div key={i} className="flex items-center gap-2 text-amber-700 dark:text-amber-400 text-xs font-medium">
                      <span className="w-1 h-1 rounded-full bg-amber-500 shrink-0" />
                      {w}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Personalized Health Warnings */}
            {detailWarnings.length > 0 && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800">
                <h4 className="text-xs font-semibold text-red-700 dark:text-red-400 mb-2 flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Personalized Warnings
                </h4>
                <div className="space-y-1.5">
                  {detailWarnings.map((w, i) => (
                    <div key={i} className="text-red-700 dark:text-red-400 text-xs font-medium">
                      {w}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Favorite Toggle */}
            {detailFood && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full gap-2"
                onClick={() => toggleFavoriteFood(detailFood.id)}
              >
                {favoriteFoods.includes(detailFood.id) ? (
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

            <Separator />

            {/* Quick Add Section */}
            <div>
              <h4 className="text-sm font-semibold mb-3">Quick Add to Meal</h4>
              <div className="flex gap-3 mb-3">
                <div className="w-28">
                  <Label className="text-xs text-muted-foreground mb-1 block">Meal</Label>
                  <Select value={selectedMeal} onValueChange={(v) => setSelectedMeal(v as typeof selectedMeal)}>
                    <SelectTrigger className="h-10 rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Breakfast">🌅 Breakfast</SelectItem>
                      <SelectItem value="Lunch">☀️ Lunch</SelectItem>
                      <SelectItem value="Dinner">🌙 Dinner</SelectItem>
                      <SelectItem value="Snacks">🍎 Snacks</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex-1">
                  <Label className="text-xs text-muted-foreground mb-1 block">Quantity</Label>
                  <Input
                    type="number"
                    min={1}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                    className="h-10 rounded-xl text-center font-semibold"
                  />
                </div>
                <div className="w-24">
                  <Label className="text-xs text-muted-foreground mb-1 block">Unit</Label>
                  <Select value={unit} onValueChange={(v) => setUnit(v as Unit)}>
                    <SelectTrigger className="h-10 rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="g">g</SelectItem>
                      <SelectItem value="ml">ml</SelectItem>
                      <SelectItem value="pieces">pcs</SelectItem>
                      <SelectItem value="cups">cups</SelectItem>
                      <SelectItem value="tbsp">tbsp</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Live Preview */}
              <Card className="border-[#6366f1]/20 bg-[#6366f1]/5">
                <CardContent className="p-3">
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div>
                      <div className="text-xl font-bold text-[#6366f1]">{liveNutrients.calories}</div>
                      <div className="text-[10px] text-muted-foreground">Cal</div>
                    </div>
                    <div>
                      <div className="text-xl font-bold">{liveNutrients.protein}g</div>
                      <div className="text-[10px] text-muted-foreground">Protein</div>
                    </div>
                    <div>
                      <div className="text-xl font-bold">{liveNutrients.carbs}g</div>
                      <div className="text-[10px] text-muted-foreground">Carbs</div>
                    </div>
                    <div>
                      <div className="text-xl font-bold">{liveNutrients.fat}g</div>
                      <div className="text-[10px] text-muted-foreground">Fat</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>

          <SheetFooter className="px-4 pb-6">
            <Button
              className="w-full h-12 rounded-xl bg-[#6366f1] hover:bg-[#6366f1]/90 text-white font-semibold text-base"
              onClick={handleQuickAdd}
            >
              <Plus className="h-5 w-5 mr-1" />
              Add to {selectedMeal}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* ====== COMPARISON DIALOG ====== */}
      <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
        <DialogContent className="rounded-2xl max-w-[calc(100%-2rem)] sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <GitCompare className="h-5 w-5 text-[#6366f1]" />
              Compare Foods
            </DialogTitle>
            <DialogDescription>Side-by-side nutrition comparison</DialogDescription>
          </DialogHeader>

          {compareFoods.length === 2 && (
            <div className="space-y-4">
              {/* Comparison table */}
              <div className="grid grid-cols-3 gap-2 text-sm">
                {/* Header row */}
                <div className="font-semibold text-muted-foreground text-xs">Nutrient</div>
                <div className="font-semibold text-center text-xs truncate">{compareFoods[0].name}</div>
                <div className="font-semibold text-center text-xs truncate">{compareFoods[1].name}</div>

                {/* Calorie row */}
                <div className="text-xs text-muted-foreground flex items-center gap-1">
                  <Flame className="h-3 w-3 text-[#6366f1]" /> Calories
                </div>
                <div className="text-center text-sm font-bold">{compareFoods[0].caloriesPer100g}</div>
                <div className="text-center text-sm font-bold">{compareFoods[1].caloriesPer100g}</div>

                {/* Protein row */}
                <div className="text-xs text-muted-foreground flex items-center gap-1">
                  <Beef className="h-3 w-3 text-blue-500" /> Protein
                </div>
                <div className={`text-center text-sm ${compareFoods[0].proteinPer100g > compareFoods[1].proteinPer100g ? 'font-bold text-blue-500' : ''}`}>
                  {compareFoods[0].proteinPer100g}g
                </div>
                <div className={`text-center text-sm ${compareFoods[1].proteinPer100g > compareFoods[0].proteinPer100g ? 'font-bold text-blue-500' : ''}`}>
                  {compareFoods[1].proteinPer100g}g
                </div>

                {/* Carbs row */}
                <div className="text-xs text-muted-foreground flex items-center gap-1">
                  <Wheat className="h-3 w-3 text-amber-500" /> Carbs
                </div>
                <div className={`text-center text-sm ${compareFoods[0].carbsPer100g > compareFoods[1].carbsPer100g ? 'font-bold text-amber-500' : ''}`}>
                  {compareFoods[0].carbsPer100g}g
                </div>
                <div className={`text-center text-sm ${compareFoods[1].carbsPer100g > compareFoods[0].carbsPer100g ? 'font-bold text-amber-500' : ''}`}>
                  {compareFoods[1].carbsPer100g}g
                </div>

                {/* Fat row */}
                <div className="text-xs text-muted-foreground flex items-center gap-1">
                  <Droplets className="h-3 w-3 text-rose-500" /> Fat
                </div>
                <div className={`text-center text-sm ${compareFoods[0].fatPer100g > compareFoods[1].fatPer100g ? 'font-bold text-rose-500' : ''}`}>
                  {compareFoods[0].fatPer100g}g
                </div>
                <div className={`text-center text-sm ${compareFoods[1].fatPer100g > compareFoods[0].fatPer100g ? 'font-bold text-rose-500' : ''}`}>
                  {compareFoods[1].fatPer100g}g
                </div>

                {/* Category row */}
                <div className="text-xs text-muted-foreground">Category</div>
                <div className="text-center text-[11px]">{compareFoods[0].category}</div>
                <div className="text-center text-[11px]">{compareFoods[1].category}</div>
              </div>

              <Separator />

              {/* Visual comparison bars */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase">Visual Comparison</h4>
                {(() => {
                  const maxCal = Math.max(compareFoods[0].caloriesPer100g, compareFoods[1].caloriesPer100g, 1);
                  return (
                    <div>
                      <div className="text-[10px] text-muted-foreground mb-1">Calories</div>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] w-20 truncate">{compareFoods[0].name}</span>
                          <div className="flex-1 h-3 rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full bg-[#6366f1]" style={{ width: `${(compareFoods[0].caloriesPer100g / maxCal) * 100}%` }} />
                          </div>
                          <span className="text-[10px] font-semibold w-10 text-right">{compareFoods[0].caloriesPer100g}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] w-20 truncate">{compareFoods[1].name}</span>
                          <div className="flex-1 h-3 rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full bg-[#6366f1]/60" style={{ width: `${(compareFoods[1].caloriesPer100g / maxCal) * 100}%` }} />
                          </div>
                          <span className="text-[10px] font-semibold w-10 text-right">{compareFoods[1].caloriesPer100g}</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
                {(() => {
                  const maxProtein = Math.max(compareFoods[0].proteinPer100g, compareFoods[1].proteinPer100g, 1);
                  return (
                    <div>
                      <div className="text-[10px] text-muted-foreground mb-1">Protein</div>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] w-20 truncate">{compareFoods[0].name}</span>
                          <div className="flex-1 h-3 rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full bg-blue-500" style={{ width: `${(compareFoods[0].proteinPer100g / maxProtein) * 100}%` }} />
                          </div>
                          <span className="text-[10px] font-semibold w-10 text-right">{compareFoods[0].proteinPer100g}g</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] w-20 truncate">{compareFoods[1].name}</span>
                          <div className="flex-1 h-3 rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full bg-blue-500/60" style={{ width: `${(compareFoods[1].proteinPer100g / maxProtein) * 100}%` }} />
                          </div>
                          <span className="text-[10px] font-semibold w-10 text-right">{compareFoods[1].proteinPer100g}g</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Quick winner summary */}
              <div className="p-3 rounded-xl bg-[#6366f1]/5 border border-[#6366f1]/20">
                <div className="text-xs font-semibold mb-1">Quick Summary</div>
                <div className="text-[11px] text-muted-foreground space-y-0.5">
                  {compareFoods[0].caloriesPer100g < compareFoods[1].caloriesPer100g && (
                    <div>🟢 <strong>{compareFoods[0].name}</strong> has fewer calories</div>
                  )}
                  {compareFoods[1].caloriesPer100g < compareFoods[0].caloriesPer100g && (
                    <div>🟢 <strong>{compareFoods[1].name}</strong> has fewer calories</div>
                  )}
                  {compareFoods[0].proteinPer100g > compareFoods[1].proteinPer100g && (
                    <div>💪 <strong>{compareFoods[0].name}</strong> has more protein</div>
                  )}
                  {compareFoods[1].proteinPer100g > compareFoods[0].proteinPer100g && (
                    <div>💪 <strong>{compareFoods[1].name}</strong> has more protein</div>
                  )}
                  {compareFoods[0].fatPer100g < compareFoods[1].fatPer100g && (
                    <div>❤️ <strong>{compareFoods[0].name}</strong> has less fat</div>
                  )}
                  {compareFoods[1].fatPer100g < compareFoods[0].fatPer100g && (
                    <div>❤️ <strong>{compareFoods[1].name}</strong> has less fat</div>
                  )}
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => {
                setCompareFoods([]);
                setCompareOpen(false);
              }}
            >
              Clear & Close
            </Button>
            <Button
              className="rounded-xl bg-[#6366f1] hover:bg-[#6366f1]/90 text-white"
              onClick={() => setCompareOpen(false)}
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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

            {/* AI Estimate */}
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
                      toast.success('AI estimated nutrition values!');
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
    </div>
  );
}
