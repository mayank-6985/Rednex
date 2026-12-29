import { zodResolver } from '@hookform/resolvers/zod';
import { type ChangePasswordRequest, ChangePasswordRequestSchema } from '@sanolet/contracts';
import { AlertCircle, KeyRound } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { BrandLockup } from '@/shared/components/BrandLogo';
import { Button } from '@/shared/components/ui/Button';
import { Card, Input } from '@/shared/components/ui/primitives';
import { useToast } from '@/shared/components/ui/Toast';
import { mapErrorMessage } from '@/shared/lib/utils';

export function ChangePasswordPage() {
  const { changePasswordMutation } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ChangePasswordRequest>({
    resolver: zodResolver(ChangePasswordRequestSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });

  const onSubmit = (values: ChangePasswordRequest) => {
    changePasswordMutation.mutate(values, {
      onSuccess: () => {
        toast.success('Password updated successfully.');
        void navigate('/', { replace: true });
      },
    });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
      <Card className="w-full max-w-md p-8">
        <BrandLockup
          size="md"
          subtitle="Operations & Dispatch Control"
          className="mb-6 pb-5 border-b border-border-subtle"
        />
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-soft text-primary">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-xl font-bold tracking-tight text-ink">Change your password</h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Set a new password (10+ characters with uppercase, lowercase, number, and symbol) before
          continuing.
        </p>

        {changePasswordMutation.isError && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{mapErrorMessage(changePasswordMutation.error)}</span>
          </div>
        )}

        <form
          onSubmit={(e) => void handleSubmit(onSubmit)(e)}
          className="mt-5 space-y-4"
          noValidate
        >
          <div className="space-y-1.5">
            <label htmlFor="current-password" className="block text-xs font-semibold text-ink">
              Current password
            </label>
            <Input
              id="current-password"
              type="password"
              autoComplete="current-password"
              aria-invalid={Boolean(errors.currentPassword)}
              {...register('currentPassword')}
            />
            {errors.currentPassword && (
              <p className="text-xs text-danger">{errors.currentPassword.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="new-password" className="block text-xs font-semibold text-ink">
              New password
            </label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.newPassword)}
              {...register('newPassword')}
            />
            {errors.newPassword && (
              <p className="text-xs text-danger">{errors.newPassword.message}</p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={changePasswordMutation.isPending}>
            {changePasswordMutation.isPending ? 'Updating...' : 'Update password'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
