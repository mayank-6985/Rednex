import { ClipboardList } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useStages } from '@/features/workflow/hooks/useStages';
import { Card } from '@/shared/components/ui/primitives';

export function OrdersPlaceholderPage() {
  const [searchParams] = useSearchParams();
  const stageKey = searchParams.get('stage');
  const { stages } = useStages(Boolean(stageKey));
  const stage = stages.find((s) => s.key === stageKey);

  return (
    <Card className="mx-auto max-w-2xl p-8 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
        <ClipboardList className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-xl font-bold tracking-tight text-ink">
        {stage ? `${stage.label} Orders` : 'Sales Orders'}
      </h1>
      <p className="mt-2 text-sm text-ink-muted">
        {stage
          ? `Filtered route ready for the ${stage.label} stage (Step ${stage.sequence}).`
          : 'The full Orders CRUD module is scheduled for the next delivery phase.'}
      </p>
      <Link
        to="/"
        className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
      >
        Back to Dashboard
      </Link>
    </Card>
  );
}
