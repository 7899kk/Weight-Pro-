'use client';

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { toast } from 'sonner';
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  ChevronLeft,
  KeyRound,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { useAppStore } from '@/stores/app-store';
import { hashPassword, randomSalt } from '@/lib/auth-crypto';
import type { User as UserType } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator } from '@/components/ui/input-otp';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type AuthView = 'login' | 'signup' | 'forgot';
type SignupStep = 'form' | 'verify';

const SECURITY_QUESTIONS = [
  "What is your pet's name?",
  'What city were you born in?',
  "What is your mother's maiden name?",
  'What was your first school?',
];

export default function AuthPage() {
  const { login, signup, navigateTo, updateUser } = useAppStore();

  const [view, setView] = useState<AuthView>('login');
  const [transitionDir, setTransitionDir] = useState<'left' | 'right' | 'none'>('none');
  const [isAnimating, setIsAnimating] = useState(false);

  // Signup verification step
  const [signupStep, setSignupStep] = useState<SignupStep>('form');
  const [verificationCode, setVerificationCode] = useState('');
  const [userOtp, setUserOtp] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const resendTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginRemember, setLoginRemember] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Signup fields
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [signupSecurityQuestion, setSignupSecurityQuestion] = useState('');
  const [signupSecurityAnswer, setSignupSecurityAnswer] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showSignupConfirmPassword, setShowSignupConfirmPassword] = useState(false);

  // Forgot password fields
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSecurityQuestion, setForgotSecurityQuestion] = useState('');
  const [forgotSecurityAnswer, setForgotSecurityAnswer] = useState('');
  const [recoveredPassword, setRecoveredPassword] = useState<string | null>(null);
  const [resetAllowed, setResetAllowed] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Loading state
  const [isLoading, setIsLoading] = useState(false);

  const switchView = useCallback((newView: AuthView) => {
    setIsAnimating(true);
    setTransitionDir(newView === 'login' ? 'right' : 'left');
    setTimeout(() => {
      setView(newView);
      setRecoveredPassword(null);
      setResetAllowed(false);
      setSignupStep('form');
      setUserOtp('');
      setTransitionDir('none');
      setIsAnimating(false);
    }, 250);
  }, []);

  const handleLogin = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!loginEmail.trim()) {
        toast.error('Please enter your email');
        return;
      }
      if (!loginPassword.trim()) {
        toast.error('Please enter your password');
        return;
      }

      setIsLoading(true);
      setTimeout(async () => {
        const result = await login(loginEmail, loginPassword);
        if (!result.ok) {
          toast.error(result.error || 'Could not sign in');
          setIsLoading(false);
          return;
        }
        toast.success('Welcome back!');
        navigateTo('onboarding');
        setIsLoading(false);
      }, 300);
    },
    [loginEmail, loginPassword, login, navigateTo]
  );

  // Generate a random 6-digit verification code
  const generateVerificationCode = useCallback(() => {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setVerificationCode(code);
    setUserOtp('');
    return code;
  }, []);

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown > 0) {
      resendTimerRef.current = setInterval(() => {
        setResendCooldown((prev) => {
          if (prev <= 1) {
            if (resendTimerRef.current) clearInterval(resendTimerRef.current);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => {
        if (resendTimerRef.current) clearInterval(resendTimerRef.current);
      };
    }
  }, [resendCooldown]);

  const handleSignup = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!signupName.trim()) {
        toast.error('Please enter your name');
        return;
      }
      if (!signupEmail.trim()) {
        toast.error('Please enter your email');
        return;
      }
      if (!signupPassword.trim()) {
        toast.error('Please enter a password');
        return;
      }
      if (signupPassword.length < 6) {
        toast.error('Password must be at least 6 characters');
        return;
      }
      if (signupPassword !== signupConfirmPassword) {
        toast.error('Passwords do not match');
        return;
      }
      if (!signupSecurityQuestion) {
        toast.error('Please select a security question');
        return;
      }
      if (!signupSecurityAnswer.trim()) {
        toast.error('Please provide a security answer');
        return;
      }

      // Send verification code to email via API
      setIsLoading(true);
      try {
        const res = await fetch('/api/send-verification', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: signupEmail, purpose: 'signup' }),
        });
        const data = await res.json();
        if (data.success) {
          setVerificationCode(data.code);
          setUserOtp('');
          setResendCooldown(30);
          setSignupStep('verify');
          toast.success('Verification code sent to your email!');
        } else {
          toast.error(data.error || 'Failed to send verification code');
        }
      } catch {
        // Fallback to local code generation
        generateVerificationCode();
        setResendCooldown(30);
        setSignupStep('verify');
        toast.success('Verification code generated!');
      } finally {
        setIsLoading(false);
      }
    },
    [
      signupName,
      signupEmail,
      signupPassword,
      signupConfirmPassword,
      signupSecurityQuestion,
      signupSecurityAnswer,
      generateVerificationCode,
    ]
  );

  const handleVerifyCode = useCallback(() => {
    if (userOtp.length !== 6) {
      toast.error('Please enter the complete 6-digit code');
      return;
    }
    setIsVerifying(true);
    setTimeout(async () => {
      if (userOtp === verificationCode) {
        const now = new Date().toISOString();
        const salt = randomSalt();
        const passwordHash = await hashPassword(signupPassword, salt);
        const user: UserType = {
          id: Date.now().toString(),
          email: signupEmail,
          passwordHash,
          passwordSalt: salt,
          name: signupName,
          age: 0,
          dateOfBirth: '',
          gender: 'Other',
          securityQuestion: signupSecurityQuestion,
          securityAnswer: signupSecurityAnswer,
          createdAt: now,
          isOnboarded: false,
        };
        signup(user);
        toast.success('Account created successfully!');
        navigateTo('onboarding');
      } else {
        toast.error('Incorrect verification code. Please try again.');
      }
      setIsVerifying(false);
    }, 500);
  }, [userOtp, verificationCode, signupEmail, signupPassword, signupName, signupSecurityQuestion, signupSecurityAnswer, signup, navigateTo]);

  const handleResendCode = useCallback(async () => {
    if (resendCooldown > 0) return;
    try {
      const res = await fetch('/api/send-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: signupEmail, purpose: 'signup' }),
      });
      const data = await res.json();
      if (data.success) {
        setVerificationCode(data.code);
        setUserOtp('');
        setResendCooldown(30);
        toast.success('New verification code sent!');
      } else {
        toast.error(data.error || 'Failed to resend code');
      }
    } catch {
      generateVerificationCode();
      setResendCooldown(30);
      toast.success('New verification code generated!');
    }
  }, [resendCooldown, signupEmail, generateVerificationCode]);

  const handleBackToSignupForm = useCallback(() => {
    setSignupStep('form');
    setUserOtp('');
  }, []);

  const handleForgotPassword = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!forgotEmail.trim()) {
        toast.error('Please enter your email');
        return;
      }
      if (!forgotSecurityQuestion) {
        toast.error('Please select your security question');
        return;
      }
      if (!forgotSecurityAnswer.trim()) {
        toast.error('Please provide your security answer');
        return;
      }

      const currentUser = useAppStore.getState().currentUser;
      if (!currentUser) {
        toast.error('No account found. Please sign up first.');
        return;
      }
      if (
        currentUser.email !== forgotEmail ||
        currentUser.securityQuestion !== forgotSecurityQuestion ||
        currentUser.securityAnswer !== forgotSecurityAnswer
      ) {
        toast.error('Details do not match our records');
        return;
      }

      setResetAllowed(true);
      toast.success('Identity confirmed. Set a new password.');
    },
    [forgotEmail, forgotSecurityQuestion, forgotSecurityAnswer]
  );

  const handleResetPassword = useCallback(async () => {
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast.error('Passwords do not match');
      return;
    }
    const salt = randomSalt();
    const passwordHash = await hashPassword(newPassword, salt);
    updateUser({ passwordHash, passwordSalt: salt });
    toast.success('New password saved. Please sign in.');
    setNewPassword('');
    setConfirmNewPassword('');
    setResetAllowed(false);
    switchView('login');
  }, [newPassword, confirmNewPassword, updateUser, switchView]);

  const slideClass =
    transitionDir === 'left'
      ? 'translate-x-[-30px] opacity-0 scale-[0.98]'
      : transitionDir === 'right'
        ? 'translate-x-[30px] opacity-0 scale-[0.98]'
        : 'translate-x-0 opacity-100 scale-100';

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-pink-50 via-white to-rose-50 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950 p-4 relative overflow-hidden">
      {/* Decorative 3D background blobs */}
      <div className="absolute top-0 left-0 w-72 h-72 bg-pink-200/30 dark:bg-pink-900/10 rounded-full blur-3xl animate-float-3d" />
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-rose-200/25 dark:bg-rose-900/10 rounded-full blur-3xl animate-float-3d" style={{ animationDelay: '2s' }} />
      <div className="absolute top-1/2 left-1/3 w-48 h-48 bg-pink-100/20 dark:bg-pink-800/10 rounded-full blur-2xl animate-pulse-3d" />

      {/* Logo Section */}
      <div className="mb-8 text-center perspective-1000">
        <div className="animate-float-3d inline-block">
          <div className="relative">
            {/* Glow ring behind the logo */}
            <div className="absolute inset-0 w-20 h-20 rounded-full bg-gradient-to-br from-pink-400 to-rose-500 blur-lg opacity-40 animate-glow-pulse" />
            <div className="relative inline-flex items-center justify-center w-20 h-20 rounded-full bg-gradient-to-br from-pink-500 to-rose-500 shadow-lg shadow-pink-200 dark:shadow-pink-900/40 mb-4 overflow-hidden">
              <img
                src="/app-logo.png"
                alt="Weight Pro Logo"
                className="w-16 h-16 object-contain drop-shadow-md"
              />
            </div>
          </div>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-pink-600 to-rose-500 bg-clip-text text-transparent animate-slide-in-3d">
          WEIGHT PRO
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1.5 animate-fade-in-up" style={{ animationDelay: '0.15s' }}>
          Your personal health &amp; calorie companion
        </p>
      </div>

      {/* Auth Card with 3D perspective */}
      <div className="w-full max-w-md perspective-1000">
        <Card className="shadow-xl border-0 dark:border dark:border-gray-800 transition-all duration-500 animate-slide-in-3d glass-pink">
          <CardHeader className="pb-4">
            {/* View Tabs */}
            <div className="flex gap-1 bg-pink-50 dark:bg-gray-800 rounded-xl p-1">
              <button
                onClick={() => switchView('login')}
                className={`flex-1 py-2.5 px-4 text-sm font-medium rounded-lg transition-all duration-300 ${
                  view === 'login'
                    ? 'bg-white dark:bg-gray-700 text-pink-600 shadow-sm shadow-pink-100 dark:shadow-pink-900/20'
                    : 'text-gray-500 dark:text-gray-400 hover:text-pink-500 dark:hover:text-pink-400'
                }`}
              >
                Login
              </button>
              <button
                onClick={() => switchView('signup')}
                className={`flex-1 py-2.5 px-4 text-sm font-medium rounded-lg transition-all duration-300 ${
                  view === 'signup'
                    ? 'bg-white dark:bg-gray-700 text-pink-600 shadow-sm shadow-pink-100 dark:shadow-pink-900/20'
                    : 'text-gray-500 dark:text-gray-400 hover:text-pink-500 dark:hover:text-pink-400'
                }`}
              >
                Sign Up
              </button>
            </div>

            {view === 'login' && (
              <div className="mt-4 animate-fade-in-up">
                <CardTitle className="text-xl">Welcome Back</CardTitle>
                <CardDescription>Sign in to continue your health journey</CardDescription>
              </div>
            )}
            {view === 'signup' && signupStep === 'form' && (
              <div className="mt-4 animate-fade-in-up">
                <CardTitle className="text-xl">Create Account</CardTitle>
                <CardDescription>Start tracking your health today</CardDescription>
              </div>
            )}
            {view === 'signup' && signupStep === 'verify' && (
              <div className="mt-4 animate-fade-in-up">
                <CardTitle className="text-xl">Email Verification</CardTitle>
                <CardDescription>Confirm your email to complete signup</CardDescription>
              </div>
            )}
            {view === 'forgot' && (
              <div className="mt-4 animate-fade-in-up">
                <CardTitle className="text-xl">Recover Password</CardTitle>
                <CardDescription>Verify your identity to retrieve your password</CardDescription>
              </div>
            )}
          </CardHeader>

          <CardContent className={`transition-all duration-300 ease-out ${slideClass}`}>
            {/* ====== LOGIN FORM ====== */}
            {view === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="login-email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      id="login-email"
                      type="email"
                      placeholder="you@example.com"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      className="pl-10 h-11 border-pink-100 dark:border-gray-700 focus:border-pink-400 focus:ring-pink-400/30"
                      autoComplete="email"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="login-password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      id="login-password"
                      type={showLoginPassword ? 'text' : 'password'}
                      placeholder="Enter your password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="pl-10 pr-10 h-11 border-pink-100 dark:border-gray-700 focus:border-pink-400 focus:ring-pink-400/30"
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword(!showLoginPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-pink-500 transition-colors"
                    >
                      {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="remember"
                      checked={loginRemember}
                      onCheckedChange={(checked) => setLoginRemember(checked === true)}
                    />
                    <Label htmlFor="remember" className="text-sm text-gray-600 dark:text-gray-400 cursor-pointer">
                      Remember me
                    </Label>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchView('forgot')}
                    className="text-sm text-pink-500 hover:text-rose-500 font-medium transition-colors"
                  >
                    Forgot Password?
                  </button>
                </div>

                <Button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-11 bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white font-semibold transition-all duration-300 shadow-md shadow-pink-200 dark:shadow-pink-900/30 hover:shadow-lg hover:shadow-pink-300 dark:hover:shadow-pink-800/40 active:scale-[0.98]"
                >
                  {isLoading ? (
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Signing in...
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      Sign In
                      <ArrowRight className="h-4 w-4" />
                    </div>
                  )}
                </Button>

                <p className="text-center text-xs text-gray-500 dark:text-gray-400">
                  Don&apos;t have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchView('signup')}
                    className="text-pink-500 hover:text-rose-500 font-semibold transition-colors"
                  >
                    Sign up
                  </button>
                </p>
              </form>
            )}

            {/* ====== SIGNUP FORM / VERIFICATION ====== */}
            {view === 'signup' && signupStep === 'form' && (
              <form onSubmit={handleSignup} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="signup-name">Full Name</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      id="signup-name"
                      type="text"
                      placeholder="John Doe"
                      value={signupName}
                      onChange={(e) => setSignupName(e.target.value)}
                      className="pl-10 h-11 border-pink-100 dark:border-gray-700 focus:border-pink-400 focus:ring-pink-400/30"
                      autoComplete="name"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="signup-email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      id="signup-email"
                      type="email"
                      placeholder="you@example.com"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      className="pl-10 h-11 border-pink-100 dark:border-gray-700 focus:border-pink-400 focus:ring-pink-400/30"
                      autoComplete="email"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="signup-password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      id="signup-password"
                      type={showSignupPassword ? 'text' : 'password'}
                      placeholder="Min. 6 characters"
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      className="pl-10 pr-10 h-11 border-pink-100 dark:border-gray-700 focus:border-pink-400 focus:ring-pink-400/30"
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignupPassword(!showSignupPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-pink-500 transition-colors"
                    >
                      {showSignupPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="signup-confirm-password">Confirm Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      id="signup-confirm-password"
                      type={showSignupConfirmPassword ? 'text' : 'password'}
                      placeholder="Re-enter your password"
                      value={signupConfirmPassword}
                      onChange={(e) => setSignupConfirmPassword(e.target.value)}
                      className="pl-10 pr-10 h-11 border-pink-100 dark:border-gray-700 focus:border-pink-400 focus:ring-pink-400/30"
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignupConfirmPassword(!showSignupConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-pink-500 transition-colors"
                    >
                      {showSignupConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {signupConfirmPassword && signupPassword !== signupConfirmPassword && (
                    <p className="text-xs text-red-500 mt-1">Passwords do not match</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="security-question">Security Question</Label>
                  <div className="relative">
                    <ShieldCheck className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 z-10" />
                    <Select
                      value={signupSecurityQuestion}
                      onValueChange={setSignupSecurityQuestion}
                    >
                      <SelectTrigger className="pl-10 h-11 w-full border-pink-100 dark:border-gray-700 focus:border-pink-400 focus:ring-pink-400/30">
                        <SelectValue placeholder="Select a security question" />
                      </SelectTrigger>
                      <SelectContent>
                        {SECURITY_QUESTIONS.map((q) => (
                          <SelectItem key={q} value={q}>
                            {q}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="security-answer">Security Answer</Label>
                  <div className="relative">
                    <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      id="security-answer"
                      type="text"
                      placeholder="Your answer"
                      value={signupSecurityAnswer}
                      onChange={(e) => setSignupSecurityAnswer(e.target.value)}
                      className="pl-10 h-11 border-pink-100 dark:border-gray-700 focus:border-pink-400 focus:ring-pink-400/30"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-11 bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white font-semibold transition-all duration-300 shadow-md shadow-pink-200 dark:shadow-pink-900/30 hover:shadow-lg hover:shadow-pink-300 dark:hover:shadow-pink-800/40 active:scale-[0.98]"
                >
                  {isLoading ? (
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Creating account...
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      Create Account
                      <ArrowRight className="h-4 w-4" />
                    </div>
                  )}
                </Button>

                <p className="text-center text-xs text-gray-500 dark:text-gray-400">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchView('login')}
                    className="text-pink-500 hover:text-rose-500 font-semibold transition-colors"
                  >
                    Sign in
                  </button>
                </p>
              </form>
            )}

            {/* ====== SIGNUP VERIFICATION STEP ====== */}
            {view === 'signup' && signupStep === 'verify' && (
              <div className="space-y-5">
                <div className="flex flex-col items-center text-center space-y-3">
                  <div className="perspective-1000">
                    <div className="w-16 h-16 rounded-full bg-gradient-to-br from-pink-400 to-rose-500 flex items-center justify-center shadow-lg shadow-pink-200/50 dark:shadow-pink-900/30 animate-bounce-3d">
                      <Mail className="w-8 h-8 text-white" />
                    </div>
                  </div>
                  <h3 className="text-lg font-bold text-gray-900 dark:text-white">Verify Your Email</h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    We&apos;ve sent a verification code to
                  </p>
                  <p className="text-sm font-semibold text-pink-500">{signupEmail}</p>
                </div>

                {/* Simulated email - show the code in a highlighted box */}
                <div className="p-4 rounded-xl bg-pink-50 dark:bg-pink-900/20 border border-pink-200 dark:border-pink-800">
                  <div className="flex items-center gap-2 mb-2">
                    <Mail className="w-4 h-4 text-pink-600 dark:text-pink-400" />
                    <span className="text-xs font-medium text-pink-700 dark:text-pink-300">Email from WEIGHT PRO</span>
                  </div>
                  <div className="bg-white dark:bg-gray-800 rounded-lg p-3 border border-pink-100 dark:border-gray-700">
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">To: {signupEmail}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">Subject: Your Verification Code</p>
                    <div className="border-t border-gray-100 dark:border-gray-700 pt-2">
                      <p className="text-xs text-gray-600 dark:text-gray-300 mb-2">Your verification code is:</p>
                      <div className="flex items-center justify-center gap-2 py-3 px-4 bg-pink-50 dark:bg-pink-900/20 rounded-lg border border-pink-200 dark:border-pink-700">
                        <span className="text-2xl font-bold font-mono tracking-[0.5em] text-pink-700 dark:text-pink-300 select-all">
                          {verificationCode}
                        </span>
                      </div>
                      <p className="text-[10px] text-gray-400 mt-2 text-center">This code expires in 5 minutes</p>
                    </div>
                  </div>
                </div>

                {/* OTP Input */}
                <div className="flex flex-col items-center gap-3">
                  <Label className="text-sm font-medium text-gray-700 dark:text-gray-300">Enter the 6-digit code</Label>
                  <InputOTP
                    maxLength={6}
                    value={userOtp}
                    onChange={setUserOtp}
                  >
                    <InputOTPGroup>
                      <InputOTPSlot index={0} />
                      <InputOTPSlot index={1} />
                      <InputOTPSlot index={2} />
                    </InputOTPGroup>
                    <InputOTPSeparator />
                    <InputOTPGroup>
                      <InputOTPSlot index={3} />
                      <InputOTPSlot index={4} />
                      <InputOTPSlot index={5} />
                    </InputOTPGroup>
                  </InputOTP>
                </div>

                {/* Verify Button */}
                <Button
                  onClick={handleVerifyCode}
                  disabled={isVerifying || userOtp.length !== 6}
                  className="w-full h-11 bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white font-semibold transition-all duration-300 shadow-md shadow-pink-200 dark:shadow-pink-900/30 active:scale-[0.98]"
                >
                  {isVerifying ? (
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Verifying...
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4" />
                      Verify & Create Account
                    </div>
                  )}
                </Button>

                {/* Resend Code */}
                <div className="flex flex-col items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleResendCode}
                    disabled={resendCooldown > 0}
                    className="text-pink-500 hover:text-rose-500 font-medium gap-1.5"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${resendCooldown > 0 ? '' : 'hover:rotate-180 transition-transform duration-300'}`} />
                    {resendCooldown > 0 ? `Resend Code (${resendCooldown}s)` : 'Resend Code'}
                  </Button>
                </div>

                {/* Back to form */}
                <button
                  type="button"
                  onClick={handleBackToSignupForm}
                  className="w-full flex items-center justify-center gap-1 text-sm text-gray-500 dark:text-gray-400 hover:text-pink-500 transition-colors"
                >
                  <ChevronLeft className="h-3 w-3" />
                  Back to signup form
                </button>
              </div>
            )}

            {/* ====== FORGOT PASSWORD FORM ====== */}
            {view === 'forgot' && (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                {resetAllowed ? (
                  <div className="space-y-4">
                    <div className="flex flex-col items-center text-center space-y-2 p-5 bg-pink-50 dark:bg-pink-900/20 rounded-xl border border-pink-200 dark:border-pink-800 animate-scale-in">
                      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-pink-500 to-rose-500 flex items-center justify-center">
                        <ShieldCheck className="w-6 h-6 text-white" />
                      </div>
                      <h3 className="font-semibold text-gray-900 dark:text-white">Identity confirmed</h3>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Set a new password for {forgotEmail}. The old password is never shown.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="new-password">New password</Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <Input
                          id="new-password"
                          type="password"
                          placeholder="Min. 6 characters"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="pl-10 h-11 border-pink-100 dark:border-gray-700 focus:border-pink-400 focus:ring-pink-400/30"
                          autoComplete="new-password"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="confirm-new-password">Confirm new password</Label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <Input
                          id="confirm-new-password"
                          type="password"
                          placeholder="Re-enter new password"
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          className="pl-10 h-11 border-pink-100 dark:border-gray-700 focus:border-pink-400 focus:ring-pink-400/30"
                          autoComplete="new-password"
                        />
                      </div>
                    </div>

                    <Button
                      type="button"
                      onClick={handleResetPassword}
                      className="w-full h-11 bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white font-semibold transition-all duration-300 active:scale-[0.98]"
                    >
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4" />
                        Save new password
                      </div>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => switchView('login')}
                      className="w-full h-10 text-gray-500"
                    >
                      <ChevronLeft className="h-4 w-4 mr-1" />
                      Back to Login
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="forgot-email">Email</Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <Input
                          id="forgot-email"
                          type="email"
                          placeholder="you@example.com"
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          className="pl-10 h-11 border-pink-100 dark:border-gray-700 focus:border-pink-400 focus:ring-pink-400/30"
                          autoComplete="email"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="forgot-security-question">Security Question</Label>
                      <div className="relative">
                        <ShieldCheck className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 z-10" />
                        <Select
                          value={forgotSecurityQuestion}
                          onValueChange={setForgotSecurityQuestion}
                        >
                          <SelectTrigger className="pl-10 h-11 w-full border-pink-100 dark:border-gray-700 focus:border-pink-400 focus:ring-pink-400/30">
                            <SelectValue placeholder="Select your security question" />
                          </SelectTrigger>
                          <SelectContent>
                            {SECURITY_QUESTIONS.map((q) => (
                              <SelectItem key={q} value={q}>
                                {q}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="forgot-security-answer">Security Answer</Label>
                      <div className="relative">
                        <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <Input
                          id="forgot-security-answer"
                          type="text"
                          placeholder="Your answer"
                          value={forgotSecurityAnswer}
                          onChange={(e) => setForgotSecurityAnswer(e.target.value)}
                          className="pl-10 h-11 border-pink-100 dark:border-gray-700 focus:border-pink-400 focus:ring-pink-400/30"
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      disabled={isLoading}
                      className="w-full h-11 bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white font-semibold transition-all duration-300 shadow-md shadow-pink-200 dark:shadow-pink-900/30 active:scale-[0.98]"
                    >
                      {isLoading ? (
                        <div className="flex items-center gap-2">
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          Verifying...
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="h-4 w-4" />
                          Recover Password
                        </div>
                      )}
                    </Button>

                    <button
                      type="button"
                      onClick={() => switchView('login')}
                      className="w-full flex items-center justify-center gap-1 text-sm text-gray-500 dark:text-gray-400 hover:text-pink-500 transition-colors"
                    >
                      <ChevronLeft className="h-3 w-3" />
                      Back to Login
                    </button>
                  </>
                )}
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Footer */}
      <p className="mt-6 text-xs text-gray-400 dark:text-gray-600 text-center animate-fade-in-up" style={{ animationDelay: '0.3s' }}>
        By continuing, you agree to our Terms of Service &amp; Privacy Policy
      </p>
    </div>
  );
}
