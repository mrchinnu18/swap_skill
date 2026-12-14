import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Star,
  XCircle,
} from 'lucide-react';
import { api, type LearnerBookingDTO } from '../lib/api.ts';
import { useApp } from '../context/MemberContext.tsx';
import {
  formatDateTime,
  formatSessionDate,
  formatSessionTime,
} from '../lib/format.ts';
import { Avatar } from '../components/ui/Avatar.tsx';
import { ConfirmDialog, Modal } from '../components/ui/Modal.tsx';
import { StarSelector } from '../components/ui/StarRating.tsx';

type SessionTab = 'Upcoming' | 'Completed' | 'Cancelled';

export function SessionsPage() {
  const { activeMember, showToast } = useApp();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<SessionTab>('Upcoming');
  const [cancelTarget, setCancelTarget] = useState<LearnerBookingDTO | null>(null);
  const [rateTarget, setRateTarget] = useState<LearnerBookingDTO | null>(null);
  const [ratingValue, setRatingValue] = useState<number>(5);
  const [ratingComment, setRatingComment] = useState<string>('');

  const bookingsQuery = useQuery({
    queryKey: ['learner-bookings', activeMember?.id],
    queryFn: () => api.getLearnerBookings(activeMember!.id),
    enabled: Boolean(activeMember?.id),
  });

  const bookings = bookingsQuery.data?.bookings ?? [];

  const grouped = useMemo(() => {
    return {
      Upcoming: bookings.filter((b) => b.status === 'Booked'),
      Completed: bookings.filter((b) => b.status === 'Completed'),
      Cancelled: bookings.filter((b) => b.status === 'Cancelled'),
    };
  }, [bookings]);

  const cancelMutation = useMutation({
    mutationFn: (bookingId: string) =>
      api.cancelBooking(activeMember!.id, bookingId),
    onSuccess: async (data) => {
      setCancelTarget(null);
      await queryClient.invalidateQueries();
      showToast(data.message, 'success');
    },
    onError: (err) => {
      showToast(
        err instanceof Error ? err.message : 'Failed to cancel session.',
        'error',
      );
    },
  });

  const reviewMutation = useMutation({
    mutationFn: () => {
      if (!activeMember || !rateTarget) {
        throw new Error('Missing booking context.');
      }
      return api.submitReview(activeMember.id, rateTarget.id, {
        rating: ratingValue,
        comment: ratingComment.trim() || undefined,
      });
    },
    onSuccess: async (data) => {
      setRateTarget(null);
      setRatingValue(5);
      setRatingComment('');
      await queryClient.invalidateQueries();
      showToast(data.message, 'success');
    },
    onError: (err) => {
      showToast(
        err instanceof Error ? err.message : 'Failed to submit rating.',
        'error',
      );
    },
  });

  const visibleBookings = grouped[activeTab];

  return (
    <div className="space-y-4">
      {/* Header Deck */}
      <section className="deck-header flex flex-col gap-4 px-5 py-4.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-3xl font-extrabold leading-none tracking-[-0.05em] text-white sm:text-[2.2rem]">
            My Sessions
          </h1>
          <p className="mt-2 text-[13px] text-[#8E96A5]">
            Track upcoming learning sessions, manage cancellations with transparent refund rules, and rate completed mentors.
          </p>
        </div>

        {/* Recessed Mono Segmented Tabs */}
        <div
          role="tablist"
          aria-label="Session status sections"
          className="inline-flex items-center gap-1 rounded-[6px] border border-white/[0.12] bg-black/35 p-1 shrink-0"
        >
          {(['Upcoming', 'Completed', 'Cancelled'] as SessionTab[]).map((tab) => {
            const isSelected = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab)}
                className={`rounded-[4px] px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.04em] transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  isSelected
                    ? 'border border-[#00F0FF]/50 bg-[#1B1E26] text-[#00F0FF]'
                    : 'border border-transparent text-[#8E96A5] hover:text-white'
                }`}
              >
                {tab} ({grouped[tab].length})
              </button>
            );
          })}
        </div>
      </section>

      {bookingsQuery.isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-[10px] border border-white/[0.12] bg-[#14161C]"
            />
          ))}
        </div>
      )}

      {!bookingsQuery.isLoading && visibleBookings.length === 0 && (
        <div className="rounded-[10px] border border-dashed border-white/[0.16] bg-[#14161C] px-6 py-14 text-center">
          <BookOpen className="mx-auto h-9 w-9 text-[#8E96A5]/50" />
          <h3 className="mt-3 font-display text-base font-bold text-white">
            No {activeTab.toLowerCase()} sessions
          </h3>
          <p className="mt-1 text-xs text-[#8E96A5]">
            {activeTab === 'Upcoming'
              ? 'Browse the Skill Marketplace to book your next peer mentoring session.'
              : activeTab === 'Completed'
                ? 'Sessions marked completed by your mentor will appear here for rating.'
                : 'Cancelled bookings and refunded credits will appear here.'}
          </p>
          {activeTab === 'Upcoming' && (
            <Link
              to="/"
              className="mt-4 inline-flex items-center rounded-[6px] bg-[#FF5A36] px-4 py-2 font-mono text-xs font-bold uppercase tracking-[0.04em] text-white hover:opacity-90"
            >
              Explore Skill Marketplace
            </Link>
          )}
        </div>
      )}

      {!bookingsQuery.isLoading && visibleBookings.length > 0 && (
        <div className="space-y-3">
          {visibleBookings.map((booking) => (
            <article
              key={booking.id}
              className="rounded-[10px] border border-white/[0.12] bg-[#14161C] p-5 transition-colors hover:border-white/25"
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.04em] text-[#8E96A5]">
                    <span className="font-semibold text-[#00F0FF] tabular-nums">
                      {booking.bookingCode}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{booking.category}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        booking.status === 'Booked'
                          ? 'text-[#38BDF8]'
                          : booking.status === 'Completed'
                            ? 'text-[#10B981]'
                            : 'text-[#FF5A5A]'
                      }`}
                    >
                      {booking.status === 'Completed' && (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {booking.status === 'Cancelled' && (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      {booking.status === 'Booked' && (
                        <Clock className="h-3.5 w-3.5" />
                      )}
                      {booking.status}
                    </span>
                  </div>

                  <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-white">
                    {booking.skillTitle}
                  </h2>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#8E96A5]">
                    <span className="inline-flex items-center gap-2">
                      <Avatar
                        name={booking.mentorName}
                        src={booking.mentorAvatarUrl}
                        size="xs"
                      />
                      <span className="font-medium text-[#F2F4F8]">
                        {booking.mentorName}
                      </span>
                    </span>

                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <Calendar className="h-3.5 w-3.5 text-[#8E96A5]" />
                      {formatSessionDate(booking.startTime)}
                    </span>

                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <Clock className="h-3.5 w-3.5 text-[#8E96A5]" />
                      {formatSessionTime(booking.startTime)} ({booking.durationMinutes} min)
                    </span>

                    <span className="font-mono font-semibold text-white tabular-nums">
                      {booking.creditCost} CC
                    </span>
                  </div>

                  <div className="font-mono text-[10.5px] text-[#8E96A5]/80 tabular-nums">
                    Booked on {formatDateTime(booking.bookedAt)}
                    {booking.status === 'Cancelled' && (
                      <>
                        {' '}
                        · Refunded{' '}
                        <span className="font-semibold text-[#10B981]">
                          +{booking.refundAmount} CC
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Actions Column */}
                <div className="flex flex-wrap items-center gap-3 shrink-0 lg:justify-end">
                  {booking.status === 'Booked' && (
                    <div className="flex flex-col sm:items-end gap-1">
                      <button
                        type="button"
                        onClick={() => setCancelTarget(booking)}
                        className="rounded-[6px] border border-[#FF5A5A]/40 bg-[#FF5A5A]/10 px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-[0.04em] text-[#FF5A5A] transition-colors hover:bg-[#FF5A5A]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A5A]"
                      >
                        Cancel Session
                      </button>
                      <span className="font-mono text-[10.5px] text-[#8E96A5] tabular-nums">
                        {booking.isFullRefundWindow
                          ? `100% refund (+${booking.estimatedRefund} CC)`
                          : `< 2h notice: 50% refund (+${booking.estimatedRefund} CC)`}
                      </span>
                    </div>
                  )}

                  {booking.status === 'Completed' && !booking.review && (
                    <button
                      type="button"
                      onClick={() => {
                        setRateTarget(booking);
                        setRatingValue(5);
                        setRatingComment('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#FF5A36] px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-[0.04em] text-white hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A36]"
                    >
                      <Star className="h-3.5 w-3.5" />
                      Rate Mentor
                    </button>
                  )}

                  {booking.status === 'Completed' && booking.review && (
                    <div className="rounded-[8px] border border-[#10B981]/30 bg-[#10B981]/10 px-3.5 py-2 text-xs">
                      <div className="flex items-center gap-1.5 font-mono font-semibold text-[#FFD027] tabular-nums">
                        <Star className="h-3.5 w-3.5 fill-[#FFD027] text-[#FFD027]" />
                        RATED {booking.review.rating}/5
                      </div>
                      {booking.review.comment && (
                        <p className="mt-1 max-w-xs truncate text-[#F2F4F8]">
                          "{booking.review.comment}"
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Cancel Session Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => {
          if (cancelTarget) cancelMutation.mutate(cancelTarget.id);
        }}
        title="Cancel Learning Session?"
        message={
          cancelTarget
            ? `Are you sure you want to cancel "${cancelTarget.skillTitle}" (${cancelTarget.bookingCode})? Based on current server time, ${
                cancelTarget.isFullRefundWindow
                  ? `you are more than 2 hours before start and will receive a 100% refund (${cancelTarget.estimatedRefund} credits).`
                  : `you are less than 2 hours before start and will receive a 50% rounded-down refund (${cancelTarget.estimatedRefund} credits).`
              } The reserved time slot will be reopened.`
            : ''
        }
        confirmLabel="Confirm Cancellation"
        variant="danger"
        isPending={cancelMutation.isPending}
      />

      {/* Rate Mentor Modal */}
      <Modal
        open={Boolean(rateTarget)}
        onClose={() => setRateTarget(null)}
        title="Rate Your Mentor"
        description={
          rateTarget
            ? `${rateTarget.skillTitle} · ${rateTarget.mentorName}`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            reviewMutation.mutate();
          }}
          className="space-y-5"
        >
          <div>
            <label className="block font-mono text-xs font-semibold uppercase tracking-[0.05em] text-[#8E96A5] mb-2">
              Your Rating (1 to 5 stars)
            </label>
            <div className="flex items-center gap-3">
              <StarSelector value={ratingValue} onChange={setRatingValue} />
              <span className="font-mono text-sm font-bold text-[#FFD027] tabular-nums">
                {ratingValue}.0 / 5
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="review-comment"
              className="block font-mono text-xs font-semibold uppercase tracking-[0.05em] text-[#8E96A5] mb-1.5"
            >
              Written Feedback (Optional)
            </label>
            <textarea
              id="review-comment"
              rows={3}
              maxLength={1000}
              value={ratingComment}
              onChange={(e) => setRatingComment(e.target.value)}
              placeholder="Share what was most helpful about this session..."
              className="w-full rounded-[6px] border border-white/[0.12] bg-[#090A0D] px-3.5 py-2.5 text-sm text-[#F2F4F8] placeholder:text-[#8E96A5]/60 focus:border-[#00F0FF]/60 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setRateTarget(null)}
              className="rounded-[6px] border border-white/[0.12] bg-[#1B1E26] px-4 py-2 font-mono text-xs font-semibold uppercase text-[#F2F4F8] hover:border-white/25"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reviewMutation.isPending}
              className="rounded-[6px] bg-[#FF5A36] px-5 py-2 font-mono text-xs font-bold uppercase text-white hover:opacity-90 disabled:opacity-50"
            >
              {reviewMutation.isPending ? 'Submitting...' : 'Submit Rating'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
