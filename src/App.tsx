/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MotionConfig } from 'motion/react';
import { FinanceProvider, useFinance } from './store/FinanceContext';
import { Layout } from './components/Layout';
import { FirstRun } from './pages/FirstRun';
import { HomePage } from './pages/HomePage';
import { ActivityPage } from './pages/ActivityPage';
import { SubscriptionsPage } from './pages/SubscriptionsPage';
import { BudgetsPage } from './pages/BudgetsPage';
import { InsightsPage } from './pages/InsightsPage';
import { LucentAiPage } from './pages/LucentAiPage';
import { SettingsPage } from './pages/SettingsPage';
import { TransactionModal } from './components/TransactionModal';
import { SubscriptionModal } from './components/SubscriptionModal';
import { CsvToolsModal } from './components/CsvToolsModal';
import { ShowMathModal } from './components/ShowMathModal';
import { ToastHost } from './components/ToastHost';
import { StartupSequence } from './components/StartupSequence';

function LucentShell() {
  const { data, page, corrupted } = useFinance();

  if (corrupted || !data.initialized) {
    return (
      <>
        <StartupSequence />
        <FirstRun />
        <ToastHost />
      </>
    );
  }

  return (
    <>
      <StartupSequence />
      <Layout>
        {page === 'home' && <HomePage />}
        {page === 'activity' && <ActivityPage />}
        {page === 'subscriptions' && <SubscriptionsPage />}
        {page === 'budgets' && <BudgetsPage />}
        {page === 'insights' && <InsightsPage />}
        {page === 'ai' && <LucentAiPage />}
        {page === 'settings' && <SettingsPage />}
      </Layout>

      <TransactionModal />
      <SubscriptionModal />
      <CsvToolsModal />
      <ShowMathModal />
      <ToastHost />
    </>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <FinanceProvider>
        <LucentShell />
      </FinanceProvider>
    </MotionConfig>
  );
}
