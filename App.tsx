import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider } from './contexts/AppContext.tsx';
import { MainLayout } from './layouts/MainLayout.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { ExploreIndiaPage } from './pages/ExploreIndiaPage.tsx';
import { StateDetailPage } from './pages/StateDetailPage.tsx';
import { CityDetailPage } from './pages/CityDetailPage.tsx';
import { SearchResultsPage } from './pages/SearchResultsPage.tsx';
import { JourneyDetailsPage } from './pages/JourneyDetailsPage.tsx';
import { SeatSelectionPage } from './pages/SeatSelectionPage.tsx';
import { PassengerDetailsPage } from './pages/PassengerDetailsPage.tsx';
import { PaymentPage } from './pages/PaymentPage.tsx';
import { TicketConfirmationPage } from './pages/TicketConfirmationPage.tsx';
import { LiveTrackingPage } from './pages/LiveTrackingPage.tsx';
import { UserDashboardPage } from './pages/UserDashboardPage.tsx';
import { CancellationPage } from './pages/CancellationPage.tsx';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const handler = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  return (
    <AppProvider>
      <BrowserRouter>
        <ScrollToTop />
        {quotaExceeded && (
          <div
            role="alert"
            className="sticky top-0 z-50 bg-amber-50 border-b border-amber-300 px-4 py-3 text-center text-xs sm:text-sm text-amber-950"
          >
            This app&apos;s Google Maps key has reached its daily quota. Switch to a personal API key to continue:{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline text-amber-900 hover:text-amber-700"
            >
              How to switch API keys
            </a>
          </div>
        )}
        <Routes>
          <Route element={<MainLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/explore" element={<ExploreIndiaPage />} />
            <Route path="/states/:stateCode" element={<StateDetailPage />} />
            <Route path="/cities/:citySlug" element={<CityDetailPage />} />
            <Route path="/search" element={<SearchResultsPage />} />
            <Route path="/journey/:serviceId" element={<JourneyDetailsPage />} />
            <Route path="/booking/seats/:serviceId" element={<SeatSelectionPage />} />
            <Route path="/booking/passengers" element={<PassengerDetailsPage />} />
            <Route path="/booking/payment" element={<PaymentPage />} />
            <Route path="/booking/confirmation/:pnr" element={<TicketConfirmationPage />} />
            <Route path="/live-tracking" element={<LiveTrackingPage />} />
            <Route path="/dashboard" element={<UserDashboardPage />} />
            <Route path="/cancellations" element={<CancellationPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
