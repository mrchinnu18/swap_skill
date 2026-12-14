import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { api, type OfferSlotDTO } from '../../lib/api.ts';
import { useApp } from '../../context/MemberContext.tsx';
import { MAX_ACTIVE_BOOKINGS } from '../../shared/constants.ts';
import {
  formatDateTime,
  formatRelativeTimeUntil,
  formatSessionDate,
  formatSessionTime,
} from '../../lib/format.ts';
import { Avatar } from '../ui/Avatar.tsx';
import { Modal } from '../ui/Modal.tsx';
import { StarDisplay } from '../ui/StarRating.tsx';

interface OfferDetailModalProps {
  offerId: string | null;
  onClose: () => void;
}

export function OfferDetailModal({ offerId, onClose }: OfferDetailModalProps) {
  const { activeMember, showToast } = useApp();
  const queryClient = useQueryClient();
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);

  const offerQuery = useQuery({
    queryKey: ['offer-detail', offerId],
    queryFn: () => api.getOfferById(offerId!),
    enabled: Boolean(offerId),
  });

  const learnerBookingsQuery = useQuery({
    queryKey: ['learner-bookings', activeMember?.id],
    queryFn: () => api.getLearnerBookings(activeMember!.id),
    enabled: Boolean(activeMember?.id && offerId),
  });

  const offer = offerQuery.data?.offer;
  const activeLearnerBookings = useMemo(
    () =>
      (learnerBookingsQuery.data?.bookings ?? []).filter(
        (b) => b.status === 'Booked',
      ),
    [learnerBookingsQuery.data],
  );

  const isOwnOffer = Boolean(
    activeMember && offer && offer.mentorId === activeMember.id,
  );
  const hasInsufficientCredits = Boolean(
    activeMember && offer && activeMember.currentBalance < offer.creditCost,
  );
  const hasMaxActiveSessions = activeLearnerBookings.length >= MAX_ACTIVE_BOOKINGS;

  const checkSlotOverlap = (slot: OfferSlotDTO): string | null => {
    const newStart = new Date(slot.startTime).getTime();
    const newEnd = new Date(slot.endTime).getTime();
    for (const existing of activeLearnerBookings) {
      const existingStart = new Date(existing.startTime).getTime();
      const existingEnd = new Date(existing.endTime).getTime();
      if (newStart < existingEnd && existingStart < newEnd) {
        return existing.skillTitle;
      }
    }
    return null;
  };

  const selectedSlot = useMemo(
    () => offer?.slots.find((s) => s.id === selectedSlotId) ?? null,
    [offer, selectedSlotId],
  );

  const overlapConflictTitle = selectedSlot ? checkSlotOverlap(selectedSlot) : null;

  const globalBlocker = useMemo(() => {
    if (!offer || !activeMember) return null;
    if (isOwnOffer) return 'You cannot book your own offer.';
    if (offer.isFullyBooked)
      return 'This offer is currently fully booked with no open slots.';
    if (hasInsufficientCredits) {
      return `Insufficient credits. You have ${activeMember.currentBalance} credits, but this session requires ${offer.creditCost}.`;
    }
    if (hasMaxActiveSessions) {
      return `You already have ${MAX_ACTIVE_BOOKINGS} active booked sessions. Complete or cancel one before booking another.`;
    }
    return null;
  }, [
    offer,
    activeMember,
    isOwnOffer,
    hasInsufficientCredits,
    hasMaxActiveSessions,
  ]);

  const bookMutation = useMutation({
    mutationFn: () => {
      if (!activeMember || !offer || !selectedSlotId) {
        throw new Error('Please select an available time slot.');
      }
      return api.createBooking(activeMember.id, {
        offerId: offer.id,
        slotId: selectedSlotId,
      });
    },
    onSuccess: async (data) => {
      setBookingError(null);
      setSelectedSlotId(null);
      await queryClient.invalidateQueries();
      showToast(
        `${data.message} (${data.booking.bookingCode})`,
        'success',
      );
      onClose();
    },
    onError: (err) => {
      const message =
        err instanceof Error ? err.message : 'Unable to complete booking.';
      setBookingError(message);
      showToast(message, 'error');
    },
  });

  const canSubmit =
    Boolean(selectedSlot) &&
    Boolean(selectedSlot?.isAvailable) &&
    !globalBlocker &&
    !overlapConflictTitle &&
    !bookMutation.isPending;

  return (
    <Modal
      open={Boolean(offerId)}
      onClose={() => {
        setSelectedSlotId(null);
        setBookingError(null);
        onClose();
      }}
      title={offer?.title ?? 'Skill Offer Details'}
      description={
        offer
          ? `${offer.category.toUpperCase()} · ${offer.level.toUpperCase()} · ${offer.durationMinutes} MIN`
          : undefined
      }
      maxWidthClass="max-w-2xl"
    >
      {offerQuery.isLoading && (
        <div className="space-y-4 py-6">
          <div className="h-5 w-2/3 animate-pulse rounded bg-[#1B1E26]" />
          <div className="h-16 w-full animate-pulse rounded-[8px] bg-[#1B1E26]/70" />
          <div className="grid grid-cols-2 gap-3">
            <div className="h-16 animate-pulse rounded-[8px] bg-[#1B1E26]/70" />
            <div className="h-16 animate-pulse rounded-[8px] bg-[#1B1E26]/70" />
          </div>
        </div>
      )}

      {offerQuery.isError && (
        <div className="rounded-[8px] border border-[#FF5A5A]/30 bg-[#FF5A5A]/10 p-4 text-sm text-[#FF5A5A]">
          Failed to load offer details. Please try again.
        </div>
      )}

      {offer && (
        <div className="space-y-5">
          {/* Offer Summary & Mentor Info */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between border-b border-white/[0.08] pb-5">
            <div className="flex items-start gap-3.5">
              <Avatar
                name={offer.mentorName}
                src={offer.mentorAvatarUrl}
                size="lg"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-white">
                    {offer.mentorName}
                  </span>
                  <span className="text-white/25">·</span>
                  <StarDisplay
                    average={offer.averageRating}
                    count={offer.ratingCount}
                  />
                </div>
                {offer.mentorBio && (
                  <p className="mt-1 text-xs leading-relaxed text-[#8E96A5]">
                    {offer.mentorBio}
                  </p>
                )}
              </div>
            </div>

            <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0 rounded-[8px] border border-white/[0.12] bg-black/30 px-4 py-2.5">
              <div className="font-display text-2xl font-extrabold text-white tabular-nums flex items-baseline gap-1.5">
                <span>{offer.creditCost}</span>
                <span className="font-mono text-[10px] font-semibold uppercase text-[#00F0FF]">
                  {offer.creditCost === 1 ? 'CREDIT' : 'CREDITS'}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#8E96A5] tabular-nums">
                <Clock className="h-3 w-3" />
                {offer.durationMinutes} MIN SESSION
              </span>
            </div>
          </div>

          {offer.description && (
            <p className="text-sm leading-relaxed text-[#8E96A5]">
              {offer.description}
            </p>
          )}

          {/* Validation Alerts */}
          {globalBlocker && (
            <div className="flex items-start gap-3 rounded-[8px] border border-[#FFD027]/35 bg-[#FFD027]/10 px-4 py-3 text-xs text-[#FFD027]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{globalBlocker}</span>
            </div>
          )}

          {overlapConflictTitle && (
            <div className="flex items-start gap-3 rounded-[8px] border border-[#FF5A5A]/35 bg-[#FF5A5A]/10 px-4 py-3 text-xs text-[#FF5A5A]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                This time slot overlaps with your booked session "{overlapConflictTitle}". Please choose a different slot.
              </span>
            </div>
          )}

          {bookingError && (
            <div className="flex items-start gap-3 rounded-[8px] border border-[#FF5A5A]/35 bg-[#FF5A5A]/10 px-4 py-3 text-xs text-[#FF5A5A]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{bookingError}</span>
            </div>
          )}

          {/* Available Time Slots (Next 7 Days) */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-white flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 text-[#00F0FF]" />
                Time Slots (Next 7 Days)
              </h3>
              <span className="font-mono text-[11px] text-[#8E96A5] tabular-nums">
                {offer.availableSlotsCount} OPEN · LOCAL TIME
              </span>
            </div>

            {offer.slots.length === 0 ? (
              <div className="rounded-[8px] border border-dashed border-white/[0.15] px-4 py-6 text-center text-sm text-[#8E96A5]">
                No time slots are scheduled for this offer yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {offer.slots.map((slot) => {
                  const isSelected = selectedSlotId === slot.id;
                  const overlapsWith = slot.isAvailable
                    ? checkSlotOverlap(slot)
                    : null;
                  const isDisabled = !slot.isAvailable || Boolean(globalBlocker);

                  let statusNote = formatRelativeTimeUntil(slot.startTime);
                  if (slot.isBooked) statusNote = 'Booked';
                  else if (slot.isPast) statusNote = 'Past · Unavailable';
                  else if (overlapsWith) statusNote = 'Schedule overlap';
                  else if (slot.minutesUntilStart <= 5) statusNote = 'Starting soon';
                  else if (slot.minutesUntilStart < 120)
                    statusNote = '< 2h (50% refund if cancelled)';

                  return (
                    <button
                      key={slot.id}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => {
                        setSelectedSlotId(slot.id);
                        setBookingError(null);
                      }}
                      className={`flex flex-col items-start rounded-[8px] border px-3.5 py-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0FF] ${
                        isSelected
                          ? 'border-[#00F0FF] bg-[#00F0FF]/10 ring-1 ring-[#00F0FF]/60'
                          : isDisabled
                            ? 'cursor-not-allowed border-white/[0.08] bg-black/20 opacity-50'
                            : 'border-white/[0.12] bg-[#090A0D] hover:border-white/30 hover:bg-[#1B1E26]'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white">
                          {formatSessionDate(slot.startTime)}
                        </span>
                        {isSelected && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#00F0FF]" />
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-xs text-[#8E96A5] tabular-nums">
                        {formatSessionTime(slot.startTime)} –{' '}
                        {formatSessionTime(slot.endTime)}
                      </div>
                      <div
                        className={`mt-1.5 font-mono text-[10.5px] font-semibold ${
                          slot.isBooked || slot.isPast || overlapsWith
                            ? 'text-[#FF5A5A]'
                            : slot.minutesUntilStart < 120
                              ? 'text-[#FFD027]'
                              : 'text-[#10B981]'
                        }`}
                      >
                        {statusNote}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Refund Policy Note */}
          <div className="flex items-start gap-2.5 rounded-[8px] border border-white/[0.08] bg-black/30 px-3.5 py-2.5 text-xs text-[#8E96A5]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00F0FF]" />
            <span>
              Cancellation policy: 100% credit refund if cancelled at least 2 hours before start; 50% (rounded down) if cancelled within 2 hours.
            </span>
          </div>

          {/* Reviews Section */}
          {offer.reviews.length > 0 && (
            <div className="border-t border-white/[0.08] pt-5">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-white mb-3">
                Learner Reviews ({offer.reviews.length})
              </h3>
              <div className="space-y-3">
                {offer.reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-[8px] border border-white/[0.08] bg-[#090A0D] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Avatar
                          name={rev.learnerName}
                          src={rev.learnerAvatarUrl}
                          size="xs"
                        />
                        <span className="text-xs font-semibold text-white">
                          {rev.learnerName}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-semibold text-[#FFD027] tabular-nums">
                        ★ {rev.rating}.0 / 5
                      </span>
                    </div>
                    {rev.comment && (
                      <p className="mt-2 text-xs leading-relaxed text-[#8E96A5]">
                        {rev.comment}
                      </p>
                    )}
                    <div className="mt-1.5 font-mono text-[10.5px] text-[#8E96A5]/70">
                      {formatDateTime(rev.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Footer */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-white/[0.08] pt-4">
            <div className="font-mono text-[11px] text-[#8E96A5] tabular-nums">
              {activeMember && (
                <>
                  BALANCE:{' '}
                  <span className="font-semibold text-[#00F0FF]">
                    {activeMember.currentBalance} CC
                  </span>{' '}
                  · ACTIVE:{' '}
                  <span className="font-semibold text-white">
                    {activeLearnerBookings.length}/{MAX_ACTIVE_BOOKINGS}
                  </span>
                </>
              )}
            </div>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-white/[0.12] bg-[#1B1E26] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-[0.04em] text-[#F2F4F8] transition-colors hover:border-white/25"
              >
                Close
              </button>
              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => bookMutation.mutate()}
                className="rounded-md bg-[#FF5A36] px-5 py-2 font-mono text-xs font-bold uppercase tracking-[0.04em] text-white shadow-[0_0_16px_rgba(255,90,54,0.2)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A36]"
              >
                {bookMutation.isPending
                  ? 'Confirming...'
                  : `Confirm Booking (${offer.creditCost} CC)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
