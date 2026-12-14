import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { useApp } from '../context/MemberContext.tsx';
import { exportTransactionsToCsv, formatDateTime } from '../lib/format.ts';
import { Avatar } from '../components/ui/Avatar.tsx';

export function WalletPage() {
  const { activeMember, showToast } = useApp();

  const walletQuery = useQuery({
    queryKey: ['wallet', activeMember?.id],
    queryFn: () => api.getWallet(activeMember!.id),
    enabled: Boolean(activeMember?.id),
  });

  const wallet = walletQuery.data;

  const handleExportCsv = () => {
    if (!wallet || wallet.transactions.length === 0) {
      showToast('No transactions available to export.', 'warning');
      return;
    }
    exportTransactionsToCsv(wallet.memberName, wallet.transactions);
    showToast('Wallet ledger exported as CSV.', 'success');
  };

  return (
    <div className="space-y-4">
      {/* Header Deck */}
      <section className="deck-header flex flex-col gap-4 px-5 py-4.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-3xl font-extrabold leading-none tracking-[-0.05em] text-white sm:text-[2.2rem]">
            Credit Wallet
          </h1>
          <p className="mt-2 text-[13px] text-[#8E96A5]">
            Transparent credit balance and immutable transaction ledger persisted locally with full mathematical integrity.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={!wallet || wallet.transactions.length === 0}
          className="inline-flex items-center gap-2 rounded-[8px] border border-[#FF5A36] bg-[#FF5A36] px-4 py-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.04em] text-white shadow-[0_0_16px_rgba(255,90,54,0.18)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export CSV</span>
        </button>
      </section>

      {walletQuery.isLoading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-[10px] border border-white/[0.12] bg-[#14161C]"
            />
          ))}
        </div>
      )}

      {walletQuery.isError && (
        <div className="rounded-[10px] border border-[#FF5A5A]/30 bg-[#FF5A5A]/10 p-6 text-center text-sm text-[#FF5A5A]">
          Failed to load wallet information.
        </div>
      )}

      {wallet && activeMember && (
        <>
          {/* Balance Card & 4-Column Metric Strip */}
          <section className="rounded-[10px] border border-white/[0.12] bg-[#14161C] p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-white/[0.08] pb-4">
              <div className="flex items-center gap-3.5">
                <Avatar
                  name={activeMember.name}
                  src={activeMember.avatarUrl}
                  size="lg"
                />
                <div>
                  <div className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#8E96A5]">
                    Active Wallet Holder
                  </div>
                  <h2 className="font-display text-xl font-bold text-white">
                    {wallet.memberName}
                  </h2>
                </div>
              </div>

              <div className="inline-flex items-center gap-2 rounded-[6px] border border-[#10B981]/30 bg-[#10B981]/10 px-3 py-1.5 font-mono text-xs text-[#10B981] tabular-nums">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>
                  {wallet.startingBalance} + ({wallet.ledgerSum >= 0 ? `+${wallet.ledgerSum}` : wallet.ledgerSum}) ={' '}
                  <strong>{wallet.currentBalance} CC</strong>
                </span>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-[8px] border border-white/[0.08] bg-[#090A0D] p-4">
                <div className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#8E96A5]">
                  Current Balance
                </div>
                <div className="mt-2 font-display text-3xl font-extrabold text-[#00F0FF] tabular-nums">
                  {wallet.currentBalance}{' '}
                  <span className="font-mono text-xs font-semibold text-[#8E96A5]">CC</span>
                </div>
              </div>

              <div className="rounded-[8px] border border-white/[0.08] bg-[#090A0D] p-4">
                <div className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#8E96A5]">
                  Starting Balance
                </div>
                <div className="mt-2 font-display text-3xl font-extrabold text-white tabular-nums">
                  {wallet.startingBalance}
                </div>
              </div>

              <div className="rounded-[8px] border border-white/[0.08] bg-[#090A0D] p-4">
                <div className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#8E96A5]">
                  Total Earned
                </div>
                <div className="mt-2 font-display text-3xl font-extrabold text-[#10B981] tabular-nums">
                  +{wallet.earnedCredits}
                </div>
              </div>

              <div className="rounded-[8px] border border-white/[0.08] bg-[#090A0D] p-4">
                <div className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#8E96A5]">
                  Total Spent
                </div>
                <div className="mt-2 font-display text-3xl font-extrabold text-[#FF5A5A] tabular-nums">
                  -{wallet.spentCredits}
                </div>
              </div>
            </div>
          </section>

          {/* Chronological Transaction Ledger */}
          <section className="rounded-[10px] border border-white/[0.12] bg-[#14161C] overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Transaction Ledger
                </h2>
                <p className="text-xs text-[#8E96A5]">
                  Newest transactions first · Every balance change is recorded atomically.
                </p>
              </div>
              <span className="font-mono text-[11px] uppercase text-[#8E96A5] tabular-nums">
                {wallet.transactions.length}{' '}
                {wallet.transactions.length === 1 ? 'ENTRY' : 'ENTRIES'}
              </span>
            </div>

            {wallet.transactions.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <ReceiptText className="mx-auto h-9 w-9 text-[#8E96A5]/50" />
                <h3 className="mt-3 font-display text-base font-bold text-white">
                  No transactions yet
                </h3>
                <p className="mt-1 text-xs text-[#8E96A5]">
                  Your account starts with {wallet.startingBalance} credits. Book a session or complete a mentoring session to see entries here.
                </p>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.08] bg-[#090A0D] font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#8E96A5]">
                        <th className="px-5 py-3">Transaction ID</th>
                        <th className="px-4 py-3">Timestamp</th>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3">Related Session & Booking</th>
                        <th className="px-4 py-3">Description</th>
                        <th className="px-5 py-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {wallet.transactions.map((tx) => {
                        const isNegative = tx.amount < 0;
                        const isPositive = tx.amount > 0;
                        const TypeIcon =
                          tx.transactionType === 'Booking Deduction'
                            ? ArrowUpRight
                            : tx.transactionType === 'Cancellation Refund'
                              ? RefreshCw
                              : ArrowDownLeft;

                        return (
                          <tr
                            key={tx.id}
                            className="transition-colors hover:bg-[#1B1E26]/60"
                          >
                            <td className="px-5 py-3.5 font-mono text-xs text-[#8E96A5] tabular-nums">
                              <span title={tx.id}>{tx.id.slice(0, 8)}</span>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs text-[#F2F4F8] tabular-nums">
                              {formatDateTime(tx.createdAt)}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold ${
                                  isNegative
                                    ? 'text-[#FF5A5A]'
                                    : isPositive
                                      ? 'text-[#10B981]'
                                      : 'text-[#8E96A5]'
                                }`}
                              >
                                <TypeIcon className="h-3.5 w-3.5" />
                                {tx.transactionType}
                              </span>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="max-w-[240px] truncate text-xs font-semibold text-white">
                                {tx.skillTitle ?? '—'}
                              </div>
                              {tx.bookingCode && (
                                <div className="font-mono text-[11px] text-[#00F0FF] tabular-nums">
                                  {tx.bookingCode}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3.5 max-w-xs text-xs text-[#8E96A5]">
                              {tx.description}
                            </td>
                            <td
                              className={`px-5 py-3.5 text-right whitespace-nowrap font-mono text-sm font-bold tabular-nums ${
                                isNegative ? 'text-[#FF5A5A]' : 'text-[#10B981]'
                              }`}
                            >
                              {tx.amount > 0 ? `+${tx.amount}` : tx.amount}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="divide-y divide-white/[0.06] md:hidden">
                  {wallet.transactions.map((tx) => {
                    const isNegative = tx.amount < 0;
                    return (
                      <div key={tx.id} className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div
                              className={`font-mono text-[11px] font-semibold uppercase ${
                                isNegative ? 'text-[#FF5A5A]' : 'text-[#10B981]'
                              }`}
                            >
                              {tx.transactionType}
                            </div>
                            <div className="mt-0.5 text-sm font-semibold text-white">
                              {tx.skillTitle ?? 'Credit Adjustment'}
                            </div>
                          </div>
                          <span
                            className={`font-mono text-base font-bold tabular-nums ${
                              isNegative ? 'text-[#FF5A5A]' : 'text-[#10B981]'
                            }`}
                          >
                            {tx.amount > 0 ? `+${tx.amount}` : tx.amount}
                          </span>
                        </div>
                        <p className="text-xs text-[#8E96A5]">{tx.description}</p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10.5px] text-[#8E96A5]/75 tabular-nums">
                          <span>TX {tx.id.slice(0, 8)}</span>
                          {tx.bookingCode && (
                            <span className="text-[#00F0FF]">· {tx.bookingCode}</span>
                          )}
                          <span>· {formatDateTime(tx.createdAt)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
