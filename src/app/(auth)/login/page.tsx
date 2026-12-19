import { AuthShell } from '@/components/layout/auth-shell'
import { LoginForm } from '@/components/auth/login-form'
import { misePrintReturnPath } from '@/lib/mise-print'

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <AuthShell><LoginForm returnPath={misePrintReturnPath((await searchParams).next)} /></AuthShell>
}
