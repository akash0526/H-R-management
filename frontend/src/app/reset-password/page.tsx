'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';

type Phase = 'checking' | 'ready' | 'invalid' | 'done';

/**
 * Landing page for the password-reset email link. Supabase exchanges the link for a
 * recovery session (PASSWORD_RECOVERY event); only then can the password be changed.
 */
export default function ResetPasswordPage() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('checking');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY' || (session && event === 'SIGNED_IN')) {
        setPhase((current) => (current === 'done' ? current : 'ready'));
      }
    });

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      if (data.session) {
        setPhase((current) => (current === 'checking' ? 'ready' : current));
      }
    });

    // If no recovery session appears shortly, the link is expired or already used.
    const timeout = window.setTimeout(() => {
      if (!mounted) return;
      setPhase((current) => (current === 'checking' ? 'invalid' : current));
    }, 4000);

    return () => {
      mounted = false;
      window.clearTimeout(timeout);
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Use at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setSubmitting(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setPhase('done');
    window.setTimeout(() => router.push('/'), 1500);
  };

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col">
      <header className="bg-white border-b border-stone-200 px-4 py-3">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <Link href="/login" className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-700">
            <ArrowLeft className="w-4 h-4" />
            Sign in
          </Link>
          <span className="text-sm font-bold text-rose-600">YatraPulse</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl border border-stone-200 p-6 shadow-sm space-y-5">
          {phase === 'checking' && <p className="text-sm text-stone-500 text-center">Checking your reset link...</p>}

          {phase === 'invalid' && (
            <div className="space-y-3 text-center">
              <h1 className="text-lg font-bold text-stone-900">This reset link is invalid or has expired</h1>
              <p className="text-sm text-stone-500">Request a new password reset email from the sign-in page.</p>
              <Link href="/login" className="inline-flex px-4 py-2 rounded-full bg-rose-600 text-white text-sm font-semibold">
                Back to sign in
              </Link>
            </div>
          )}

          {phase === 'done' && (
            <div className="space-y-3 text-center">
              <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
              <h1 className="text-lg font-bold text-stone-900">Password updated</h1>
              <p className="text-sm text-stone-500">Taking you to Discover...</p>
            </div>
          )}

          {phase === 'ready' && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-stone-900">Choose a new password</h1>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-stone-700">New password</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-stone-700">Confirm new password</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </label>
              {error && <p className="text-sm text-rose-600">{error}</p>}
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Save new password'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
