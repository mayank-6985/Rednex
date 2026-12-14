import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './Button';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Intentionally suppress raw stack traces in production UI.
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="mx-auto mt-10 max-w-md rounded-2xl border border-danger-border bg-danger-soft p-6 text-center"
        >
          <AlertTriangle className="mx-auto h-8 w-8 text-danger" />
          <h2 className="mt-3 text-base font-semibold text-ink">Something went wrong</h2>
          <p className="mt-1 text-sm text-ink-muted">
            An unexpected display error occurred. Reload this section to continue.
          </p>
          <Button
            variant="danger"
            size="sm"
            className="mt-4"
            onClick={() => this.setState({ hasError: false })}
          >
            <RefreshCw className="h-4 w-4" /> Try again
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
