import { useEffect, useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  LogIn,
  LogOut,
  Menu,
  RotateCcw,
  X,
} from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { useApp } from '../../context/MemberContext.tsx';
import { api } from '../../lib/api.ts';
import { Avatar } from '../ui/Avatar.tsx';
import { ConfirmDialog } from '../ui/Modal.tsx';

const NAV_ITEMS = [
  { to: '/', label: 'Skill Marketplace', end: true },
  { to: '/wallet', label: 'Credit Wallet', end: false },
  { to: '/sessions', label: 'My Sessions', end: false },
  { to: '/mentor', label: 'Mentor Desk', end: false },
];

export function Navbar() {
  const {
    members,
    activeMember,
    switchMember,
    refreshAllData,
    showToast,
    firebaseUser,
    handleGoogleSignIn,
    handleGoogleSignOut,
  } = useApp();

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        switcherRef.current &&
        !switcherRef.current.contains(e.target as Node)
      ) {
        setSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const resetMutation = useMutation({
    mutationFn: api.resetDemo,
    onSuccess: async (data) => {
      setResetDialogOpen(false);
      await refreshAllData();
      showToast(
        data.message || 'Demo data reset to initial state.',
        'success',
      );
    },
    onError: (err) => {
      showToast(
        err instanceof Error ? err.message : 'Failed to reset demo data.',
        'error',
      );
    },
  });

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/[0.12] bg-[#14161C]/85 backdrop-blur-md">
        <div className="mx-auto flex h-[60px] max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          {/* Left: Brand Logo + Recessed Segmented Nav */}
          <div className="flex items-center gap-6 lg:gap-10 min-w-0">
            <NavLink
              to="/"
              className="flex items-center gap-2.5 whitespace-nowrap shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A36]"
            >
              <span className="inline-flex items-center justify-center rounded-[4px] bg-[#FF5A36] px-2 py-0.5 font-mono text-xs font-bold tracking-[-0.02em] text-black">
                SS
              </span>
              <span className="font-display text-[1.35rem] font-extrabold tracking-[-0.04em] text-[#F2F4F8]">
                SkillSwap
              </span>
            </NavLink>

            <nav
              aria-label="Primary navigation"
              className="hidden lg:flex items-center gap-1 rounded-[6px] border border-white/[0.12] bg-black/30 p-[3px]"
            >
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `rounded-[4px] px-3 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.05em] transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'border border-white/[0.08] bg-[#1B1E26] text-[#F2F4F8]'
                        : 'border border-transparent text-[#8E96A5] hover:text-[#F2F4F8]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          {/* Right: Terminal Member Switcher, Reset Button, Mandatory Roll Number */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Member Switcher Dropdown */}
            <div className="relative" ref={switcherRef}>
              <button
                type="button"
                onClick={() => setSwitcherOpen((prev) => !prev)}
                aria-expanded={switcherOpen}
                aria-haspopup="listbox"
                aria-label="Switch active demo member"
                className="flex items-center gap-2.5 rounded-[6px] border border-white/[0.12] bg-[#1B1E26] px-2.5 py-1.5 text-left text-xs font-medium text-[#F2F4F8] transition-colors hover:border-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0FF]"
              >
                {activeMember ? (
                  <>
                    <Avatar
                      name={activeMember.name}
                      src={activeMember.avatarUrl}
                      size="xs"
                    />
                    <span className="hidden sm:inline max-w-[115px] truncate text-[12px] font-medium text-[#F2F4F8]">
                      {activeMember.name}
                    </span>
                    <span className="inline-flex items-center rounded-[3px] bg-[#00F0FF] px-1.5 py-0.5 font-mono text-[11px] font-bold text-black tabular-nums whitespace-nowrap">
                      {activeMember.currentBalance} CC
                    </span>
                  </>
                ) : (
                  <span className="font-mono text-[11px] text-[#8E96A5]">
                    LOADING...
                  </span>
                )}
                <ChevronDown className="h-3.5 w-3.5 text-[#8E96A5]" />
              </button>

              {switcherOpen && (
                <div
                  role="listbox"
                  aria-label="Demo member accounts"
                  className="absolute right-0 mt-2 w-72 rounded-[10px] border border-white/[0.14] bg-[#14161C] p-1.5 shadow-2xl"
                >
                  <div className="px-2.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#8E96A5]">
                    Demo Member Accounts
                  </div>
                  <div className="space-y-0.5">
                    {members.map((member) => {
                      const isSelected = activeMember?.id === member.id;
                      return (
                        <button
                          key={member.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            switchMember(member.id);
                            setSwitcherOpen(false);
                            showToast(
                              `Switched active account to ${member.name}.`,
                              'info',
                            );
                          }}
                          className={`flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-left transition-colors ${
                            isSelected
                              ? 'border border-[#00F0FF]/40 bg-[#1B1E26] text-white'
                              : 'border border-transparent text-[#F2F4F8] hover:bg-[#1B1E26]/70'
                          }`}
                        >
                          <Avatar
                            name={member.name}
                            src={member.avatarUrl}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-semibold">
                              {member.name}
                            </div>
                            <div className="font-mono text-[11px] text-[#8E96A5] tabular-nums">
                              {member.currentBalance} credits ·{' '}
                              {member.activeBookingsCount}/3 active
                            </div>
                          </div>
                          {isSelected && (
                            <Check className="h-4 w-4 shrink-0 text-[#00F0FF]" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-1.5 border-t border-white/[0.08] pt-1.5">
                    {firebaseUser ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSwitcherOpen(false);
                          void handleGoogleSignOut();
                        }}
                        className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-2 font-mono text-[11px] text-[#8E96A5] transition-colors hover:bg-[#1B1E26] hover:text-white"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span className="truncate">
                          Sign out ({firebaseUser.email})
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSwitcherOpen(false);
                          void handleGoogleSignIn();
                        }}
                        className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-2 font-mono text-[11px] text-[#8E96A5] transition-colors hover:bg-[#1B1E26] hover:text-white"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        <span>Sign in with Google (Optional Auth)</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Reset Demo Data Button */}
            <button
              type="button"
              onClick={() => setResetDialogOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-[6px] border border-white/[0.12] bg-transparent px-3 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#8E96A5] transition-colors hover:border-white/25 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A36]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset Demo Data</span>
            </button>

            {/* MANDATORY STATIC ROLL NUMBER BADGE — Top-Right Corner (Desktop & Mobile) */}
            <div
              aria-label="Roll Number"
              className="select-none rounded-[4px] border border-dashed border-white/[0.2] px-2.5 py-1 font-mono text-[11px] font-medium text-[#8E96A5] tabular-nums whitespace-nowrap shrink-0"
            >
              Roll No:2601040059
            </div>

            {/* Mobile Hamburger Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              className="inline-flex lg:hidden h-8 w-8 items-center justify-center rounded-[6px] border border-white/[0.12] text-[#8E96A5] hover:bg-[#1B1E26] hover:text-white"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-white/[0.12] bg-[#14161C] px-4 py-3 lg:hidden">
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `rounded-[6px] px-3 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.05em] transition-colors ${
                      isActive
                        ? 'border border-white/[0.1] bg-[#1B1E26] text-white'
                        : 'text-[#8E96A5] hover:bg-[#1B1E26]/60 hover:text-white'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-3 flex items-center justify-between border-t border-white/[0.08] pt-3">
              {activeMember && (
                <span className="font-mono text-xs font-semibold text-[#00F0FF] tabular-nums">
                  {activeMember.name} · {activeMember.currentBalance} CC
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setResetDialogOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-white/[0.14] px-3 py-1.5 font-mono text-[11px] font-semibold uppercase text-[#F2F4F8] hover:bg-[#1B1E26]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Demo Data
              </button>
            </div>
          </div>
        )}
      </header>

      <ConfirmDialog
        open={resetDialogOpen}
        onClose={() => setResetDialogOpen(false)}
        onConfirm={() => resetMutation.mutate()}
        title="Reset Demo Data?"
        message="This will restore all 5 demo members to 10 starting credits, restore the original skill offers and slots, and clear all bookings, reviews, and transaction history in PostgreSQL."
        confirmLabel="Reset Demo Data"
        variant="danger"
        isPending={resetMutation.isPending}
      />
    </>
  );
}
