import { AdminGamePage } from '../../../../components/admin/admin-game-page';

export default async function AdminGame({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <AdminGamePage slug={slug} />;
}
