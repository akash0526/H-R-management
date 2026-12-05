'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, LogOut, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuthUser } from '@/lib/useAuthUser';

export default function LoginPage() {
  const router = useRouter();
  const { user, signOut } = useAuthUser();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);

    try {
      if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setFeedback({
          type: 'success',
          text: 'If an account exists for that email, a password reset link has been sent.',
        });
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (data.session) {
          // Email confirmation is disabled: the user is already signed in.
          router.push('/');
          return;
        }
        setFeedback({
          type: 'success',
          text: 'Account created! Check your email inbox if confirmation is enabled.',
        });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push('/');
      }
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Authentication failed.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setFeedback(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/` },
    });
    if (error) {
      setFeedback({ type: 'error', text: error.message });
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col">
      <header className="bg-white border-b border-stone-200 px-4 py-3">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-700"
          >
            <ArrowLeft className="w-4 h-4" />
            Discover
          </Link>
          <span className="text-sm font-bold text-rose-600">YatraPulse</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl border border-stone-200 p-6 shadow-sm space-y-5">
          {user ? (
            <div className="space-y-4 text-center">
              <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
              <div>
                <h1 className="text-lg font-bold text-stone-900">Signed In</h1>
                <p className="text-xs text-stone-500 mt-1">{user.email || user.id}</p>
              </div>
              <div className="flex flex-col gap-2">
                <Link
                  href="/"
                  className="w-full py-2.5 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700"
                >
                  Continue to Discover
                </Link>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-stone-300 text-stone-700 text-sm font-medium hover:bg-stone-50 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            </div>
          ) : (
            <>
              <div>
                <h1 className="text-xl font-bold text-stone-900">
                  {mode === 'signup'
                    ? 'Create an Account'
                    : mode === 'reset'
                    ? 'Reset Your Password'
                    : 'Welcome Back'}
                </h1>
                <p className="text-xs text-stone-500 mt-1">
                  Sign in to save Trip Boards, claim your listing, or manage your business page.
                </p>
              </div>

              {mode !== 'reset' && (
                <>
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    className="w-full py-2.5 rounded-xl border border-stone-300 bg-white text-sm font-semibold text-stone-800 hover:bg-stone-50 cursor-pointer"
                  >
                    Continue with Google
                  </button>

                  <div className="flex items-center gap-2 text-xs text-stone-400">
                    <span className="flex-1 h-px bg-stone-200" />
                    or
                    <span className="flex-1 h-px bg-stone-200" />
                  </div>
                </>
              )}

              <form onSubmit={handleSubmit} className="space-y-3">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
                {mode !== 'reset' && (
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password (min 6 characters)"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                  />
                )}

                {feedback && (
                  <p
                    className={`text-xs p-2.5 rounded-xl ${
                      feedback.type === 'success'
                        ? 'text-emerald-800 bg-emerald-50 border border-emerald-200'
                        : 'text-red-700 bg-red-50 border border-red-200'
                    }`}
                  >
                    {feedback.text}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                >
                  {loading
                    ? 'Please wait...'
                    : mode === 'signup'
                    ? 'Sign Up'
                    : mode === 'reset'
                    ? 'Send Reset Link'
                    : 'Sign In'}
                </button>
              </form>

              <div className="text-xs text-center text-stone-500 space-y-1.5">
                {mode === 'signin' && (
                  <p>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setFeedback(null);
                      }}
                      className="text-stone-600 hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </p>
                )}
                <p>
                  {mode === 'signup'
                    ? 'Already have an account?'
                    : mode === 'reset'
                    ? 'Remembered your password?'
                    : "Don't have an account?"}{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode(mode === 'signup' || mode === 'reset' ? 'signin' : 'signup');
                      setFeedback(null);
                    }}
                    className="text-rose-600 font-semibold hover:underline cursor-pointer"
                  >
                    {mode === 'signup' || mode === 'reset' ? 'Sign In' : 'Sign Up'}
                  </button>
                </p>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
