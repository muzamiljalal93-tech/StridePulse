import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  QrCode,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { apiRequest } from '../lib/api';
import type {
  SubscriptionPlan,
  UpiAppId,
  UpiConfigResponse,
  UpiPaymentRecord,
  UserProfile,
} from '../types';

interface SubscriptionModalProps {
  open: boolean;
  user: UserProfile;
  onUpdated: (user: UserProfile) => void;
  onClose: () => void;
}

type ModalStep = 'plans' | 'upi_checkout' | 'receipt';

const ALLOWED_UPI_SCHEMES = new Set(['upi:', 'tez:', 'phonepe:', 'paytmmp:', 'bhim:']);

function buildAppSpecificUri(baseUpiUri: string, appId: UpiAppId): string {
  if (!baseUpiUri) return '#';
  const queryIndex = baseUpiUri.indexOf('?');
  if (queryIndex === -1) return '#';
  const query = baseUpiUri.slice(queryIndex + 1);
  let candidate = `upi://pay?${query}`;
  if (appId === 'gpay') candidate = `tez://upi/pay?${query}`;
  else if (appId === 'phonepe') candidate = `phonepe://pay?${query}`;
  else if (appId === 'paytm') candidate = `paytmmp://pay?${query}`;
  else if (appId === 'bhim') candidate = `bhim://upi/pay?${query}`;

  try {
    const parsed = new URL(candidate);
    if (!ALLOWED_UPI_SCHEMES.has(parsed.protocol)) return '#';
    return candidate;
  } catch {
    return '#';
  }
}

const UPI_APP_OPTIONS: Array<{ id: UpiAppId; label: string; subtitle: string }> = [
  { id: 'any_upi', label: 'Any UPI App', subtitle: 'Default system chooser' },
  { id: 'gpay', label: 'Google Pay', subtitle: 'GPay / Tez intent' },
  { id: 'phonepe', label: 'PhonePe', subtitle: 'Direct app launch' },
  { id: 'paytm', label: 'Paytm', subtitle: 'Direct app launch' },
  { id: 'bhim', label: 'BHIM UPI', subtitle: 'NPCI BHIM app' },
];

export const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  open,
  user,
  onUpdated,
  onClose,
}) => {
  const [step, setStep] = useState<ModalStep>('plans');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [config, setConfig] = useState<UpiConfigResponse | null>(null);
  const [activePayment, setActivePayment] = useState<UpiPaymentRecord | null>(null);
  const [upiUri, setUpiUri] = useState('');
  const [selectedApp, setSelectedApp] = useState<UpiAppId>('any_upi');
  const [payerVpa, setPayerVpa] = useState('');
  const [utrNumber, setUtrNumber] = useState('');
  const [copiedVpa, setCopiedVpa] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState<UpiPaymentRecord | null>(null);

  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open) {
      setStep('plans');
      setErrorMsg('');
      setActivePayment(null);
      setReceiptPayment(null);
      setUtrNumber('');
      setCopiedVpa(false);
      return;
    }

    let cancelled = false;
    apiRequest<UpiConfigResponse>('/api/payments/upi/config')
      .then((data) => {
        if (!cancelled) setConfig(data);
      })
      .catch(() => {
        // Non-fatal; checkout creation returns full URI as well
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (step !== 'upi_checkout' || !upiUri || !qrCanvasRef.current) return;
    QRCode.toCanvas(
      qrCanvasRef.current,
      upiUri,
      {
        width: 196,
        margin: 1,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      },
      () => {
        // Canvas rendered
      }
    );
  }, [step, upiUri]);

  const appLaunchHref = useMemo(() => buildAppSpecificUri(upiUri, selectedApp), [upiUri, selectedApp]);

  if (!open) return null;

  const updateDirectPlan = async (plan: 'plus_trial' | 'cancelled') => {
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/subscription/update', {
        method: 'POST',
        body: JSON.stringify({ plan }),
      });
      onUpdated(res.user);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update subscription.');
    } finally {
      setBusy(false);
    }
  };

  const startUpiCheckout = async (plan: 'plus_monthly' | 'pro_monthly') => {
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<{ payment: UpiPaymentRecord; upiUri: string }>(
        '/api/payments/upi/create',
        {
          method: 'POST',
          body: JSON.stringify({
            plan,
            upiApp: selectedApp,
            payerVpa: payerVpa.trim() || undefined,
          }),
        }
      );
      setActivePayment(res.payment);
      setUpiUri(res.upiUri);
      setStep('upi_checkout');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to initialize UPI checkout.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyMerchantVpa = async () => {
    const vpa = activePayment?.merchant_vpa || config?.merchantVpa;
    if (!vpa) return;
    try {
      await navigator.clipboard.writeText(vpa);
      setCopiedVpa(true);
      setTimeout(() => setCopiedVpa(false), 2000);
    } catch {
      setErrorMsg('Copy failed — please select and copy the UPI ID manually.');
    }
  };

  const handleConfirmUpiPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePayment) return;
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await apiRequest<{ payment: UpiPaymentRecord; user: UserProfile }>(
        '/api/payments/upi/verify',
        {
          method: 'POST',
          body: JSON.stringify({
            paymentId: activePayment.id,
            utrNumber: utrNumber.trim(),
            payerVpa: payerVpa.trim() || undefined,
          }),
        }
      );
      onUpdated(res.user);
      setReceiptPayment(res.payment);
      setStep('receipt');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not verify UPI reference number.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:rounded-3xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {step === 'upi_checkout' && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setStep('plans');
                }}
                aria-label="Back to plan selection"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                {step === 'upi_checkout'
                  ? 'Pay with Any UPI App'
                  : step === 'receipt'
                    ? 'UPI Payment Verified'
                    : 'StridePulse Membership'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {step === 'upi_checkout'
                  ? 'Scan QR, launch GPay/PhonePe/Paytm/BHIM, or pay using any bank UPI ID.'
                  : step === 'receipt'
                    ? 'Your subscription has been activated across your devices.'
                    : 'Every new athlete starts with a 30-day free trial. Plans start at ₹20/month via any UPI.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close subscription modal"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {errorMsg}
          </div>
        )}

        {step === 'plans' && (
          <>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/80 px-4 py-2.5 text-xs dark:border-sky-900/50 dark:bg-sky-950/40">
              <div className="flex items-center gap-2 font-medium text-sky-900 dark:text-sky-200">
                <QrCode className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>Accepted: Google Pay, PhonePe, Paytm, BHIM, Amazon Pay &amp; any UPI QR/ID</span>
              </div>
              <span className="font-mono text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                0% fee · INR
              </span>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col justify-between rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
                <div>
                  <p className="text-xs font-medium text-sky-600 dark:text-sky-400">For everyday athletes</p>
                  <h3 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                    StridePulse Plus
                  </h3>
                  <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                    ₹20 <span className="text-xs font-normal text-slate-500">/ month</span>
                  </p>
                  <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
                    Includes 30-day free trial ({user.trialDaysRemaining} days remaining on account)
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                      <span>Daily workouts, steps, hydration &amp; recovery logs</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                      <span>Apple Watch, Fitbit &amp; BLE heart rate sync</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                      <span>Offline sync queue &amp; cross-device cloud backup</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                      <span>Friends leaderboard &amp; weekly trend analytics</span>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  disabled={busy || user.subscriptionPlan === 'plus_monthly'}
                  onClick={() => void startUpiCheckout('plus_monthly')}
                  className="mt-6 min-h-[44px] w-full rounded-xl bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                >
                  {user.subscriptionPlan === 'plus_monthly'
                    ? 'Active Plan (Plus)'
                    : 'Pay ₹20/mo via Any UPI'}
                </button>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-950/60">
                <div>
                  <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    For endurance &amp; coaching
                  </p>
                  <h3 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                    StridePulse Pro Coach
                  </h3>
                  <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                    ₹99 <span className="text-xs font-normal text-slate-500">/ month</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    30-day free trial included · Switch anytime
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                      <span>Everything in StridePulse Plus</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                      <span>Unlimited Gemini-powered periodized workout plans</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                      <span>30-day deep heart-rate &amp; HRV trend diagnostics</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                      <span>Full JSON cloud archive exports across devices</span>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  disabled={busy || user.subscriptionPlan === 'pro_monthly'}
                  onClick={() => void startUpiCheckout('pro_monthly')}
                  className="mt-6 min-h-[44px] w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                >
                  {user.subscriptionPlan === 'pro_monthly'
                    ? 'Active Plan (Pro)'
                    : 'Pay ₹99/mo via Any UPI'}
                </button>
              </div>
            </div>

            {config && config.recentPayments.length > 0 && (
              <div className="mt-5 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                <h4 className="font-display text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Recent UPI Transactions
                </h4>
                <div className="mt-2 divide-y divide-slate-100 text-xs dark:divide-slate-800">
                  {config.recentPayments.slice(0, 4).map((p) => (
                    <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div>
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {p.transaction_ref}
                        </span>
                        <span className="ml-2 text-slate-500 dark:text-slate-400">
                          {p.plan === 'pro_monthly' ? 'Pro Coach' : 'Plus'} · ₹{p.amount_inr}
                        </span>
                        {p.utr_number && (
                          <span className="ml-2 font-mono text-[11px] text-slate-500">
                            UTR: {p.utr_number}
                          </span>
                        )}
                      </div>
                      <span
                        className={`font-mono text-[11px] font-semibold capitalize ${
                          p.status === 'confirmed' || p.status === 'submitted'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : p.status === 'flagged'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {p.status === 'submitted' ? 'Active (UTR submitted)' : p.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              {user.subscriptionPlan === 'cancelled' && user.trialDaysRemaining > 0 ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void updateDirectPlan('plus_trial')}
                  className="min-h-[40px] rounded-xl border border-emerald-300 px-3.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                >
                  Resume 30-Day Free Trial ({user.trialDaysRemaining}d left)
                </button>
              ) : (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Instant activation upon UPI UTR confirmation
                </span>
              )}

              {user.subscriptionPlan !== 'cancelled' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void updateDirectPlan('cancelled')}
                  className="min-h-[40px] px-3 text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400"
                >
                  Cancel subscription
                </button>
              )}
            </div>
          </>
        )}

        {step === 'upi_checkout' && activePayment && (
          <div className="mt-5 space-y-5">
            {/* Order Summary Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activePayment.plan === 'pro_monthly' ? 'StridePulse Pro Coach' : 'StridePulse Plus'} · Monthly
                </p>
                <p className="mt-0.5 font-mono text-xs text-slate-700 dark:text-slate-300">
                  Ref: {activePayment.transaction_ref}
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  ₹{activePayment.amount_inr}.00
                </p>
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400">No gateway surcharge</p>
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-12">
              {/* Left: Universal Scannable UPI QR */}
              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 p-5 text-center md:col-span-5 dark:border-slate-800">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Scan with Any UPI App
                </span>
                <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                  <canvas
                    ref={qrCanvasRef}
                    aria-label="Universal UPI Payment QR Code"
                    className="h-[196px] w-[196px]"
                  />
                </div>
                <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
                  Payee: <span className="font-semibold text-slate-800 dark:text-slate-200">{activePayment.merchant_name}</span>
                </p>
                <div className="mt-1.5 flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950">
                  <span className="font-mono text-xs text-slate-800 dark:text-slate-200">
                    {activePayment.merchant_vpa}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyMerchantVpa()}
                    aria-label="Copy merchant UPI ID"
                    className="rounded p-1 text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950"
                  >
                    {copiedVpa ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {/* Right: Open Any App + Optional VPA + UTR Confirm */}
              <div className="space-y-4 md:col-span-7">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Choose UPI App to Launch on Mobile
                  </label>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {UPI_APP_OPTIONS.map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => setSelectedApp(app.id)}
                        className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                          selectedApp === app.id
                            ? 'border-sky-600 bg-sky-50 text-sky-900 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-100'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
                        }`}
                      >
                        <p className="text-xs font-semibold">{app.label}</p>
                        <p className="text-[10px] opacity-75">{app.subtitle}</p>
                      </button>
                    ))}
                  </div>

                  <a
                    href={appLaunchHref}
                    className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 text-xs font-semibold text-white hover:bg-sky-700"
                  >
                    <Smartphone className="h-4 w-4" />
                    <span>
                      Pay ₹{activePayment.amount_inr} in{' '}
                      {UPI_APP_OPTIONS.find((a) => a.id === selectedApp)?.label ?? 'UPI App'}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                <form onSubmit={handleConfirmUpiPayment} className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                  <div>
                    <label htmlFor="payer-vpa" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Your UPI ID (optional, for receipt)
                    </label>
                    <input
                      id="payer-vpa"
                      type="text"
                      value={payerVpa}
                      onChange={(e) => setPayerVpa(e.target.value)}
                      placeholder="yourname@okaxis or 9876543210@ybl"
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label htmlFor="utr-number" className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Enter 12-Digit UPI Reference / UTR Number
                    </label>
                    <input
                      id="utr-number"
                      type="text"
                      required
                      minLength={12}
                      maxLength={22}
                      value={utrNumber}
                      onChange={(e) => setUtrNumber(e.target.value.toUpperCase())}
                      placeholder="e.g. 433219847210"
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm tracking-wider text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      After completing payment in GPay, PhonePe, Paytm, BHIM, or your bank app, paste the 12-digit UTR / UPI Ref ID to activate immediately.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={busy || utrNumber.trim().length < 12}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>{busy ? 'Activating Plan...' : 'Confirm UPI Payment & Activate'}</span>
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {step === 'receipt' && receiptPayment && (
          <div className="mt-5 space-y-4">
            <div className="flex flex-col items-center rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center dark:border-emerald-900/50 dark:bg-emerald-950/30">
              <CheckCircle2 className="h-10 w-10 text-emerald-600 dark:text-emerald-400" />
              <h3 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">
                {receiptPayment.plan === 'pro_monthly' ? 'StridePulse Pro Coach' : 'StridePulse Plus'} Active
              </h3>
              <p className="mt-1 font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                ₹{receiptPayment.amount_inr}.00 Paid via UPI
              </p>

              <div className="mt-4 w-full max-w-md space-y-2 rounded-xl border border-emerald-200 bg-white p-4 text-left text-xs dark:border-emerald-900/40 dark:bg-slate-900">
                <div className="flex justify-between">
                  <span className="text-slate-500">Transaction Ref</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {receiptPayment.transaction_ref}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">UTR / UPI Ref</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {receiptPayment.utr_number}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Paid To</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">
                    {receiptPayment.merchant_vpa}
                  </span>
                </div>
                {receiptPayment.payer_vpa && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Payer UPI ID</span>
                    <span className="font-mono text-slate-900 dark:text-slate-100">
                      {receiptPayment.payer_vpa}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] w-full rounded-xl bg-slate-900 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
            >
              Return to StridePulse
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
