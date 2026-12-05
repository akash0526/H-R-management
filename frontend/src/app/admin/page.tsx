'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Shield, CheckCircle2, XCircle, Flag, RefreshCw } from 'lucide-react';
import { buildApiUrl } from '@/lib/api';
import { useAuthUser } from '@/lib/useAuthUser';

interface AdminClaim {
  id: string;
  place_id: string;
  user_id: string;
  role: string;
  phone: string;
  notes?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  places?: {
    id: string;
    name: string;
    slug: string;
    category: string;
    city: string;
    is_claimed: boolean;
    is_verified: boolean;
  } | null;
}

interface AdminReport {
  id: string;
  place_id: string;
  reason: string;
  details?: string | null;
  status: 'open' | 'resolved';
  created_at: string;
  places?: {
    id: string;
    name: string;
    slug: string;
    category: string;
    city: string;
  } | null;
}

export default function AdminDashboardPage() {
  const { user, accessToken, isAdmin, loading: authLoading } = useAuthUser();

  const [claims, setClaims] = useState<AdminClaim[]>([]);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(buildApiUrl('/api/admin/overview'), {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Access denied (${res.status})`);
      }
      setClaims(data.claims || []);
      setReports(data.reports || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load moderation queue.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    if (!authLoading && accessToken) {
      void loadQueue();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, accessToken, loadQueue]);

  const handleClaimAction = async (claimId: string, action: 'approve' | 'reject') => {
    if (!accessToken) return;
    const verb = action === 'approve' ? 'approve this claim and make the user the owner' : 'reject this claim';
    if (!window.confirm(`Are you sure you want to ${verb}?`)) return;
    setBusyId(claimId);
    setError(null);
    try {
      const res = await fetch(buildApiUrl(`/api/admin/claims/${claimId}/${action}`), {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || `Failed to ${action} claim.`);
        return;
      }
      await loadQueue();
    } catch {
      setError(`Network error while attempting to ${action} claim.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleReportStatus = async (reportId: string, status: 'open' | 'resolved') => {
    if (!accessToken) return;
    if (status === 'resolved' && !window.confirm('Mark this report as resolved?')) return;
    setBusyId(reportId);
    setError(null);
    try {
      const res = await fetch(buildApiUrl(`/api/admin/reports/${reportId}`), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Failed to update report status.');
        return;
      }
      await loadQueue();
    } catch {
      setError('Network error while updating report.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 pb-16">
      <header className="bg-white border-b border-stone-200 px-4 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-700"
          >
            <ArrowLeft className="w-4 h-4" />
            Discover
          </Link>
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-800">
            <Shield className="w-4 h-4" />
            Operator Moderation Queue
          </span>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-4 mt-4 space-y-6">
        {authLoading || loading ? (
          <p className="text-sm text-stone-500">Loading moderation dashboard...</p>
        ) : !user ? (
          <div className="p-8 text-center bg-white rounded-2xl border border-stone-200 space-y-3">
            <p className="text-base font-bold text-stone-800">Operator Sign-In Required</p>
            <Link
              href="/login"
              className="inline-flex px-4 py-2 rounded-full bg-stone-900 text-white text-sm font-semibold"
            >
              Sign In
            </Link>
          </div>
        ) : !isAdmin && error ? (
          <div className="p-8 text-center bg-white rounded-2xl border border-stone-200 space-y-2">
            <p className="text-base font-bold text-stone-800">Admin Access Restricted</p>
            <p className="text-xs text-stone-500">
              Your account ({user.email || user.id}) does not match the configured{' '}
              <code className="bg-stone-100 px-1 py-0.5 rounded">ADMIN_USER_ID</code>.
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-xl font-bold text-stone-900">Claims & Place Reports</h1>
                <p className="text-xs text-stone-500">
                  Verify claimants via WhatsApp/phone before approving ownership.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadQueue()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Ownership Claims */}
              <section className="space-y-3">
                <h2 className="text-sm font-bold text-stone-800">
                  Ownership Claims ({claims.filter((c) => c.status === 'pending').length} pending)
                </h2>
                {claims.length === 0 ? (
                  <div className="p-6 bg-white rounded-2xl border border-stone-200 text-xs text-stone-500 text-center">
                    No ownership claims submitted yet.
                  </div>
                ) : (
                  claims.map((claim) => (
                    <div
                      key={claim.id}
                      className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          {claim.places ? (
                            <Link
                              href={`/places/${claim.places.slug}`}
                              className="text-sm font-bold text-stone-900 hover:underline"
                            >
                              {claim.places.name} ({claim.places.city})
                            </Link>
                          ) : (
                            <p className="text-sm font-bold text-stone-900">{claim.place_id}</p>
                          )}
                          <p className="text-xs text-stone-500">
                            Role: <span className="font-medium capitalize">{claim.role}</span> •
                            Phone: <span className="font-semibold text-stone-800">{claim.phone}</span>
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full capitalize ${
                            claim.status === 'approved'
                              ? 'bg-emerald-50 text-emerald-700'
                              : claim.status === 'rejected'
                              ? 'bg-stone-100 text-stone-500'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {claim.status}
                        </span>
                      </div>

                      {claim.notes && (
                        <p className="text-xs text-stone-600 bg-stone-50 p-2 rounded-lg">
                          {claim.notes}
                        </p>
                      )}

                      {claim.status === 'pending' && (
                        <div className="flex gap-2 pt-2 border-t border-stone-100">
                          <button
                            type="button"
                            disabled={busyId === claim.id}
                            onClick={() => void handleClaimAction(claim.id, 'approve')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve & Verify
                          </button>
                          <button
                            type="button"
                            disabled={busyId === claim.id}
                            onClick={() => void handleClaimAction(claim.id, 'reject')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 text-stone-700 text-xs font-medium hover:bg-stone-50 disabled:opacity-50 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </section>

              {/* Place Reports */}
              <section className="space-y-3">
                <h2 className="text-sm font-bold text-stone-800 flex items-center gap-1.5">
                  <Flag className="w-3.5 h-3.5 text-rose-600" />
                  Place Reports ({reports.filter((r) => r.status === 'open').length} open)
                </h2>
                {reports.length === 0 ? (
                  <div className="p-6 bg-white rounded-2xl border border-stone-200 text-xs text-stone-500 text-center">
                    No place reports submitted yet.
                  </div>
                ) : (
                  reports.map((report) => (
                    <div
                      key={report.id}
                      className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          {report.places ? (
                            <Link
                              href={`/places/${report.places.slug}`}
                              className="text-sm font-bold text-stone-900 hover:underline"
                            >
                              {report.places.name} ({report.places.city})
                            </Link>
                          ) : (
                            <p className="text-sm font-bold text-stone-900">{report.place_id}</p>
                          )}
                          <p className="text-xs font-medium text-rose-700 mt-0.5">{report.reason}</p>
                        </div>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full capitalize ${
                            report.status === 'resolved'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {report.status}
                        </span>
                      </div>

                      {report.details && (
                        <p className="text-xs text-stone-600 bg-stone-50 p-2 rounded-lg">
                          {report.details}
                        </p>
                      )}

                      <div className="flex gap-2 pt-2 border-t border-stone-100">
                        {report.status === 'open' ? (
                          <button
                            type="button"
                            disabled={busyId === report.id}
                            onClick={() => void handleReportStatus(report.id, 'resolved')}
                            className="px-3 py-1 rounded-lg bg-stone-900 text-white text-xs font-medium hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
                          >
                            Mark Resolved
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === report.id}
                            onClick={() => void handleReportStatus(report.id, 'open')}
                            className="px-3 py-1 rounded-lg border border-stone-300 text-stone-600 text-xs font-medium hover:bg-stone-50 disabled:opacity-50 cursor-pointer"
                          >
                            Reopen
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
