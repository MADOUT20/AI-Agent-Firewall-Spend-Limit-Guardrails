import React, { useEffect, useState } from 'react';
import {
  Lock,
  Unlock,
  Check,
  X,
  Copy,
  Download,
  ArrowUpRight,
  SlidersHorizontal
} from 'lucide-react';

// Exact 1:1 pixel-block recreation of the user's square-bracketed curly brace smiley (24x21 grid)
function AgentGuardLogo({ className = 'w-6 h-5', accent = '#FF5500' }) {
  return (
    <svg
      viewBox="0 0 24 21"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      shapeRendering="crispEdges"
      aria-label="AgentGuard Logo"
      className={className}
    >
      <path
        d="M4 1H8V3H4V1ZM3 2H4V4H3V2ZM2 3H4V9H2V3ZM1 9H4V11H1V9ZM2 11H4V18H2V11ZM3 17H4V19H3V17ZM4 18H8V20H4V18Z"
        fill={accent}
      />
      <path
        d="M16 1H20V3H16V1ZM20 2H21V4H20V2ZM20 3H22V9H20V3ZM20 9H23V11H20V9ZM20 11H22V18H20V11ZM20 17H21V19H20V17ZM16 18H20V20H16V18Z"
        fill={accent}
      />
      <path
        d="M8 6H10V8H8V6ZM14 6H16V8H14V6ZM8 12H9V14H8V12ZM15 12H16V14H15V12ZM9 13H10V15H9V13ZM14 13H15V15H14V13ZM10 14H14V16H10V14Z"
        fill="#F4F4F5"
      />
    </svg>
  );
}

// Clean macOS-style sliding pill selector
function PillSelector({ options, value, onChange, orange = false, disabled = false }) {
  const activeIdx = options.findIndex((o) => o.value === value);
  return (
    <div
      className="relative inline-grid bg-[#111215] p-1 rounded-full border border-[#22242A] select-none"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-1 bottom-1 left-1 rounded-full transition-transform duration-300 ${
        activeIdx < 0 ? 'opacity-0' : ''
        }`}
        style={{
          width: `calc((100% - 8px) / ${options.length})`,
          transform: `translateX(${Math.max(activeIdx, 0) * 100}%)`,
          transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
          backgroundColor: orange ? '#FF5500' : '#23262E'
        }}
      />
      {options.map((opt) => {
        const active = activeIdx >= 0 && opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            disabled={disabled}
            onClick={() => onChange?.(opt.value)}
            className={`relative z-10 px-3 py-1 text-xs font-medium transition-colors duration-200 whitespace-nowrap ${
              disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
            } ${
              active
                ? orange
                  ? 'text-[#0D0E11] font-semibold'
                  : 'text-[#F4F4F5]'
                : 'text-[#7C818D] hover:text-[#D4D4D8]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

// Primary Circular Allowance Ring
function AllowanceRing({ spent, limit, vaultPaused }) {
  const configured = spent !== null && limit !== null && limit > 0;
  const pct = configured ? Math.min(100, Math.round((spent / limit) * 100)) : 0;
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (pct / 100) * circumference;

  const ringColor = vaultPaused
    ? '#FF5500'
    : pct >= 85
    ? '#FF5500'
    : '#F4F4F5';

  return (
    <div className="relative w-52 h-52 flex items-center justify-center shrink-0">
      <svg className="w-52 h-52 -rotate-90" viewBox="0 0 192 192">
        <circle
          cx="96"
          cy="96"
          r={radius}
          fill="none"
          stroke="#1C1E24"
          strokeWidth="10"
        />
        <circle
          cx="96"
          cy="96"
          r={radius}
          fill="none"
          stroke={ringColor}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{
            transition:
              'stroke-dashoffset 650ms cubic-bezier(0.22, 1, 0.36, 1), stroke 300ms ease'
          }}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[#7C818D]">
          {vaultPaused === null
            ? 'Wallet Not Connected'
            : vaultPaused
              ? 'Vault Locked'
              : 'Spent Today'}
        </span>
        <span className="text-3xl font-semibold tracking-tight text-[#F4F4F5] tabular-nums mt-0.5">
          {configured ? `$${spent.toFixed(0)}` : '—'}
        </span>
        <span className="text-xs text-[#7C818D] tabular-nums mt-0.5">
          {configured ? `of $${limit} daily cap` : 'Waiting for wallet integration'}
        </span>
      </div>
    </div>
  );
}

export default function App() {
  const apiBase = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

  // Vault & Policy State (kept focused and clean)
  const [vaultPaused, setVaultPaused] = useState(null);
  const [vaultBalance, setVaultBalance] = useState(null);
  const [dailySpent, setDailySpent] = useState(null);
  const [blockedTotal, setBlockedTotal] = useState(null);

  const [perTxCap, setPerTxCap] = useState(null);
  const [dailyLimit, setDailyLimit] = useState(null);
  const [strictAllowlist, setStrictAllowlist] = useState(null);
  const [walletConnected, setWalletConnected] = useState(false);

  // Allowlist Drawer State
  const [showAllowlist, setShowAllowlist] = useState(false);
  const [allowlist, setAllowlist] = useState([]);

  // Activity feed contains persisted backend records only.
  const [events, setEvents] = useState([]);
  const [expandedId, setExpandedId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [exported, setExported] = useState(false);
  const [apiStatus, setApiStatus] = useState('connecting');
  const [apiError, setApiError] = useState('');

  const applyServerState = (state) => {
    setVaultPaused(state.vaultPaused);
    setVaultBalance(state.vaultBalance);
    setDailySpent(state.dailySpent);
    setBlockedTotal(state.blockedTotal);
    setPerTxCap(state.policy?.perTxCap ?? null);
    setDailyLimit(state.policy?.dailyLimit ?? null);
    setStrictAllowlist(state.policy?.strictAllowlist ?? null);
    setWalletConnected(state.walletConnected);
    setAllowlist(state.allowlist);
    setEvents(state.activities);
  };

  const refreshState = async () => {
    try {
      const response = await fetch(`${apiBase}/api/state`);
      if (!response.ok) {
        throw new Error(`Backend returned ${response.status} while loading state.`);
      }
      applyServerState(await response.json());
      setApiStatus('connected');
      setApiError('');
      return true;
    } catch (error) {
      setApiStatus('unavailable');
      setApiError(error instanceof Error ? error.message : 'Could not connect to the backend.');
      return false;
    }
  };

  const apiRequest = async (path, options = {}) => {
    try {
      const response = await fetch(`${apiBase}${path}`, {
        ...options,
        headers: {
          ...(options.body ? { 'Content-Type': 'application/json' } : {}),
          ...options.headers
        }
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.detail || `Backend returned ${response.status}.`);
      }
      setApiError('');
      await refreshState();
      return data;
    } catch (error) {
      setApiStatus('unavailable');
      setApiError(error instanceof Error ? error.message : 'The backend request failed.');
      return null;
    }
  };

  useEffect(() => {
    refreshState();
  }, []);

  const handleExport = async () => {
    const data = await apiRequest('/api/export?format=json');
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agentguard-log-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExported(true);
    setTimeout(() => setExported(false), 1600);
  };

  const handleCopyHex = (id, hex) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(hex).catch(() => {});
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1400);
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#0D0E11] text-[#F4F4F5] font-sans antialiased selection:bg-[#FF5500] selection:text-[#0D0E11]">
      <style>{`
        .smooth-drawer {
          display: grid;
          grid-template-rows: 0fr;
          transition: grid-template-rows 340ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .smooth-drawer[data-open="true"] {
          grid-template-rows: 1fr;
        }
        .smooth-drawer-inner {
          overflow: hidden;
        }
      `}</style>

      {/* MINIMAL HEADER */}
      <header className="max-w-4xl mx-auto px-5 sm:px-8 pt-7 pb-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <AgentGuardLogo className="w-6 h-5 shrink-0" />
          <span className="text-base font-semibold tracking-tight text-[#F4F4F5]">
            AgentGuard
          </span>
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 text-[11px] ${
              apiStatus === 'connected' ? 'text-emerald-400' : 'text-[#7C818D]'
            }`}
            title={`Backend ${apiStatus}`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                apiStatus === 'connected' ? 'bg-emerald-400' : 'bg-[#7C818D]'
              }`}
            />
            API {apiStatus}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#7C818D] pl-2 border-l border-[#22242A]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#7C818D]" />
            {walletConnected ? (vaultPaused ? 'Paused' : 'Active') : 'Wallet not connected'}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            title="Download audit log as JSON"
            className="px-3 py-1.5 rounded-full text-xs text-[#9CA3AF] hover:text-[#F4F4F5] hover:bg-[#17191E] transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            {exported ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Saved</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Download Log</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled
            title="Connect and configure a wallet to control the vault"
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 flex items-center gap-1.5 cursor-not-allowed opacity-50 ${
              vaultPaused
                ? 'bg-[#F4F4F5] text-[#0D0E11]'
                : 'bg-[#FF5500] text-[#0D0E11] hover:bg-[#ff661a]'
            }`}
          >
            {vaultPaused ? (
              <>
                <Unlock className="w-3.5 h-3.5" strokeWidth={2.2} />
                <span>Unlock Vault</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" strokeWidth={2.2} />
                <span>Emergency Freeze</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* MAIN FLOWING CONTENT (NO HEAVY BOX GRIDS) */}
      <main className="max-w-4xl mx-auto px-5 sm:px-8 pb-20 space-y-11">
        {apiError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-4 rounded-xl border border-[#FF5500]/40 bg-[#FF5500]/10 px-4 py-3 text-xs text-[#F4F4F5]"
          >
            <span>Backend connection problem: {apiError}</span>
            <button
              type="button"
              onClick={refreshState}
              className="shrink-0 underline underline-offset-2 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}
        {!walletConnected && (
          <div className="rounded-xl border border-[#2A2D36] bg-[#13151A] px-4 py-3 text-xs text-[#9CA3AF]">
            Wallet and contract integration is pending. No sample transactions,
            balances, or vendor addresses are displayed, and payment controls are disabled.
          </div>
        )}
        {/* 1. HERO: CIRCULAR ALLOWANCE RING + VAULT FIGURES */}
        <section className="pt-4 pb-8 border-b border-[#1C1E24] flex flex-col sm:flex-row items-center justify-between gap-8">
          <AllowanceRing
            spent={dailySpent}
            limit={dailyLimit}
            vaultPaused={vaultPaused}
          />

          <div className="flex-1 w-full space-y-6 text-center sm:text-left">
            <div>
              <p className="text-xs text-[#7C818D]">Available Funds in Safe</p>
              <p className="text-4xl sm:text-5xl font-semibold tracking-tight text-[#F4F4F5] tabular-nums mt-1">
                {vaultBalance === null
                  ? 'Not connected'
                  : `$${vaultBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                {vaultBalance !== null && (
                  <span className="text-sm font-normal text-[#7C818D] ml-2">USDC</span>
                )}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-1 max-w-md mx-auto sm:mx-0">
              <div>
                <span className="text-xs text-[#7C818D] block">Instant Limit</span>
                <span className="text-base font-medium text-[#F4F4F5] tabular-nums mt-0.5 block">
                  {perTxCap === null ? '—' : `Up to $${perTxCap}`}
                </span>
              </div>
              <div>
                <span className="text-xs text-[#7C818D] block">Money Saved</span>
                <span className="text-base font-medium text-[#FF5500] tabular-nums mt-0.5 block">
                  {blockedTotal === null
                    ? '—'
                    : `$${blockedTotal.toLocaleString('en-US', { minimumFractionDigits: 0 })}`}
                </span>
              </div>
              <div>
                <span className="text-xs text-[#7C818D] block">Approved Vendors</span>
                <button
                  type="button"
                  onClick={() => setShowAllowlist((v) => !v)}
                  className="text-base font-medium text-[#F4F4F5] hover:text-[#FF5500] transition-colors inline-flex items-center gap-1.5 mt-0.5 cursor-pointer"
                >
                  <span>{allowlist.filter((d) => d.enabled).length} configured</span>
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#7C818D]" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* EXPANDABLE ALLOWLIST DRAWER (HIDDEN UNTIL CLICKED) */}
        <div className="smooth-drawer -mt-7" data-open={showAllowlist}>
          <div className="smooth-drawer-inner">
            <div className="py-5 border-b border-[#1C1E24] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#F4F4F5]">
                    Approved Vendors & Wallets
                  </p>
                  <p className="text-[11px] text-[#7C818D]">
                    Toggle which addresses the AI is allowed to pay
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllowlist(false)}
                  className="px-3 py-1 rounded-full bg-[#16181D] text-xs text-[#D4D4D8] hover:text-white cursor-pointer"
                >
                  Done
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {allowlist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled
                    className={`px-3 py-1.5 rounded-full text-xs border transition-all cursor-not-allowed opacity-60 flex items-center gap-2 ${
                      item.enabled
                        ? 'bg-[#15171C] border-[#2A2D36] text-[#F4F4F5]'
                        : 'bg-transparent border-[#1C1E24] text-[#5E626E]'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        item.enabled ? 'bg-[#FF5500]' : 'bg-[#3F424D]'
                      }`}
                    />
                    <span>{item.name}</span>
                    <span className="font-mono text-[11px] text-[#7C818D]">
                      {item.shortAddress}
                    </span>
                  </button>
                ))}
                {allowlist.length === 0 && (
                  <p className="text-xs text-[#7C818D]">
                    No destinations configured. The wallet integration owner can add them after connecting the contract.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 2. CLEAN INLINE GUARDRAILS BAR */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-6 pb-8 border-b border-[#1C1E24]">
          <div className="space-y-2">
            <div>
              <span className="text-xs font-medium text-[#F4F4F5] block">
                Auto-Approve Limit
              </span>
              <span className="text-[11px] text-[#7C818D] block">
                Payments above this ask you first
              </span>
            </div>
            <PillSelector
              value={perTxCap}
              disabled={!walletConnected}
              orange
              options={[
                { label: '$25', value: 25 },
                { label: '$50', value: 50 },
                { label: '$100', value: 100 }
              ]}
            />
          </div>

          <div className="space-y-2">
            <div>
              <span className="text-xs font-medium text-[#F4F4F5] block">
                24-Hour Budget
              </span>
              <span className="text-[11px] text-[#7C818D] block">
                Total the AI can spend per day
              </span>
            </div>
            <PillSelector
              value={dailyLimit}
              disabled={!walletConnected}
              options={[
                { label: '$150', value: 150 },
                { label: '$300', value: 300 },
                { label: '$500', value: 500 }
              ]}
            />
          </div>

          <div className="space-y-2">
            <div>
              <span className="text-xs font-medium text-[#F4F4F5] block">
                Who Can Be Paid
              </span>
              <span className="text-[11px] text-[#7C818D] block">
                Restrict payments to known vendors
              </span>
            </div>
            <PillSelector
              value={strictAllowlist}
              disabled={!walletConnected}
              options={[
                { label: 'Approved Only', value: true },
                { label: 'Anyone', value: false }
              ]}
            />
          </div>
        </section>

        {/* 3. WALLET INTEGRATION HANDOFF */}
        <section className="space-y-3">
          <p className="text-xs font-medium text-[#F4F4F5]">Payment actions are not enabled</p>
          <p className="text-xs text-[#7C818D]">
            Connect the deployed vault and authorized wallet before submitting prompts or
            transactions. No simulated payment results are shown.
          </p>
        </section>

        {/* 4. CLEAN EDITORIAL ACTIVITY LEDGER */}
        <section className="space-y-2">
          <div className="flex items-center justify-between pb-2">
            <h2 className="text-xs font-medium uppercase tracking-wider text-[#7C818D]">
              Payment History & Firewall Decisions
            </h2>
            <span className="text-xs text-[#5E626E]">
              Only records returned by the backend are displayed
            </span>
          </div>

          <div className="divide-y divide-[#1A1C22] border-t border-b border-[#1A1C22]">
            {events.length === 0 && (
              <p className="py-6 text-sm text-[#7C818D]">
                No activity records are available.
              </p>
            )}
            {events.map((ev) => {
              const isOpen = expandedId === ev.id;
              const isBlocked = ev.status === 'BLOCKED';
              const isPending = ev.status === 'PENDING';

              return (
                <div key={ev.id} className="py-4 transition-colors">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setExpandedId(isOpen ? null : ev.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setExpandedId(isOpen ? null : ev.id);
                      }
                    }}
                    className="flex items-center justify-between gap-4 cursor-pointer group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isBlocked
                            ? 'bg-[#FF5500]'
                            : isPending
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-[#F4F4F5] truncate group-hover:text-white">
                            {ev.title}
                          </span>
                          <span className="text-xs text-[#5E626E] hidden sm:inline">
                            • {ev.destinationName}
                          </span>
                        </div>
                        <p
                          className={`text-xs truncate mt-0.5 ${
                            isBlocked ? 'text-[#FF5500]' : 'text-[#7C818D]'
                          }`}
                        >
                          {ev.reason}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      {isPending && (
                        <div
                          className="flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            disabled
                            className="p-1.5 rounded-full bg-[#17191E] text-[#9CA3AF] cursor-not-allowed opacity-50"
                            title="Wallet integration is not configured"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled
                            className="px-3 py-1 rounded-full bg-[#F4F4F5] text-[#0D0E11] text-xs font-semibold cursor-not-allowed opacity-50"
                          >
                            Approve
                          </button>
                        </div>
                      )}

                      <div className="text-right">
                        <span
                          className={`text-sm font-medium tabular-nums block ${
                            isBlocked
                              ? 'text-[#5E626E] line-through'
                              : 'text-[#F4F4F5]'
                          }`}
                        >
                          ${ev.amount.toFixed(2)}
                        </span>
                        <span className="text-[11px] text-[#5E626E] tabular-nums">
                          {ev.timestamp}
                        </span>
                      </div>

                      <ArrowUpRight
                        className={`w-4 h-4 text-[#5E626E] transition-transform duration-200 ${
                          isOpen ? 'rotate-90 text-[#F4F4F5]' : ''
                        }`}
                      />
                    </div>
                  </div>

                  {/* Smooth Expandable Details */}
                  <div className="smooth-drawer" data-open={isOpen}>
                    <div className="smooth-drawer-inner">
                      <div className="pt-3.5 pl-5 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[#9CA3AF]">
                          <span>
                            Prompt: <span className="text-[#D4D4D8]">"{ev.agentPrompt}"</span>
                          </span>
                          <span className="font-mono text-[11px] text-[#7C818D]">
                            To: {ev.targetAddress}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-3 bg-[#121317] rounded-xl px-3.5 py-2.5 border border-[#1E2027]">
                          <code className="font-mono text-[11px] text-[#7C818D] truncate">
                            {ev.calldata}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleCopyHex(ev.id, ev.calldata)}
                            className="text-[11px] text-[#9CA3AF] hover:text-[#F4F4F5] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                          >
                            {copiedId === ev.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                <span className="text-emerald-400">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy hex</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}