import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { useApp } from '../context/MemberContext.tsx';
import { SKILL_CATEGORIES, SKILL_LEVELS } from '../shared/constants.ts';
import { formatShortSlot } from '../lib/format.ts';
import { Avatar } from '../components/ui/Avatar.tsx';
import { StarDisplay } from '../components/ui/StarRating.tsx';
import { OfferDetailModal } from '../components/marketplace/OfferDetailModal.tsx';

export function MarketplacePage() {
  const { activeMember } = useApp();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [level, setLevel] = useState('All');
  const [sort, setSort] = useState<'rating_desc' | 'cost_asc' | 'cost_desc'>('rating_desc');
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);
  const [showLeaderboard, setShowLeaderboard] = useState(false);

  const offersQuery = useQuery({
    queryKey: ['offers', { search, category, level, sort }],
    queryFn: () => api.getOffers({ search, category, level, sort }),
  });

  const leaderboardQuery = useQuery({
    queryKey: ['leaderboard'],
    queryFn: api.getLeaderboard,
    enabled: showLeaderboard,
  });

  const offers = offersQuery.data?.items ?? [];

  const hasActiveFilters =
    search.trim().length > 0 ||
    category !== 'All' ||
    level !== 'All' ||
    sort !== 'rating_desc';

  const clearFilters = () => {
    setSearch('');
    setCategory('All');
    setLevel('All');
    setSort('rating_desc');
  };

  const openOffersCount = useMemo(
    () => offers.filter((o) => !o.isFullyBooked).length,
    [offers],
  );

  return (
    <div className="space-y-4">
      {/* Header Deck */}
      <section className="deck-header flex flex-col gap-4 px-5 py-4.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-3xl">
          <h1 className="font-display text-3xl font-extrabold leading-none tracking-[-0.05em] text-white sm:text-[2.2rem] [text-wrap:balance]">
            Skill Marketplace
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-[#8E96A5]">
            Book live one-on-one mentoring sessions from peers across campus using your SkillSwap credits, or share your own expertise to earn more.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {activeMember && (
            <div className="rounded-[8px] border border-white/[0.12] bg-black/30 px-4 py-2 text-left sm:text-right">
              <div className="text-[11.5px] text-[#8E96A5]">
                Signed in as{' '}
                <strong className="font-semibold text-white">
                  {activeMember.name}
                </strong>
              </div>
              <div className="mt-0.5 font-mono text-[11.5px] font-semibold text-[#FF5A36] tabular-nums">
                {activeMember.currentBalance} credits ·{' '}
                {activeMember.activeBookingsCount}/3 active sessions
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowLeaderboard((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-[8px] border border-[#FF5A36] bg-[#FF5A36] px-4 py-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.04em] text-white shadow-[0_0_16px_rgba(255,90,54,0.18)] transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A36]"
          >
            <Award className="h-3.5 w-3.5" />
            <span>Mentor Leaderboard</span>
          </button>
        </div>
      </section>

      {/* Optional Mentor Leaderboard Panel */}
      {showLeaderboard && (
        <section className="rounded-[10px] border border-white/[0.12] bg-[#14161C] p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3.5">
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Top Campus Mentors
              </h2>
              <p className="text-xs text-[#8E96A5]">
                Ranked by completed mentoring sessions and verified learner ratings.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowLeaderboard(false)}
              className="font-mono text-[11px] uppercase text-[#8E96A5] hover:text-white"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {(leaderboardQuery.data?.leaderboard ?? []).map((entry, idx) => (
              <div
                key={entry.memberId}
                className="flex items-center gap-3 rounded-[8px] border border-white/[0.08] bg-[#090A0D] p-3"
              >
                <span className="font-mono text-sm font-bold text-[#00F0FF] tabular-nums w-6">
                  #{idx + 1}
                </span>
                <Avatar name={entry.name} src={entry.avatarUrl} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-white">
                    {entry.name}
                  </div>
                  <div className="font-mono text-[10.5px] text-[#8E96A5] tabular-nums">
                    {entry.averageRating > 0
                      ? `★ ${entry.averageRating.toFixed(1)} (${entry.totalRatings})`
                      : 'NEW'}{' '}
                    · {entry.completedSessions} done
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Console Filters Strip */}
      <section
        aria-label="Marketplace filters"
        className="rounded-[10px] border border-white/[0.12] bg-[#14161C] px-4 py-3.5 space-y-3"
      >
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
          {/* Dynamic Search */}
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E96A5]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by skill title or mentor name..."
              aria-label="Search by skill title or mentor name"
              className="w-full rounded-[6px] border border-white/[0.12] bg-[#090A0D] py-2 pl-9 pr-3 text-xs text-[#F2F4F8] placeholder:text-[#8E96A5]/70 transition-colors focus:border-[#00F0FF]/60 focus:outline-none"
            />
          </div>

          {/* Category Select */}
          <div className="md:col-span-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter by category"
              className="w-full rounded-[6px] border border-white/[0.12] bg-[#090A0D] px-3 py-2 text-xs text-[#F2F4F8] transition-colors focus:border-[#00F0FF]/60 focus:outline-none"
            >
              <option value="All">All categories</option>
              {SKILL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Level Select */}
          <div className="md:col-span-2">
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              aria-label="Filter by skill level"
              className="w-full rounded-[6px] border border-white/[0.12] bg-[#090A0D] px-3 py-2 text-xs text-[#F2F4F8] transition-colors focus:border-[#00F0FF]/60 focus:outline-none"
            >
              <option value="All">All levels</option>
              {SKILL_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          {/* Sort Select */}
          <div className="md:col-span-3">
            <select
              value={sort}
              onChange={(e) =>
                setSort(e.target.value as 'rating_desc' | 'cost_asc' | 'cost_desc')
              }
              aria-label="Sort skill offers"
              className="w-full rounded-[6px] border border-white/[0.12] bg-[#090A0D] px-3 py-2 text-xs text-[#F2F4F8] transition-colors focus:border-[#00F0FF]/60 focus:outline-none"
            >
              <option value="rating_desc">Average rating: Highest First</option>
              <option value="cost_asc">Credit cost: Low to High</option>
              <option value="cost_desc">Credit cost: High to Low</option>
            </select>
          </div>
        </div>

        {/* Category Filter Buttons & Result Count */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.12] pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategory('All')}
              className={`rounded-[4px] border px-2.5 py-1 font-mono text-[10.5px] transition-colors whitespace-nowrap shrink-0 ${
                category === 'All'
                  ? 'border-[#00F0FF] bg-[#1B1E26] font-semibold text-[#00F0FF]'
                  : 'border-white/[0.12] bg-transparent text-[#8E96A5] hover:border-white/25 hover:text-white'
              }`}
            >
              All
            </button>
            {SKILL_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-[4px] border px-2.5 py-1 font-mono text-[10.5px] transition-colors whitespace-nowrap shrink-0 ${
                  category === cat
                    ? 'border-[#00F0FF] bg-[#1B1E26] font-semibold text-[#00F0FF]'
                    : 'border-white/[0.12] bg-transparent text-[#8E96A5] hover:border-white/25 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 font-mono text-[11px] uppercase text-[#8E96A5] tabular-nums">
            <span>
              SHOWING <strong className="text-white">{offers.length}</strong>{' '}
              {offers.length === 1 ? 'OFFER' : 'OFFERS'} ({openOffersCount} OPEN)
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 font-semibold text-[#FF5A36] hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Clear Filters
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Loading State */}
      {offersQuery.isLoading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-56 animate-pulse rounded-[10px] border border-white/[0.12] bg-[#14161C]"
            />
          ))}
        </div>
      )}

      {/* Error State */}
      {offersQuery.isError && (
        <div className="rounded-[10px] border border-[#FF5A5A]/30 bg-[#FF5A5A]/10 p-6 text-center">
          <p className="text-sm font-medium text-[#FF5A5A]">
            Could not load skill offers. Try refreshing or resetting demo data.
          </p>
          <button
            type="button"
            onClick={() => offersQuery.refetch()}
            className="mt-3 rounded-md bg-[#FF5A5A] px-4 py-1.5 font-mono text-xs font-bold uppercase text-black hover:opacity-90"
          >
            Retry
          </button>
        </div>
      )}

      {/* Empty State */}
      {!offersQuery.isLoading && !offersQuery.isError && offers.length === 0 && (
        <div className="rounded-[10px] border border-dashed border-white/[0.16] bg-[#14161C] px-6 py-14 text-center">
          <SlidersHorizontal className="mx-auto h-8 w-8 text-[#8E96A5]" />
          <h3 className="mt-3 font-display text-base font-bold text-white">
            No matching skill offers
          </h3>
          <p className="mt-1 text-xs text-[#8E96A5]">
            Try adjusting your search query, category, or difficulty filter.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-4 rounded-md bg-[#FF5A36] px-4 py-2 font-mono text-xs font-bold uppercase text-white hover:opacity-90"
          >
            Clear Filters
          </button>
        </div>
      )}

      {/* 4-Column Catalog Grid */}
      {!offersQuery.isLoading && offers.length > 0 && (
        <section
          aria-label="Available skill offers"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {offers.map((offer) => {
            const isOwn = activeMember?.id === offer.mentorId;

            const cardBorderClass = offer.isFullyBooked
              ? 'border-[#FF5A5A]/30 bg-[#14161C] opacity-85 hover:opacity-100'
              : isOwn
                ? 'border-[#38BDF8]/40 bg-[#38BDF8]/[0.03] hover:border-[#38BDF8]/65'
                : 'border-white/[0.12] bg-[#14161C] hover:border-white/25';

            return (
              <article
                key={offer.id}
                onClick={() => setSelectedOfferId(offer.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedOfferId(offer.id);
                  }
                }}
                className={`group flex flex-col justify-between rounded-[10px] border p-4 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0FF] cursor-pointer ${cardBorderClass}`}
              >
                <div>
                  {/* Card Top Header */}
                  <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-white/[0.06] pb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#8E96A5]">
                    <span className="font-bold text-[#00F0FF] truncate">
                      {offer.category}
                    </span>
                    {offer.isFullyBooked ? (
                      <span className="rounded-[3px] border border-[#FF5A5A]/30 bg-[#FF5A5A]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[#FF5A5A] whitespace-nowrap shrink-0">
                        FULLY BOOKED
                      </span>
                    ) : isOwn ? (
                      <span className="rounded-[3px] border border-[#38BDF8]/30 bg-[#38BDF8]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[#38BDF8] whitespace-nowrap shrink-0">
                        YOUR OFFER
                      </span>
                    ) : (
                      <span className="whitespace-nowrap shrink-0 tabular-nums">
                        {offer.level} · {offer.durationMinutes} MIN
                      </span>
                    )}
                  </div>

                  {/* Skill Title */}
                  <h2 className="font-display text-[1.08rem] font-bold leading-[1.24] tracking-[-0.02em] text-white line-clamp-2 transition-colors group-hover:text-[#00F0FF]">
                    {offer.title}
                  </h2>

                  {/* Mentor & Rating Row */}
                  <div className="mt-3 flex items-center justify-between gap-2 py-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar
                        name={offer.mentorName}
                        src={offer.mentorAvatarUrl}
                        size="xs"
                      />
                      <span className="truncate text-xs font-medium text-[#8E96A5]">
                        {offer.mentorName}
                        {isOwn ? ' (You)' : ''}
                      </span>
                    </div>
                    <StarDisplay
                      average={offer.averageRating}
                      count={offer.ratingCount}
                    />
                  </div>
                </div>

                {/* Bottom Ledger Dock */}
                <div className="mt-3.5 border-t border-white/[0.06] pt-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 font-mono text-[10.5px] text-[#8E96A5] tabular-nums">
                    {offer.isFullyBooked ? (
                      <>
                        <span className="text-[#FF5A5A]">0 slots remaining</span>
                        <span>Locked</span>
                      </>
                    ) : (
                      <>
                        <span>
                          <strong className="text-[#F2F4F8]">
                            {offer.availableSlotsCount}
                          </strong>{' '}
                          {offer.availableSlotsCount === 1 ? 'slot' : 'slots'} available
                        </span>
                        {offer.nextAvailableSlot && (
                          <span className="truncate">
                            {formatShortSlot(offer.nextAvailableSlot)}
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-1 font-display text-[1.35rem] font-extrabold leading-none text-white tabular-nums">
                      <span>{offer.creditCost}</span>
                      <span className="font-mono text-[10px] font-medium uppercase text-[#8E96A5]">
                        {offer.creditCost === 1 ? 'credit' : 'credits'}
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center rounded-[6px] px-3 py-1.5 font-mono text-[10.5px] font-bold uppercase tracking-[0.04em] transition-colors whitespace-nowrap shrink-0 ${
                        offer.isFullyBooked || isOwn
                          ? 'bg-white/[0.08] text-[#8E96A5] group-hover:bg-white/[0.14] group-hover:text-white'
                          : 'bg-[#F2F4F8] text-black group-hover:bg-[#00F0FF]'
                      }`}
                    >
                      {offer.isFullyBooked
                        ? 'View Details'
                        : isOwn
                          ? 'Your Offer'
                          : 'View & Book'}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      <OfferDetailModal
        offerId={selectedOfferId}
        onClose={() => setSelectedOfferId(null)}
      />
    </div>
  );
}
