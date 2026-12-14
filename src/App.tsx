import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider, useApp } from './context/MemberContext.tsx';
import { Navbar } from './components/layout/Navbar.tsx';
import { ToastContainer } from './components/ui/ToastContainer.tsx';
import { MarketplacePage } from './pages/MarketplacePage.tsx';
import { WalletPage } from './pages/WalletPage.tsx';
import { SessionsPage } from './pages/SessionsPage.tsx';
import { MentorDeskPage } from './pages/MentorDeskPage.tsx';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function AppShell() {
  const { membersError, refreshAllData } = useApp();

  return (
    <div className="min-h-screen flex flex-col text-[#F2F4F8]">
      <Navbar />

      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 sm:px-6 lg:px-8">
        {membersError && (
          <div className="mb-5 flex items-center justify-between rounded-[10px] border border-[#FF5A5A]/30 bg-[#FF5A5A]/10 px-4 py-3 text-sm text-[#FF5A5A]">
            <span>{membersError}</span>
            <button
              type="button"
              onClick={() => void refreshAllData()}
              className="rounded-md bg-[#FF5A5A] px-3 py-1 font-mono text-xs font-semibold uppercase text-black hover:opacity-90"
            >
              Retry
            </button>
          </div>
        )}

        <Routes>
          <Route path="/" element={<MarketplacePage />} />
          <Route path="/wallet" element={<WalletPage />} />
          <Route path="/sessions" element={<SessionsPage />} />
          <Route path="/mentor" element={<MentorDeskPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <footer className="border-t border-white/[0.12] bg-[#14161C] py-2.5">
        <div className="mx-auto flex max-w-[1600px] flex-col items-center justify-between gap-2 px-4 font-mono text-[11px] text-[#8E96A5] sm:flex-row sm:px-6 lg:px-8">
          <span>SkillSwap · Peer-to-Peer Skill-Sharing Marketplace</span>
          <span className="tabular-nums">Roll Number: 2601040059</span>
        </div>
      </footer>

      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppProvider>
          <AppShell />
        </AppProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
