import { zodResolver } from '@hookform/resolvers/zod';
import { type LoginRequest, LoginRequestSchema } from '@sanolet/contracts';
import { AlertCircle } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { BrandLockup } from '@/shared/components/BrandLogo';
import { Button } from '@/shared/components/ui/Button';
import { Card, Input, PasswordInput } from '@/shared/components/ui/primitives';
import { useToast } from '@/shared/components/ui/Toast';
import { mapErrorMessage } from '@/shared/lib/utils';

export function LoginPage() {
  const { loginMutation } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginRequest>({
    resolver: zodResolver(LoginRequestSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = (values: LoginRequest) => {
    loginMutation.mutate(values, {
      onSuccess: (session) => {
        if (session.user.mustChangePassword) {
          toast.info('Please change your temporary password to continue.');
          void navigate('/change-password', { replace: true });
        } else {
          toast.success(`Signed in as ${session.user.name}.`);
          void navigate('/', { replace: true });
        }
      },
    });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
      <Card className="w-full max-w-md p-8">
        <BrandLockup size="lg" heading subtitle="Operations & Dispatch Control" />

        <p className="mt-6 text-sm text-ink-muted">
          Sign in with your individual account to access assigned plant workflows.
        </p>

        {loginMutation.isError && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{mapErrorMessage(loginMutation.error, 'Sign in failed.')}</span>
          </div>
        )}

        <form
          onSubmit={(e) => void handleSubmit(onSubmit)(e)}
          className="mt-5 space-y-4"
          noValidate
        >
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-xs font-semibold text-ink">
              Email address
            </label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="name@sanolet.com"
              aria-invalid={Boolean(errors.email)}
              {...register('email')}
            />
            {errors.email && <p className="text-xs text-danger">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-password" className="block text-xs font-semibold text-ink">
              Password
            </label>
            <PasswordInput
              id="login-password"
              toggleLabel="entry"
              autoComplete="current-password"
              placeholder="Enter your password"
              aria-invalid={Boolean(errors.password)}
              {...register('password')}
            />
            {errors.password && <p className="text-xs text-danger">{errors.password.message}</p>}
          </div>

          <Button type="submit" className="w-full" disabled={loginMutation.isPending}>
            {loginMutation.isPending ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
