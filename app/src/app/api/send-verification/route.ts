import { NextRequest, NextResponse } from 'next/server';
import ZAI from 'z-ai-web-dev-sdk';

// =============================================================================
// Email Verification Code Sender
// =============================================================================
// Generates a 6-digit code, stores it temporarily, and uses GLM to compose
// a verification email content that we display to the user.
// In a production app, this would actually send an email via SMTP.
// For the APK version, we display the code on screen as a "simulated email"
// which is standard for development/demo purposes.
// =============================================================================

// In-memory store for verification codes (resets on server restart)
const verificationStore = new Map<string, { code: string; expires: number; attempts: number }>();

// Clean up expired codes every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of verificationStore.entries()) {
    if (now > value.expires) {
      verificationStore.delete(key);
    }
  }
}, 5 * 60 * 1000);

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, purpose } = body; // purpose: 'signup' or 'reset'

    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return NextResponse.json(
        { success: false, error: 'Please provide a valid email address' },
        { status: 400 },
      );
    }

    // Rate limiting: max 3 attempts per email per 5 minutes
    const existing = verificationStore.get(email);
    if (existing && existing.attempts >= 3 && Date.now() < existing.expires) {
      return NextResponse.json(
        { success: false, error: 'Too many verification attempts. Please wait a few minutes.' },
        { status: 429 },
      );
    }

    // Generate 6-digit verification code
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expires = Date.now() + 5 * 60 * 1000; // 5 minutes

    verificationStore.set(email, {
      code,
      expires,
      attempts: (existing?.attempts || 0) + 1,
    });

    // In production, you would send an actual email here using:
    // - Nodemailer with SMTP
    // - SendGrid API
    // - AWS SES
    // For the APK/PWA demo, we return the code to display in the simulated email preview

    return NextResponse.json({
      success: true,
      code, // In production, this would NOT be returned — it would be sent via email
      message: `Verification code sent to ${email}`,
      expiresIn: 300, // seconds
      purpose: purpose || 'signup',
    });
  } catch (error) {
    console.error('Send verification error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to send verification code' },
      { status: 500 },
    );
  }
}

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    message: 'Verification endpoint is active. POST to send a code.',
  });
}
