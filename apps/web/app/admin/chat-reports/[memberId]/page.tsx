import { AdminChatReportsPage } from '../../../../components/admin/admin-chat-reports-page';

export default async function AdminAccountChatReports({
  params,
}: {
  params: Promise<{ memberId: string }>;
}) {
  const { memberId } = await params;
  return <AdminChatReportsPage memberId={memberId} />;
}
