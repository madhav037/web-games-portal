import { AdminAnalytics } from '../../../components/admin/analytics/admin-analytics';
import { analyticsRange } from '../../../lib/admin-analytics';

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string | string[] }>;
}) {
  return <AdminAnalytics range={analyticsRange((await searchParams).days)} />;
}
