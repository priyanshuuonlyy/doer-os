import type { DashboardBootstrapPayload } from '../../../shared/contracts/dashboard-contract';

export async function fetchDashboardBootstrap(): Promise<DashboardBootstrapPayload> {
  const response = await fetch('/api/dashboard/bootstrap', {
    credentials: 'include',
  });

  if (!response.ok) {
    throw new Error(`Failed to bootstrap dashboard: ${response.status}`);
  }

  return response.json();
}
