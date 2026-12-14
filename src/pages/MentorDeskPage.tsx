import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { api, type MentorBookingDTO } from '../lib/api.ts';
import { useApp } from '../context/MemberContext.tsx';
import { SKILL_CATEGORIES, SKILL_LEVELS } from '../shared/constants.ts';
import {
  formatRelativeTimeUntil,
  formatSessionDate,
  formatSessionTime,
  formatShortSlot,
} from '../lib/format.ts';
import { Avatar } from '../components/ui/Avatar.tsx';
import { ConfirmDialog } from '../components/ui/Modal.tsx';
import { StarDisplay } from '../components/ui/StarRating.tsx';

const offerFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Skill title is required (at least 3 characters).')
    .max(200, 'Skill title cannot exceed 200 characters.'),
  description: z.string().trim().max(1000).optional(),
  category: z.enum(SKILL_CATEGORIES),
  level: z.enum(SKILL_LEVELS),
  durationMinutes: z
    .number({ message: 'Duration must be 30 or 60 minutes.' })
    .int()
    .refine((v): boolean => v === 30 || v === 60, {
      message: 'Duration must be 30 or 60 minutes.',
    }),
  creditCost: z
    .number({ message: 'Credit cost must be a whole number between 1 and 5.' })
    .int('Credit cost must be a whole number.')
    .min(1, 'Minimum 1 credit.')
    .max(5, 'Maximum 5 credits.'),
});

type OfferFormValues = z.infer<typeof offerFormSchema>;

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function MentorDeskPage() {
  const { activeMember, showToast } = useApp();
  const queryClient = useQueryClient();

  const [proposedSlots, setProposedSlots] = useState<string[]>([]);
  const [slotInput, setSlotInput] = useState<string>(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    return toLocalDateTimeInputValue(d);
  });
  const [slotError, setSlotError] = useState<string | null>(null);
  const [completeTarget, setCompleteTarget] = useState<MentorBookingDTO | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<OfferFormValues>({
    resolver: zodResolver(offerFormSchema),
    defaultValues: {
      title: '',
      description: '',
      category: 'Programming',
      level: 'Beginner',
      durationMinutes: 60,
      creditCost: 3,
    },
  });

  const watchedDuration = Number(watch('durationMinutes')) || 60;

  const incomingBookingsQuery = useQuery({
    queryKey: ['mentor-bookings', activeMember?.id],
    queryFn: () => api.getMentorBookings(activeMember!.id),
    enabled: Boolean(activeMember?.id),
    refetchInterval: 30_000,
  });

  const memberOffersQuery = useQuery({
    queryKey: ['member-offers', activeMember?.id],
    queryFn: () => api.getMemberOffers(activeMember!.id),
    enabled: Boolean(activeMember?.id),
  });

  const createOfferMutation = useMutation({
    mutationFn: (values: OfferFormValues) =>
      api.createOffer(activeMember!.id, {
        title: values.title,
        description: values.description || '',
        category: values.category,
        level: values.level,
        durationMinutes: values.durationMinutes,
        creditCost: values.creditCost,
        slots: proposedSlots,
      }),
    onSuccess: async (data) => {
      reset();
      setProposedSlots([]);
      setSlotError(null);
      await queryClient.invalidateQueries();
      showToast(data.message, 'success');
    },
    onError: (err) => {
      const msg =
        err instanceof Error ? err.message : 'Failed to create skill offer.';
      setSlotError(msg);
      showToast(msg, 'error');
    },
  });

  const completeMutation = useMutation({
    mutationFn: (bookingId: string) =>
      api.completeBooking(activeMember!.id, bookingId),
    onSuccess: async (data) => {
      setCompleteTarget(null);
      await queryClient.invalidateQueries();
      showToast(data.message, 'success');
    },
    onError: (err) => {
      showToast(
        err instanceof Error ? err.message : 'Failed to complete session.',
        'error',
      );
    },
  });

  const addSlotDate = (candidate: Date) => {
    setSlotError(null);
    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    if (Number.isNaN(candidate.getTime())) {
      setSlotError('Please choose a valid date and time.');
      return;
    }
    if (candidate.getTime() <= now) {
      setSlotError('Time slots must be scheduled in the future.');
      return;
    }
    if (candidate.getTime() > now + sevenDaysMs) {
      setSlotError('Time slots must fall within the next 7 days.');
      return;
    }

    const durationMs = watchedDuration * 60_000;
    const cStart = candidate.getTime();
    const cEnd = cStart + durationMs;

    for (const existingIso of proposedSlots) {
      const eStart = new Date(existingIso).getTime();
      const eEnd = eStart + durationMs;
      if (cStart < eEnd && eStart < cEnd) {
        setSlotError('This slot overlaps with another slot you already added.');
        return;
      }
    }

    const next = [...proposedSlots, candidate.toISOString()].sort(
      (a, b) => new Date(a).getTime() - new Date(b).getTime(),
    );
    setProposedSlots(next);
  };

  const handleAddCustomSlot = () => {
    if (!slotInput) {
      setSlotError('Select a date and time first.');
      return;
    }
    addSlotDate(new Date(slotInput));
  };

  const handleQuickPreset = (hoursFromNow: number) => {
    const d = new Date(Date.now() + hoursFromNow * 60 * 60 * 1000);
    d.setSeconds(0, 0);
    addSlotDate(d);
  };

  const onSubmit = (values: OfferFormValues) => {
    if (proposedSlots.length === 0) {
      setSlotError('Please add at least one future time slot.');
      return;
    }
    createOfferMutation.mutate(values);
  };

  const incomingBookings = incomingBookingsQuery.data?.bookings ?? [];
  const publishedOffers = memberOffersQuery.data?.offers ?? [];

  return (
    <div className="space-y-4">
      {/* Header Deck */}
      <section className="deck-header px-5 py-4.5 sm:px-6">
        <h1 className="font-display text-3xl font-extrabold leading-none tracking-[-0.05em] text-white sm:text-[2.2rem]">
          Mentor Desk
        </h1>
        <p className="mt-2 text-[13px] text-[#8E96A5]">
          Publish new skill offers with upcoming availability and mark started sessions completed to earn credits.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left Column: Create New Skill Offer Form */}
        <section className="xl:col-span-5">
          <div className="rounded-[10px] border border-white/[0.12] bg-[#14161C] p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold text-white">
              Create New Skill Offer
            </h2>
            <p className="mt-1 text-xs text-[#8E96A5]">
              Published offers appear immediately in the Skill Marketplace under{' '}
              <strong className="text-white">{activeMember?.name}</strong>.
            </p>

            <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
              {/* Skill Title */}
              <div>
                <label
                  htmlFor="offer-title"
                  className="block font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#8E96A5] mb-1.5"
                >
                  Skill Title *
                </label>
                <input
                  id="offer-title"
                  type="text"
                  {...register('title')}
                  placeholder="e.g., React State Management Deep Dive"
                  className="w-full rounded-[6px] border border-white/[0.12] bg-[#090A0D] px-3 py-2 text-xs text-[#F2F4F8] placeholder:text-[#8E96A5]/60 focus:border-[#00F0FF]/60 focus:outline-none"
                />
                {errors.title && (
                  <p className="mt-1 text-xs text-[#FF5A5A]">
                    {errors.title.message}
                  </p>
                )}
              </div>

              {/* Description */}
              <div>
                <label
                  htmlFor="offer-desc"
                  className="block font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#8E96A5] mb-1.5"
                >
                  Session Overview (Optional)
                </label>
                <textarea
                  id="offer-desc"
                  rows={2}
                  {...register('description')}
                  placeholder="Briefly describe what learners will practice or build..."
                  className="w-full rounded-[6px] border border-white/[0.12] bg-[#090A0D] px-3 py-2 text-xs text-[#F2F4F8] placeholder:text-[#8E96A5]/60 focus:border-[#00F0FF]/60 focus:outline-none"
                />
              </div>

              {/* Category & Level */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="offer-category"
                    className="block font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#8E96A5] mb-1.5"
                  >
                    Category *
                  </label>
                  <select
                    id="offer-category"
                    {...register('category')}
                    className="w-full rounded-[6px] border border-white/[0.12] bg-[#090A0D] px-3 py-2 text-xs text-[#F2F4F8] focus:border-[#00F0FF]/60 focus:outline-none"
                  >
                    {SKILL_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="offer-level"
                    className="block font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#8E96A5] mb-1.5"
                  >
                    Skill Level *
                  </label>
                  <select
                    id="offer-level"
                    {...register('level')}
                    className="w-full rounded-[6px] border border-white/[0.12] bg-[#090A0D] px-3 py-2 text-xs text-[#F2F4F8] focus:border-[#00F0FF]/60 focus:outline-none"
                  >
                    {SKILL_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Duration & Credit Cost */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="offer-duration"
                    className="block font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#8E96A5] mb-1.5"
                  >
                    Duration *
                  </label>
                  <select
                    id="offer-duration"
                    {...register('durationMinutes', { valueAsNumber: true })}
                    className="w-full rounded-[6px] border border-white/[0.12] bg-[#090A0D] px-3 py-2 text-xs text-[#F2F4F8] focus:border-[#00F0FF]/60 focus:outline-none"
                  >
                    <option value={30}>30 minutes</option>
                    <option value={60}>60 minutes</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="offer-cost"
                    className="block font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#8E96A5] mb-1.5"
                  >
                    Credit Cost (1–5) *
                  </label>
                  <input
                    id="offer-cost"
                    type="number"
                    min={1}
                    max={5}
                    step={1}
                    {...register('creditCost', { valueAsNumber: true })}
                    className="w-full rounded-[6px] border border-white/[0.12] bg-[#090A0D] px-3 py-2 font-mono text-xs text-[#F2F4F8] tabular-nums focus:border-[#00F0FF]/60 focus:outline-none"
                  />
                  {errors.creditCost && (
                    <p className="mt-1 text-xs text-[#FF5A5A]">
                      {errors.creditCost.message}
                    </p>
                  )}
                </div>
              </div>

              {/* Time Slots Picker */}
              <div className="border-t border-white/[0.08] pt-4">
                <label
                  htmlFor="slot-datetime"
                  className="block font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#8E96A5] mb-1.5"
                >
                  Available Time Slots (Next 7 Days) *
                </label>
                <div className="flex gap-2">
                  <input
                    id="slot-datetime"
                    type="datetime-local"
                    value={slotInput}
                    onChange={(e) => setSlotInput(e.target.value)}
                    className="min-w-0 flex-1 rounded-[6px] border border-white/[0.12] bg-[#090A0D] px-3 py-2 font-mono text-xs text-[#F2F4F8] focus:border-[#00F0FF]/60 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomSlot}
                    className="inline-flex items-center gap-1 rounded-[6px] border border-[#00F0FF]/40 bg-[#00F0FF]/10 px-3 py-2 font-mono text-[11px] font-semibold uppercase text-[#00F0FF] transition-colors hover:bg-[#00F0FF]/20 whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Slot
                  </button>
                </div>

                {/* Quick Presets */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[10px] uppercase text-[#8E96A5]">
                    Quick add:
                  </span>
                  {[
                    { label: '+3h', hours: 3 },
                    { label: '+1d', hours: 24 },
                    { label: '+2d', hours: 48 },
                    { label: '+4d', hours: 96 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handleQuickPreset(preset.hours)}
                      className="rounded-[4px] border border-white/[0.12] bg-[#090A0D] px-2 py-0.5 font-mono text-[10.5px] text-[#8E96A5] hover:border-[#00F0FF]/50 hover:text-[#00F0FF]"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {slotError && (
                  <p className="mt-2 text-xs text-[#FF5A5A]">{slotError}</p>
                )}

                {proposedSlots.length > 0 && (
                  <ul className="mt-3 space-y-1.5">
                    {proposedSlots.map((iso) => (
                      <li
                        key={iso}
                        className="flex items-center justify-between rounded-[6px] border border-white/[0.1] bg-[#090A0D] px-3 py-1.5 text-xs"
                      >
                        <span className="font-mono text-[#F2F4F8] tabular-nums">
                          {formatShortSlot(iso)} ({watchedDuration}m)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setProposedSlots((prev) =>
                              prev.filter((item) => item !== iso),
                            )
                          }
                          aria-label={`Remove slot ${formatShortSlot(iso)}`}
                          className="text-[#8E96A5] hover:text-[#FF5A5A]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <button
                type="submit"
                disabled={createOfferMutation.isPending}
                className="w-full rounded-[8px] border border-[#FF5A36] bg-[#FF5A36] px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-[0.04em] text-white shadow-[0_0_16px_rgba(255,90,54,0.18)] transition-opacity hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A36]"
              >
                {createOfferMutation.isPending
                  ? 'Publishing Offer...'
                  : 'Publish Skill Offer'}
              </button>
            </form>
          </div>
        </section>

        {/* Right Column: Incoming Bookings + My Published Offers */}
        <div className="space-y-4 xl:col-span-7">
          {/* Incoming Bookings */}
          <section className="rounded-[10px] border border-white/[0.12] bg-[#14161C] overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Incoming Bookings
                </h2>
                <p className="text-xs text-[#8E96A5]">
                  Sorted by session start time (earliest first). Mark started sessions completed to receive credits.
                </p>
              </div>
              <span className="font-mono text-[11px] uppercase text-[#8E96A5] tabular-nums">
                {incomingBookings.length} TOTAL
              </span>
            </div>

            {incomingBookingsQuery.isLoading ? (
              <div className="p-5 space-y-3">
                <div className="h-20 animate-pulse rounded-[8px] bg-[#1B1E26]" />
                <div className="h-20 animate-pulse rounded-[8px] bg-[#1B1E26]" />
              </div>
            ) : incomingBookings.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Users className="mx-auto h-8 w-8 text-[#8E96A5]/50" />
                <h3 className="mt-3 font-display text-sm font-bold text-white">
                  No incoming bookings yet
                </h3>
                <p className="mt-1 text-xs text-[#8E96A5]">
                  When peers book one of {activeMember?.name}'s offers, their sessions will appear here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {incomingBookings.map((booking) => (
                  <div
                    key={booking.id}
                    className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase text-[#8E96A5]">
                        <span className="font-semibold text-[#00F0FF] tabular-nums">
                          {booking.bookingCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            booking.status === 'Booked'
                              ? 'text-[#38BDF8]'
                              : booking.status === 'Completed'
                                ? 'text-[#10B981]'
                                : 'text-[#FF5A5A]'
                          }`}
                        >
                          {booking.status}
                        </span>
                      </div>

                      <h3 className="font-display text-base font-bold text-white">
                        {booking.skillTitle}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#8E96A5]">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#F2F4F8]">
                          <Avatar
                            name={booking.learnerName}
                            src={booking.learnerAvatarUrl}
                            size="xs"
                          />
                          {booking.learnerName}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatSessionDate(booking.startTime)}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Clock className="h-3.5 w-3.5" />
                          {formatSessionTime(booking.startTime)} ({booking.durationMinutes}m)
                        </span>
                        <span className="font-mono font-semibold text-[#10B981] tabular-nums">
                          +{booking.creditCost} CC
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {booking.canComplete ? (
                        <button
                          type="button"
                          onClick={() => setCompleteTarget(booking)}
                          className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#10B981] px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-[0.04em] text-black transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Mark Completed
                        </button>
                      ) : booking.status === 'Booked' ? (
                        <div className="text-right">
                          <span className="font-mono text-xs font-semibold text-[#FFD027]">
                            {formatRelativeTimeUntil(booking.startTime)}
                          </span>
                          <div className="font-mono text-[10px] uppercase text-[#8E96A5]">
                            Completable after start
                          </div>
                        </div>
                      ) : booking.status === 'Completed' ? (
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#10B981]">
                          <CheckCircle2 className="h-4 w-4" />
                          CREDITS EARNED
                        </span>
                      ) : (
                        <span className="font-mono text-xs text-[#8E96A5]">
                          Cancelled by learner
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* My Published Offers */}
          <section className="rounded-[10px] border border-white/[0.12] bg-[#14161C] overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Your Published Offers
                </h2>
                <p className="text-xs text-[#8E96A5]">
                  Active listings authored by {activeMember?.name}.
                </p>
              </div>
              <span className="font-mono text-[11px] uppercase text-[#8E96A5] tabular-nums">
                {publishedOffers.length} OFFERS
              </span>
            </div>

            {publishedOffers.length === 0 ? (
              <div className="px-6 py-10 text-center text-xs text-[#8E96A5]">
                <Sparkles className="mx-auto h-7 w-7 text-[#8E96A5]/50 mb-2" />
                No offers published yet. Use the form on the left to publish one.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {publishedOffers.map((offer) => (
                  <div
                    key={offer.id}
                    className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[10.5px] uppercase text-[#8E96A5]">
                        <span className="font-bold text-[#00F0FF]">
                          {offer.category}
                        </span>{' '}
                        · {offer.level} · {offer.durationMinutes} MIN
                      </div>
                      <div className="mt-0.5 truncate font-display text-sm font-bold text-white">
                        {offer.title}
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <StarDisplay
                        average={offer.averageRating}
                        count={offer.ratingCount}
                      />
                      <span className="font-mono text-xs font-semibold text-white tabular-nums">
                        {offer.creditCost} CC
                      </span>
                      <span
                        className={`font-mono text-[11px] font-semibold uppercase tabular-nums ${
                          offer.isFullyBooked ? 'text-[#FF5A5A]' : 'text-[#10B981]'
                        }`}
                      >
                        {offer.isFullyBooked
                          ? 'Fully Booked'
                          : `${offer.availableSlotsCount} open`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Mark Completed Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(completeTarget)}
        onClose={() => setCompleteTarget(null)}
        onConfirm={() => {
          if (completeTarget) completeMutation.mutate(completeTarget.id);
        }}
        title="Mark Session as Completed?"
        message={
          completeTarget
            ? `Confirm that "${completeTarget.skillTitle}" with ${completeTarget.learnerName} (${completeTarget.bookingCode}) has been completed. +${completeTarget.creditCost} credits will be transferred to your wallet ledger and the learner will be able to submit a rating.`
            : ''
        }
        confirmLabel="Confirm Completion"
        isPending={completeMutation.isPending}
      />
    </div>
  );
}
