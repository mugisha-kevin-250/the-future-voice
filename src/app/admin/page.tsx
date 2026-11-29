import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AdminDashboard } from '@/components/admin/admin-dashboard';
import { getAdminSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Administrator Dashboard', robots: { index: false, follow: false } };

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ youtube?: string }>;
}) {
  if (!(await getAdminSession())) redirect('/admin/login');
  const params = await searchParams;
  return <AdminDashboard oauthStatus={params.youtube || ''} />;
}
