'use client';

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { toast } from 'sonner';
import {
  User,
  Ruler,
  Heart,
  Activity,
  Target,
  Settings,
  ChevronLeft,
  ChevronRight,
  Camera,
  Check,
  Sparkles,
  Droplets,
  Moon,
  Flame,
  Footprints,
  Sun,
  Bell,
  Palette,
  Type,
  Globe,
  Clock,
} from 'lucide-react';
import { useAppStore } from '@/stores/app-store';
import type {
  BodyStats,
  HealthConditions,
  Lifestyle,
  DailyGoals,
  Preferences,
} from '@/lib/types';
import {
  calculateBMR,
  calculateTDEE,
  adjustCalorieGoalForGoal,
  kgToLbs,
  lbsToKg,
  cmToFeetInches,
  feetInchesToCm,
  calculateWaterGoal,
} from '@/lib/health-calculations';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Progress } from '@/components/ui/progress';

const TOTAL_STEPS = 6;

const STEP_META = [
  { icon: User, title: 'Personal Info' },
  { icon: Ruler, title: 'Body Stats' },
  { icon: Heart, title: 'Health Conditions' },
  { icon: Activity, title: 'Lifestyle' },
  { icon: Target, title: 'Daily Goals' },
  { icon: Settings, title: 'Preferences' },
];

const ACTIVITY_LEVELS: { value: Lifestyle['activityLevel']; label: string; desc: string }[] = [
  { value: 'Sedentary', label: 'Sedentary', desc: 'Desk job, little exercise' },
  { value: 'Lightly Active', label: 'Lightly Active', desc: 'Light exercise 1-3 days/week' },
  { value: 'Moderate', label: 'Moderate', desc: 'Exercise 3-5 days/week' },
  { value: 'Very Active', label: 'Very Active', desc: 'Hard exercise 6-7 days/week' },
  { value: 'Athlete', label: 'Athlete', desc: 'Very hard exercise, physical job' },
];

const GOALS: { value: Lifestyle['goal']; label: string }[] = [
  { value: 'Lose Weight', label: 'Lose Weight' },
  { value: 'Maintain', label: 'Maintain' },
  { value: 'Gain Muscle', label: 'Gain Muscle' },
  { value: 'Improve Fitness', label: 'Improve Fitness' },
  { value: 'Manage Health', label: 'Manage Health' },
];

const DIETARY_OPTIONS: Lifestyle['dietaryPreference'][] = [
  'Vegetarian',
  'Vegan',
  'Non-Veg',
  'Eggetarian',
  'Keto',
  'Diabetic-friendly',
  'Low Sodium',
  'Gluten Free',
];

const ALLERGY_OPTIONS = ['Nuts', 'Dairy', 'Gluten', 'Seafood', 'None'] as const;

const HEALTH_CONDITION_LIST: { key: keyof HealthConditions; label: string; desc: string }[] = [
  { key: 'diabetesType1', label: 'Diabetes Type 1', desc: 'Insulin-dependent diabetes' },
  { key: 'diabetesType2', label: 'Diabetes Type 2', desc: 'Non-insulin-dependent diabetes' },
  { key: 'highBloodPressure', label: 'High Blood Pressure', desc: 'Hypertension' },
  { key: 'pcos', label: 'PCOS / PCOD', desc: 'Polycystic ovary syndrome' },
  { key: 'thyroidHypo', label: 'Thyroid (Hypo)', desc: 'Underactive thyroid' },
  { key: 'thyroidHyper', label: 'Thyroid (Hyper)', desc: 'Overactive thyroid' },
  { key: 'highCholesterol', label: 'High Cholesterol', desc: 'Elevated cholesterol levels' },
  { key: 'heartCondition', label: 'Heart Condition', desc: 'Cardiovascular condition' },
];

// ---------------------------------------------------------------------------
// Age <-> date of birth helpers (local date, so the phone time zone is right)
// ---------------------------------------------------------------------------

function localIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dobFromAge(ageYears: number): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - ageYears);
  return localIsoDate(d);
}

function ageFromDob(dob: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!m) return null;
  const today = new Date();
  let years = today.getFullYear() - Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) {
    years -= 1;
  }
  return years >= 1 && years <= 120 ? years : null;
}

// A safe plan: about 0.5 kg a week, and never under a BMI of about 18.
function suggestPlan(
  weightKg: number,
  heightCm: number,
  goal: string
): { targetKg: number; date: string } | null {
  if (!weightKg || weightKg <= 0) return null;

  const bmi = heightCm > 0 ? weightKg / Math.pow(heightCm / 100, 2) : 0;
  const healthyKg = heightCm > 0 ? 22 * Math.pow(heightCm / 100, 2) : weightKg;
  const lowKg = heightCm > 0 ? 18.5 * Math.pow(heightCm / 100, 2) : 0;

  let target = weightKg;
  if (goal === 'Lose Weight') {
    target = bmi > 25 ? Math.max(healthyKg, weightKg * 0.9) : weightKg * 0.95;
  } else if (goal === 'Gain Muscle') {
    target = Math.max(weightKg * 1.05, bmi < 18.5 ? healthyKg : 0);
  } else if (goal === 'Improve Fitness' || goal === 'Manage Health') {
    target = bmi > 25 ? Math.max(healthyKg, weightKg * 0.95) : weightKg;
  }

  if (lowKg > 0) target = Math.max(target, lowKg);
  target = Math.round(target * 2) / 2;

  const weeks = target === weightKg ? 12 : Math.max(4, Math.ceil(Math.abs(target - weightKg) / 0.5));
  const d = new Date();
  d.setDate(d.getDate() + weeks * 7);

  return { targetKg: target, date: localIsoDate(d) };
}

export default function OnboardingPage() {
  const {
    currentUser,
    updateUser,
    bodyStats,
    setBodyStats,
    healthConditions,
    setHealthConditions,
    lifestyle,
    setLifestyle,
    dailyGoals,
    setDailyGoals,
    preferences,
    setPreferences,
    completeOnboarding,
  } = useAppStore();

  const [currentStep, setCurrentStep] = useState(1);
  const [slideDir, setSlideDir] = useState<'left' | 'right' | 'none'>('none');
  const [isAnimating, setIsAnimating] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);

  // Step 1 - Personal Info
  const [name, setName] = useState(currentUser?.name ?? '');
  const [age, setAge] = useState<string>(currentUser?.age ? String(currentUser.age) : '');
  const [dateOfBirth, setDateOfBirth] = useState(currentUser?.dateOfBirth ?? '');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>(currentUser?.gender ?? 'Other');
  const [profilePhoto, setProfilePhoto] = useState<string>(currentUser?.profilePhoto ?? '');

  // Step 2 - Body Stats
  const [heightUnit, setHeightUnit] = useState<'cm' | 'ft'>(bodyStats?.heightUnit ?? 'cm');
  const [heightCm, setHeightCm] = useState<string>(bodyStats?.height ? String(bodyStats.height) : '');
  const [heightFeet, setHeightFeet] = useState<string>(
    bodyStats?.heightFeet ? String(bodyStats.heightFeet) : ''
  );
  const [heightInches, setHeightInches] = useState<string>(
    bodyStats?.heightInches ? String(bodyStats.heightInches) : ''
  );
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lbs'>(bodyStats?.weightUnit ?? 'kg');
  const [currentWeight, setCurrentWeight] = useState<string>(
    bodyStats?.currentWeight ? String(bodyStats.currentWeight) : ''
  );
  const [targetWeight, setTargetWeight] = useState<string>(
    bodyStats?.targetWeight ? String(bodyStats.targetWeight) : ''
  );
  const [targetDate, setTargetDate] = useState(bodyStats?.targetDate ?? '');
  const [bodyType, setBodyType] = useState<BodyStats['bodyType']>(bodyStats?.bodyType ?? 'Mesomorph');

  // Step 3 - Health Conditions
  const [conditions, setConditions] = useState<HealthConditions>(
    healthConditions ?? {
      diabetesType1: false,
      diabetesType2: false,
      highBloodPressure: false,
      pcos: false,
      thyroidHypo: false,
      thyroidHyper: false,
      highCholesterol: false,
      heartCondition: false,
      none: true,
    }
  );

  // Step 4 - Lifestyle
  const [activityLevel, setActivityLevel] = useState<Lifestyle['activityLevel']>(
    lifestyle?.activityLevel ?? 'Moderate'
  );
  const [goal, setGoal] = useState<Lifestyle['goal']>(lifestyle?.goal ?? 'Maintain');
  const [dietaryPreference, setDietaryPreference] = useState<Lifestyle['dietaryPreference']>(
    lifestyle?.dietaryPreference ?? 'Non-Veg'
  );
  const [allergies, setAllergies] = useState<string[]>(lifestyle?.allergies ?? ['None']);

  // Step 5 - Daily Goals
  const [calorieGoal, setCalorieGoal] = useState<string>(
    dailyGoals?.calorieGoal ? String(dailyGoals.calorieGoal) : '2000'
  );
  const [stepGoal, setStepGoal] = useState<string>(
    dailyGoals?.stepGoal ? String(dailyGoals.stepGoal) : '10000'
  );
  const [waterGoalMl, setWaterGoalMl] = useState<string>(
    dailyGoals?.waterGoalMl ? String(dailyGoals.waterGoalMl) : '2500'
  );
  const [sleepGoalHours, setSleepGoalHours] = useState<string>(
    dailyGoals?.sleepGoalHours ? String(dailyGoals.sleepGoalHours) : '8'
  );
  const [workoutDaysPerWeek, setWorkoutDaysPerWeek] = useState<number>(
    dailyGoals?.workoutDaysPerWeek ?? 3
  );
  const [calorieFormula, setCalorieFormula] = useState<string>('');

  // Target weight and date suggested from the current weight, height and goal
  const weightKgNow =
    weightUnit === 'kg' ? parseFloat(currentWeight) || 0 : lbsToKg(parseFloat(currentWeight) || 0);
  const heightCmNow =
    heightUnit === 'cm'
      ? parseFloat(heightCm) || 0
      : feetInchesToCm(parseFloat(heightFeet) || 0, parseFloat(heightInches) || 0);
  const planSuggestion = suggestPlan(weightKgNow, heightCmNow, goal);
  const suggestedShown = planSuggestion
    ? weightUnit === 'kg'
      ? planSuggestion.targetKg
      : kgToLbs(planSuggestion.targetKg)
    : 0;
  const todayIso = localIsoDate(new Date());

  // Fill the target weight and date once, so the user does not type them.
  useEffect(() => {
    if (currentStep !== 2 || !planSuggestion) return;
    if (!targetWeight.trim()) {
      setTargetWeight(String(Math.round(suggestedShown * 2) / 2));
    }
    if (!targetDate) {
      setTargetDate(planSuggestion.date);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStep, planSuggestion?.targetKg, planSuggestion?.date]);

  // Step 6 - Preferences
  const [unitSystem, setUnitSystem] = useState<Preferences['unitSystem']>(
    preferences?.unitSystem ?? 'Metric'
  );
  const [wakeUpTime, setWakeUpTime] = useState(preferences?.wakeUpTime ?? '06:30');
  const [sleepTime, setSleepTime] = useState(preferences?.sleepTime ?? '22:30');
  const [notifications, setNotifications] = useState(preferences?.notifications ?? true);
  const [theme, setTheme] = useState<Preferences['theme']>(preferences?.theme ?? 'Auto');
  const [fontSize, setFontSize] = useState<Preferences['fontSize']>(preferences?.fontSize ?? 'M');
  const [language, setLanguage] = useState<Preferences['language']>(preferences?.language ?? 'English');

  // Scroll to top on step change
  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [currentStep]);

  const animateStep = useCallback((direction: 'left' | 'right', newStep: number) => {
    setIsAnimating(true);
    setSlideDir(direction);
    setTimeout(() => {
      setCurrentStep(newStep);
      setSlideDir('none');
      setIsAnimating(false);
    }, 200);
  }, []);

  const handleNext = useCallback(() => {
    if (currentStep < TOTAL_STEPS) {
      animateStep('left', currentStep + 1);
    }
  }, [currentStep, animateStep]);

  const handleBack = useCallback(() => {
    if (currentStep > 1) {
      animateStep('right', currentStep - 1);
    }
  }, [currentStep, animateStep]);

  const handlePhotoUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be under 5MB');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setProfilePhoto(reader.result as string);
    };
    reader.readAsDataURL(file);
  }, []);

  const handleConditionToggle = useCallback((key: keyof HealthConditions, checked: boolean) => {
    setConditions((prev) => {
      if (key === 'none') {
        if (checked) {
          const reset: HealthConditions = {
            diabetesType1: false,
            diabetesType2: false,
            highBloodPressure: false,
            pcos: false,
            thyroidHypo: false,
            thyroidHyper: false,
            highCholesterol: false,
            heartCondition: false,
            none: true,
          };
          return reset;
        }
        return { ...prev, none: false };
      }
      const updated = { ...prev, [key]: checked, none: false };
      return updated;
    });
  }, []);

  const handleAllergyToggle = useCallback((allergy: string, checked: boolean) => {
    setAllergies((prev) => {
      if (allergy === 'None') {
        return checked ? ['None'] : [];
      }
      const filtered = prev.filter((a) => a !== 'None' && a !== allergy);
      if (checked) {
        filtered.push(allergy);
      }
      return filtered.length === 0 ? ['None'] : filtered;
    });
  }, []);

  const handleHeightUnitChange = useCallback((unit: 'cm' | 'ft') => {
    if (unit === 'ft' && heightUnit === 'cm') {
      const cm = parseFloat(heightCm);
      if (cm > 0) {
        const { feet, inches } = cmToFeetInches(cm);
        setHeightFeet(String(feet));
        setHeightInches(String(inches));
      }
    } else if (unit === 'cm' && heightUnit === 'ft') {
      const ft = parseFloat(heightFeet) || 0;
      const inc = parseFloat(heightInches) || 0;
      if (ft > 0 || inc > 0) {
        setHeightCm(String(Math.round(feetInchesToCm(ft, inc))));
      }
    }
    setHeightUnit(unit);
  }, [heightUnit, heightCm, heightFeet, heightInches]);

  const handleWeightUnitChange = useCallback((unit: 'kg' | 'lbs') => {
    if (unit === 'lbs' && weightUnit === 'kg') {
      const kg = parseFloat(currentWeight);
      if (kg > 0) setCurrentWeight(String(Math.round(kgToLbs(kg))));
      const tkg = parseFloat(targetWeight);
      if (tkg > 0) setTargetWeight(String(Math.round(kgToLbs(tkg))));
    } else if (unit === 'kg' && weightUnit === 'lbs') {
      const lbs = parseFloat(currentWeight);
      if (lbs > 0) setCurrentWeight(String(Math.round(lbsToKg(lbs))));
      const tlbs = parseFloat(targetWeight);
      if (tlbs > 0) setTargetWeight(String(Math.round(lbsToKg(tlbs))));
    }
    setWeightUnit(unit);
  }, [weightUnit, currentWeight, targetWeight]);

  const autoCalculateCalories = useCallback(() => {
    const weightKg = weightUnit === 'kg' ? parseFloat(currentWeight) : lbsToKg(parseFloat(currentWeight));
    const heightCmVal = heightUnit === 'cm'
      ? parseFloat(heightCm)
      : feetInchesToCm(parseFloat(heightFeet) || 0, parseFloat(heightInches) || 0);
    const ageVal = parseFloat(age);

    if (!weightKg || !heightCmVal || !ageVal) {
      toast.error('Please fill in weight, height, and age first');
      return;
    }

    const bmr = calculateBMR(weightKg, heightCmVal, ageVal, gender);
    const tdee = calculateTDEE(bmr, activityLevel);
    const adjusted = adjustCalorieGoalForGoal(tdee, goal);

    setCalorieGoal(String(Math.round(adjusted)));
    setCalorieFormula(
      `BMR: ${Math.round(bmr)} × Activity Multiplier = TDEE: ${Math.round(tdee)}. Goal: ${Math.round(adjusted)} kcal`
    );
    toast.success('Calorie goal calculated!');
  }, [currentWeight, weightUnit, heightCm, heightUnit, heightFeet, heightInches, age, gender, activityLevel, goal]);

  const autoCalculateWater = useCallback(() => {
    const weightKg = weightUnit === 'kg' ? parseFloat(currentWeight) : lbsToKg(parseFloat(currentWeight));
    if (!weightKg) {
      toast.error('Please enter your weight first');
      return;
    }
    const waterMl = calculateWaterGoal(weightKg);
    setWaterGoalMl(String(waterMl));
    toast.success('Water goal calculated!');
  }, [currentWeight, weightUnit]);

  const validateStep = useCallback((): boolean => {
    switch (currentStep) {
      case 1:
        if (!name.trim()) {
          toast.error('Please enter your name');
          return false;
        }
        if (!age || parseFloat(age) <= 0) {
          toast.error('Please enter a valid age');
          return false;
        }
        return true;
      case 2: {
        const hVal = heightUnit === 'cm' ? parseFloat(heightCm) : feetInchesToCm(parseFloat(heightFeet) || 0, parseFloat(heightInches) || 0);
        if (!hVal || hVal <= 0) {
          toast.error('Please enter a valid height');
          return false;
        }
        if (!currentWeight || parseFloat(currentWeight) <= 0) {
          toast.error('Please enter your current weight');
          return false;
        }
        return true;
      }
      case 3:
        return true;
      case 4:
        return true;
      case 5:
        if (!calorieGoal || parseFloat(calorieGoal) <= 0) {
          toast.error('Please set a calorie goal');
          return false;
        }
        return true;
      case 6:
        return true;
      default:
        return true;
    }
  }, [currentStep, name, age, heightUnit, heightCm, heightFeet, heightInches, currentWeight, calorieGoal]);

  const saveCurrentStep = useCallback(() => {
    switch (currentStep) {
      case 1:
        if (currentUser) {
          updateUser({
            name: name.trim(),
            age: parseInt(age) || 0,
            dateOfBirth,
            gender,
            profilePhoto: profilePhoto || undefined,
          });
        }
        break;
      case 2: {
        const heightVal = heightUnit === 'cm'
          ? parseFloat(heightCm)
          : feetInchesToCm(parseFloat(heightFeet) || 0, parseFloat(heightInches) || 0);
        const weightKg = weightUnit === 'kg'
          ? parseFloat(currentWeight)
          : lbsToKg(parseFloat(currentWeight));
        const targetKg = weightUnit === 'kg'
          ? parseFloat(targetWeight)
          : lbsToKg(parseFloat(targetWeight));

        const stats: BodyStats = {
          height: heightVal,
          heightUnit,
          heightFeet: heightUnit === 'ft' ? parseFloat(heightFeet) || undefined : undefined,
          heightInches: heightUnit === 'ft' ? parseFloat(heightInches) || undefined : undefined,
          currentWeight: weightKg,
          weightUnit,
          targetWeight: targetKg || weightKg,
          targetDate: targetDate || planSuggestion?.date || '',
          bodyType,
        };
        setBodyStats(stats);
        break;
      }
      case 3:
        setHealthConditions(conditions);
        break;
      case 4: {
        const ls: Lifestyle = {
          activityLevel,
          goal,
          dietaryPreference,
          allergies,
        };
        setLifestyle(ls);
        break;
      }
      case 5: {
        const dg: DailyGoals = {
          calorieGoal: parseInt(calorieGoal) || 2000,
          stepGoal: parseInt(stepGoal) || 10000,
          waterGoalMl: parseInt(waterGoalMl) || 2500,
          sleepGoalHours: parseFloat(sleepGoalHours) || 8,
          workoutDaysPerWeek,
        };
        setDailyGoals(dg);
        break;
      }
      case 6: {
        const prefs: Preferences = {
          unitSystem,
          wakeUpTime,
          sleepTime,
          notifications,
          theme,
          fontSize,
          language,
          dailyWeightPrompt: true,
          weightReminderTime: '08:00',
        };
        setPreferences(prefs);
        break;
      }
    }
  }, [
    currentStep, currentUser, updateUser, name, age, dateOfBirth, gender, profilePhoto,
    heightUnit, heightCm, heightFeet, heightInches, currentWeight, weightUnit, targetWeight,
    targetDate, bodyType, setBodyStats, conditions, setHealthConditions, activityLevel, goal,
    dietaryPreference, allergies, setLifestyle, calorieGoal, stepGoal, waterGoalMl,
    sleepGoalHours, workoutDaysPerWeek, setDailyGoals, unitSystem, wakeUpTime, sleepTime,
    notifications, theme, fontSize, language, setPreferences, planSuggestion,
  ]);

  const handleNextClick = useCallback(() => {
    if (!validateStep()) return;
    saveCurrentStep();
    if (currentStep === TOTAL_STEPS) {
      completeOnboarding();
      toast.success('Setup complete! Welcome to WEIGHT PRO!');
      return;
    }
    handleNext();
  }, [validateStep, saveCurrentStep, currentStep, completeOnboarding, handleNext]);

  const handleBackClick = useCallback(() => {
    saveCurrentStep();
    handleBack();
  }, [saveCurrentStep, handleBack]);

  const progressPercent = (currentStep / TOTAL_STEPS) * 100;
  const StepIcon = STEP_META[currentStep - 1]?.icon ?? User;

  const slideClass =
    slideDir === 'left'
      ? 'translate-x-[-30px] opacity-0'
      : slideDir === 'right'
        ? 'translate-x-[30px] opacity-0'
        : 'translate-x-0 opacity-100';

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-pink-50 via-white to-rose-50 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950">
      {/* Header with progress */}
      <div className="sticky top-0 z-10 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md border-b border-gray-100 dark:border-gray-800">
        <div className="max-w-lg mx-auto px-4 pt-4 pb-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#6366f1] flex items-center justify-center">
                <StepIcon className="w-4 h-4 text-white" />
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-900 dark:text-white">
                  {STEP_META[currentStep - 1]?.title}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Step {currentStep} of {TOTAL_STEPS}
                </p>
              </div>
            </div>
            <span className="text-sm font-bold text-[#6366f1]">{currentStep}/{TOTAL_STEPS}</span>
          </div>
          <div className="h-2 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#6366f1] rounded-full transition-all duration-500 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          {/* Step dots */}
          <div className="flex justify-between mt-2">
            {Array.from({ length: TOTAL_STEPS }, (_, i) => (
              <div
                key={i}
                className={`h-1.5 rounded-full flex-1 mx-0.5 transition-all duration-300 ${
                  i < currentStep
                    ? 'bg-[#6366f1]'
                    : i === currentStep
                      ? 'bg-[#6366f1]/40'
                      : 'bg-gray-200 dark:bg-gray-700'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Scrollable content */}
      <div
        ref={contentRef}
        className="flex-1 overflow-y-auto max-h-[calc(100vh-180px)]"
        style={{ scrollbarWidth: 'thin' }}
      >
        <div className={`max-w-lg mx-auto px-4 py-6 transition-all duration-200 ${isAnimating ? slideClass : 'translate-x-0 opacity-100'}`}>
          {/* ====== STEP 1 - Personal Info ====== */}
          {currentStep === 1 && (
            <div className="space-y-6">
              <div className="text-center mb-2">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">Tell us about yourself</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">This helps personalize your experience</p>
              </div>

              {/* Profile Photo */}
              <div className="flex flex-col items-center mb-2">
                <div className="relative">
                  <div className="w-24 h-24 rounded-full bg-gray-100 dark:bg-gray-800 border-2 border-dashed border-gray-300 dark:border-gray-600 flex items-center justify-center overflow-hidden">
                    {profilePhoto ? (
                      <img src={profilePhoto} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-10 h-10 text-gray-400" />
                    )}
                  </div>
                  <label className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#6366f1] flex items-center justify-center cursor-pointer shadow-md hover:bg-[#7c3aed] transition-colors">
                    <Camera className="w-4 h-4 text-white" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handlePhotoUpload}
                    />
                  </label>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">Tap to add a photo (optional)</p>
              </div>

              {/* Full Name */}
              <div className="space-y-2">
                <Label htmlFor="onb-name">Full Name</Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    id="onb-name"
                    type="text"
                    placeholder="Enter your full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="pl-10 h-11"
                  />
                </div>
              </div>

              {/* Age */}
              <div className="space-y-2">
                <Label htmlFor="onb-age">Age</Label>
                <Input
                  id="onb-age"
                  type="number"
                  placeholder="Enter your age"
                  value={age}
                  onChange={(e) => {
                    const next = e.target.value;
                    setAge(next);
                    const years = parseInt(next, 10);
                    if (years >= 1 && years <= 120) setDateOfBirth(dobFromAge(years));
                  }}
                  className="h-11"
                  min={1}
                  max={120}
                  inputMode="numeric"
                />
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  We fill your date of birth from this age. You can also pick the date below.
                </p>
              </div>

              {/* Date of Birth */}
              <div className="space-y-2">
                <Label htmlFor="onb-dob">Date of Birth</Label>
                <Input
                  id="onb-dob"
                  type="date"
                  value={dateOfBirth}
                  max={todayIso}
                  min="1920-01-01"
                  onChange={(e) => {
                    const next = e.target.value;
                    setDateOfBirth(next);
                    const years = ageFromDob(next);
                    if (years) setAge(String(years));
                  }}
                  className="h-11"
                />
                {dateOfBirth && ageFromDob(dateOfBirth) && (
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    Age from this date: {ageFromDob(dateOfBirth)} years
                  </p>
                )}
              </div>

              {/* Gender */}
              <div className="space-y-3">
                <Label>Gender</Label>
                <RadioGroup value={gender} onValueChange={(v) => setGender(v as 'Male' | 'Female' | 'Other')} className="flex gap-3">
                  {(['Male', 'Female', 'Other'] as const).map((g) => (
                    <label
                      key={g}
                      className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl border-2 cursor-pointer transition-all duration-200 ${
                        gender === g
                          ? 'border-[#6366f1] bg-pink-50 dark:bg-pink-900/20 text-[#6366f1]'
                          : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:border-gray-300 dark:hover:border-gray-600'
                      }`}
                    >
                      <RadioGroupItem value={g} className="sr-only" />
                      <span className="text-sm font-medium">{g}</span>
                      {gender === g && <Check className="w-4 h-4" />}
                    </label>
                  ))}
                </RadioGroup>
              </div>
            </div>
          )}

          {/* ====== STEP 2 - Body Stats ====== */}
          {currentStep === 2 && (
            <div className="space-y-6">
              <div className="text-center mb-2">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">Your body measurements</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">We use this to calculate your health metrics</p>
              </div>

              {/* Height */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>Height</Label>
                  <div className="flex bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => handleHeightUnitChange('cm')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                        heightUnit === 'cm'
                          ? 'bg-[#6366f1] text-white shadow-sm'
                          : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
                      }`}
                    >
                      cm
                    </button>
                    <button
                      type="button"
                      onClick={() => handleHeightUnitChange('ft')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                        heightUnit === 'ft'
                          ? 'bg-[#6366f1] text-white shadow-sm'
                          : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
                      }`}
                    >
                      ft+in
                    </button>
                  </div>
                </div>
                {heightUnit === 'cm' ? (
                  <div className="relative">
                    <Input
                      type="number"
                      placeholder="Height in cm"
                      value={heightCm}
                      onChange={(e) => setHeightCm(e.target.value)}
                      className="h-11 pr-12"
                      min={0}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">cm</span>
                  </div>
                ) : (
                  <div className="flex gap-3">
                    <div className="relative flex-1">
                      <Input
                        type="number"
                        placeholder="Feet"
                        value={heightFeet}
                        onChange={(e) => setHeightFeet(e.target.value)}
                        className="h-11 pr-12"
                        min={0}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">ft</span>
                    </div>
                    <div className="relative flex-1">
                      <Input
                        type="number"
                        placeholder="Inches"
                        value={heightInches}
                        onChange={(e) => setHeightInches(e.target.value)}
                        className="h-11 pr-12"
                        min={0}
                        max={11}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">in</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Current Weight */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>Current Weight</Label>
                  <div className="flex bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => handleWeightUnitChange('kg')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                        weightUnit === 'kg'
                          ? 'bg-[#6366f1] text-white shadow-sm'
                          : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
                      }`}
                    >
                      kg
                    </button>
                    <button
                      type="button"
                      onClick={() => handleWeightUnitChange('lbs')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                        weightUnit === 'lbs'
                          ? 'bg-[#6366f1] text-white shadow-sm'
                          : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
                      }`}
                    >
                      lbs
                    </button>
                  </div>
                </div>
                <div className="relative">
                  <Input
                    type="number"
                    placeholder="Current weight"
                    value={currentWeight}
                    onChange={(e) => setCurrentWeight(e.target.value)}
                    className="h-11 pr-12"
                    min={0}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">{weightUnit}</span>
                </div>
              </div>

              {/* Target Weight */}
              <div className="space-y-2">
                <Label>Target Weight</Label>
                <div className="relative">
                  <Input
                    type="number"
                    placeholder="Target weight"
                    value={targetWeight}
                    onChange={(e) => setTargetWeight(e.target.value)}
                    className="h-11 pr-12"
                    min={0}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">{weightUnit}</span>
                </div>
              </div>

              {/* Target Date */}
              <div className="space-y-2">
                <Label>Target Date</Label>
                <Input
                  type="date"
                  value={targetDate}
                  min={todayIso}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="h-11"
                />
              </div>

              {/* Suggested plan from the goal */}
              {planSuggestion && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2.5 dark:border-indigo-900/50 dark:bg-indigo-950/30">
                  <div className="text-xs leading-snug text-gray-700 dark:text-gray-300">
                    <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                      Suggested:
                    </span>{' '}
                    {Math.round(suggestedShown * 10) / 10} {weightUnit} by {planSuggestion.date}
                    <span className="block text-[10px] text-gray-500 dark:text-gray-400">
                      Safe pace of about 0.5 kg a week, based on your goal.
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-8 shrink-0"
                    onClick={() => {
                      setTargetWeight(String(Math.round(suggestedShown * 2) / 2));
                      setTargetDate(planSuggestion.date);
                    }}
                  >
                    Use
                  </Button>
                </div>
              )}

              {/* Body Type */}
              <div className="space-y-3">
                <Label>Body Type</Label>
                <div className="grid grid-cols-3 gap-3">
                  {([
                    { value: 'Ectomorph' as const, label: 'Ectomorph', desc: 'Lean, difficulty gaining', emoji: '🏃' },
                    { value: 'Mesomorph' as const, label: 'Mesomorph', desc: 'Athletic build', emoji: '💪' },
                    { value: 'Endomorph' as const, label: 'Endomorph', desc: 'Broader build, easy gaining', emoji: '🏋️' },
                  ]).map((bt) => (
                    <button
                      key={bt.value}
                      type="button"
                      onClick={() => setBodyType(bt.value)}
                      className={`flex flex-col items-center p-3 rounded-xl border-2 transition-all duration-200 ${
                        bodyType === bt.value
                          ? 'border-[#6366f1] bg-pink-50 dark:bg-pink-900/20'
                          : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-300 dark:hover:border-gray-600'
                      }`}
                    >
                      <span className="text-2xl mb-1">{bt.emoji}</span>
                      <span className={`text-xs font-semibold ${bodyType === bt.value ? 'text-[#6366f1]' : 'text-gray-700 dark:text-gray-300'}`}>
                        {bt.label}
                      </span>
                      <span className="text-[10px] text-gray-500 dark:text-gray-400 text-center mt-0.5 leading-tight">
                        {bt.desc}
                      </span>
                      {bodyType === bt.value && (
                        <div className="w-4 h-4 rounded-full bg-[#6366f1] flex items-center justify-center mt-1">
                          <Check className="w-2.5 h-2.5 text-white" />
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ====== STEP 3 - Health Conditions ====== */}
          {currentStep === 3 && (
            <div className="space-y-6">
              <div className="text-center mb-2">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">Health conditions</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Select any that apply. This helps us customize recommendations</p>
              </div>

              <div className="space-y-3">
                {HEALTH_CONDITION_LIST.map((cond) => (
                  <label
                    key={cond.key}
                    className={`flex items-start gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all duration-200 ${
                      conditions[cond.key]
                        ? 'border-[#6366f1] bg-pink-50 dark:bg-pink-900/20'
                        : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-300 dark:hover:border-gray-600'
                    }`}
                  >
                    <Checkbox
                      checked={conditions[cond.key]}
                      onCheckedChange={(checked) => handleConditionToggle(cond.key, checked === true)}
                      className="mt-0.5 data-[state=checked]:bg-[#6366f1] data-[state=checked]:border-[#6366f1]"
                    />
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-medium ${conditions[cond.key] ? 'text-[#6366f1]' : 'text-gray-800 dark:text-gray-200'}`}>
                        {cond.label}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{cond.desc}</p>
                    </div>
                  </label>
                ))}

                {/* None of the above */}
                <label
                  className={`flex items-start gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all duration-200 ${
                    conditions.none
                      ? 'border-[#6366f1] bg-pink-50 dark:bg-pink-900/20'
                      : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-300 dark:hover:border-gray-600'
                  }`}
                >
                  <Checkbox
                    checked={conditions.none}
                    onCheckedChange={(checked) => handleConditionToggle('none', checked === true)}
                    className="mt-0.5 data-[state=checked]:bg-[#6366f1] data-[state=checked]:border-[#6366f1]"
                  />
                  <div className="flex-1">
                    <p className={`text-sm font-medium ${conditions.none ? 'text-[#6366f1]' : 'text-gray-800 dark:text-gray-200'}`}>
                      None of the above
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">I don&apos;t have any of these conditions</p>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* ====== STEP 4 - Lifestyle ====== */}
          {currentStep === 4 && (
            <div className="space-y-6">
              <div className="text-center mb-2">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">Your lifestyle</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">This helps us set the right goals for you</p>
              </div>

              {/* Activity Level */}
              <div className="space-y-3">
                <Label className="text-sm font-semibold">Activity Level</Label>
                <div className="space-y-2">
                  {ACTIVITY_LEVELS.map((al) => (
                    <button
                      key={al.value}
                      type="button"
                      onClick={() => setActivityLevel(al.value)}
                      className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-all duration-200 text-left ${
                        activityLevel === al.value
                          ? 'border-[#6366f1] bg-pink-50 dark:bg-pink-900/20'
                          : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-300 dark:hover:border-gray-600'
                      }`}
                    >
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                        activityLevel === al.value ? 'bg-[#6366f1]' : 'bg-gray-100 dark:bg-gray-700'
                      }`}>
                        {activityLevel === al.value ? (
                          <Check className="w-4 h-4 text-white" />
                        ) : (
                          <Activity className="w-4 h-4 text-gray-400" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-medium ${activityLevel === al.value ? 'text-[#6366f1]' : 'text-gray-800 dark:text-gray-200'}`}>
                          {al.label}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{al.desc}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Goal */}
              <div className="space-y-3">
                <Label className="text-sm font-semibold">Your Goal</Label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {GOALS.map((g) => (
                    <button
                      key={g.value}
                      type="button"
                      onClick={() => setGoal(g.value)}
                      className={`flex flex-col items-center p-3 rounded-xl border-2 transition-all duration-200 ${
                        goal === g.value
                          ? 'border-[#6366f1] bg-pink-50 dark:bg-pink-900/20'
                          : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-300 dark:hover:border-gray-600'
                      }`}
                    >
                      <span className="text-lg mb-1">
                        {g.value === 'Lose Weight' ? '📉' : g.value === 'Maintain' ? '⚖️' : g.value === 'Gain Muscle' ? '💪' : g.value === 'Improve Fitness' ? '🏃' : '❤️'}
                      </span>
                      <span className={`text-xs font-medium ${goal === g.value ? 'text-[#6366f1]' : 'text-gray-700 dark:text-gray-300'}`}>
                        {g.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Dietary Preference */}
              <div className="space-y-2">
                <Label>Dietary Preference</Label>
                <Select value={dietaryPreference} onValueChange={(v) => setDietaryPreference(v as Lifestyle['dietaryPreference'])}>
                  <SelectTrigger className="h-11">
                    <SelectValue placeholder="Select diet type" />
                  </SelectTrigger>
                  <SelectContent>
                    {DIETARY_OPTIONS.map((d) => (
                      <SelectItem key={d} value={d}>{d}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Allergies */}
              <div className="space-y-3">
                <Label className="text-sm font-semibold">Allergies</Label>
                <div className="flex flex-wrap gap-2">
                  {ALLERGY_OPTIONS.map((allergy) => {
                    const isSelected = allergies.includes(allergy);
                    return (
                      <button
                        key={allergy}
                        type="button"
                        onClick={() => handleAllergyToggle(allergy, !isSelected)}
                        className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border-2 text-sm transition-all duration-200 ${
                          isSelected
                            ? 'border-[#6366f1] bg-pink-50 dark:bg-pink-900/20 text-[#6366f1]'
                            : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                        {allergy}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ====== STEP 5 - Daily Goals ====== */}
          {currentStep === 5 && (
            <div className="space-y-6">
              <div className="text-center mb-2">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">Set your daily goals</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">You can always adjust these later</p>
              </div>

              {/* Calorie Goal */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-orange-500" />
                    Daily Calorie Goal
                  </Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={autoCalculateCalories}
                    className="h-8 text-xs border-[#6366f1] text-[#6366f1] hover:bg-pink-50 dark:hover:bg-pink-900/20"
                  >
                    <Sparkles className="w-3 h-3 mr-1" />
                    Auto Calculate
                  </Button>
                </div>
                <div className="relative">
                  <Input
                    type="number"
                    placeholder="Calorie goal"
                    value={calorieGoal}
                    onChange={(e) => setCalorieGoal(e.target.value)}
                    className="h-11 pr-16"
                    min={0}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">kcal</span>
                </div>
                {calorieFormula && (
                  <div className="p-3 bg-pink-50 dark:bg-pink-900/20 rounded-lg border border-pink-200 dark:border-pink-800">
                    <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed">{calorieFormula}</p>
                  </div>
                )}
              </div>

              {/* Step Goal */}
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  <Footprints className="w-4 h-4 text-blue-500" />
                  Step Goal
                </Label>
                <div className="relative">
                  <Input
                    type="number"
                    placeholder="Step goal"
                    value={stepGoal}
                    onChange={(e) => setStepGoal(e.target.value)}
                    className="h-11 pr-16"
                    min={0}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">steps</span>
                </div>
              </div>

              {/* Water Goal */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="flex items-center gap-1.5">
                    <Droplets className="w-4 h-4 text-cyan-500" />
                    Water Goal
                  </Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={autoCalculateWater}
                    className="h-8 text-xs border-[#6366f1] text-[#6366f1] hover:bg-pink-50 dark:hover:bg-pink-900/20"
                  >
                    <Sparkles className="w-3 h-3 mr-1" />
                    Auto
                  </Button>
                </div>
                <div className="relative">
                  <Input
                    type="number"
                    placeholder="Water goal"
                    value={waterGoalMl}
                    onChange={(e) => setWaterGoalMl(e.target.value)}
                    className="h-11 pr-12"
                    min={0}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">ml</span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400">Recommended: weight (kg) × 33 ml</p>
              </div>

              {/* Sleep Goal */}
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  <Moon className="w-4 h-4 text-indigo-500" />
                  Sleep Goal
                </Label>
                <div className="relative">
                  <Input
                    type="number"
                    placeholder="Sleep goal"
                    value={sleepGoalHours}
                    onChange={(e) => setSleepGoalHours(e.target.value)}
                    className="h-11 pr-14"
                    min={0}
                    max={24}
                    step={0.5}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">hours</span>
                </div>
              </div>

              {/* Workout Days Per Week */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-[#6366f1]" />
                    Workout Days Per Week
                  </Label>
                  <span className="text-sm font-bold text-[#6366f1]">{workoutDaysPerWeek}</span>
                </div>
                <Slider
                  value={[workoutDaysPerWeek]}
                  onValueChange={(v) => setWorkoutDaysPerWeek(v[0])}
                  max={7}
                  min={0}
                  step={1}
                  className="w-full"
                />
                <div className="flex justify-between text-xs text-gray-400">
                  <span>0</span>
                  <span>1</span>
                  <span>2</span>
                  <span>3</span>
                  <span>4</span>
                  <span>5</span>
                  <span>6</span>
                  <span>7</span>
                </div>
              </div>
            </div>
          )}

          {/* ====== STEP 6 - Preferences ====== */}
          {currentStep === 6 && (
            <div className="space-y-6">
              <div className="text-center mb-2">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">Your preferences</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Customize your experience</p>
              </div>

              {/* Unit System */}
              <div className="space-y-3">
                <Label className="flex items-center gap-1.5">
                  <Ruler className="w-4 h-4 text-gray-500" />
                  Unit System
                </Label>
                <div className="grid grid-cols-2 gap-3">
                  {(['Metric', 'Imperial'] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setUnitSystem(u)}
                      className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl border-2 transition-all duration-200 ${
                        unitSystem === u
                          ? 'border-[#6366f1] bg-pink-50 dark:bg-pink-900/20 text-[#6366f1]'
                          : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:border-gray-300 dark:hover:border-gray-600'
                      }`}
                    >
                      {unitSystem === u && <Check className="w-4 h-4" />}
                      <span className="text-sm font-medium">{u}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Wake Up Time */}
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  <Sun className="w-4 h-4 text-amber-500" />
                  Wake Up Time
                </Label>
                <Input
                  type="time"
                  value={wakeUpTime}
                  onChange={(e) => setWakeUpTime(e.target.value)}
                  className="h-11"
                />
              </div>

              {/* Sleep Time */}
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  <Moon className="w-4 h-4 text-indigo-500" />
                  Sleep Time
                </Label>
                <Input
                  type="time"
                  value={sleepTime}
                  onChange={(e) => setSleepTime(e.target.value)}
                  className="h-11"
                />
              </div>

              {/* Notifications */}
              <div className="flex items-center justify-between p-4 rounded-xl border-2 border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
                    <Bell className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-800 dark:text-gray-200">Notifications</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">Reminders & health tips</p>
                  </div>
                </div>
                <Switch
                  checked={notifications}
                  onCheckedChange={setNotifications}
                  className="data-[state=checked]:bg-[#6366f1]"
                />
              </div>

              {/* Theme */}
              <div className="space-y-3">
                <Label className="flex items-center gap-1.5">
                  <Palette className="w-4 h-4 text-purple-500" />
                  Theme
                </Label>
                <div className="grid grid-cols-3 gap-3">
                  {(['Light', 'Dark', 'Auto'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTheme(t)}
                      className={`flex flex-col items-center p-3 rounded-xl border-2 transition-all duration-200 ${
                        theme === t
                          ? 'border-[#6366f1] bg-pink-50 dark:bg-pink-900/20'
                          : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-300 dark:hover:border-gray-600'
                      }`}
                    >
                      <span className="text-xl mb-1">
                        {t === 'Light' ? '☀️' : t === 'Dark' ? '🌙' : '🔄'}
                      </span>
                      <span className={`text-xs font-medium ${theme === t ? 'text-[#6366f1]' : 'text-gray-700 dark:text-gray-300'}`}>
                        {t}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Font Size */}
              <div className="space-y-3">
                <Label className="flex items-center gap-1.5">
                  <Type className="w-4 h-4 text-gray-500" />
                  Font Size
                </Label>
                <div className="grid grid-cols-4 gap-2">
                  {(['S', 'M', 'L', 'XL'] as const).map((fs) => (
                    <button
                      key={fs}
                      type="button"
                      onClick={() => setFontSize(fs)}
                      className={`flex items-center justify-center py-3 rounded-xl border-2 transition-all duration-200 ${
                        fontSize === fs
                          ? 'border-[#6366f1] bg-pink-50 dark:bg-pink-900/20 text-[#6366f1]'
                          : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:border-gray-300 dark:hover:border-gray-600'
                      }`}
                    >
                      <span className={`font-semibold ${fs === 'S' ? 'text-xs' : fs === 'M' ? 'text-sm' : fs === 'L' ? 'text-base' : 'text-lg'}`}>
                        {fs}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Language */}
              <div className="space-y-3">
                <Label className="flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-teal-500" />
                  Language
                </Label>
                <div className="grid grid-cols-2 gap-3">
                  {(['English', 'Hindi'] as const).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setLanguage(l)}
                      className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl border-2 transition-all duration-200 ${
                        language === l
                          ? 'border-[#6366f1] bg-pink-50 dark:bg-pink-900/20 text-[#6366f1]'
                          : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:border-gray-300 dark:hover:border-gray-600'
                      }`}
                    >
                      <span className="text-lg">{l === 'English' ? '🇬🇧' : '🇮🇳'}</span>
                      <span className="text-sm font-medium">{l}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Navigation */}
      <div className="sticky bottom-0 z-10 bg-white/90 dark:bg-gray-900/90 backdrop-blur-md border-t border-gray-100 dark:border-gray-800 pb-safe">
        <div className="max-w-lg mx-auto px-4 py-3 flex gap-3">
          {currentStep > 1 && (
            <Button
              type="button"
              variant="outline"
              onClick={handleBackClick}
              className="flex-1 h-12 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              <ChevronLeft className="w-4 h-4 mr-1" />
              Back
            </Button>
          )}
          <Button
            type="button"
            onClick={handleNextClick}
            className={`h-12 bg-[#6366f1] hover:bg-[#7c3aed] text-white font-semibold transition-all duration-200 shadow-md shadow-pink-200 dark:shadow-pink-900/30 ${
              currentStep > 1 ? 'flex-1' : 'w-full'
            }`}
          >
            {currentStep === TOTAL_STEPS ? (
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                Complete Setup
              </div>
            ) : (
              <div className="flex items-center gap-2">
                Next
                <ChevronRight className="w-4 h-4" />
              </div>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
