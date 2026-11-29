import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/admin/login-form';
import { getAdminSession } from '@/lib/auth';

export const metadata: Metadata = { title: 'Administrator Sign In', robots: { index: false, follow: false } };

export default async function AdminLoginPage() {
  if (await getAdminSession()) redirect('/admin');
  return (
    <div className="admin-login-page shell">
      <LoginForm />
    </div>
  );
}
