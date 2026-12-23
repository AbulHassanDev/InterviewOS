import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  scope?: 'application' | 'view';
  resetKey?: string | number;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  errorRef: string;
}

function makeErrorRef(): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `ERR-${rand}`;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, State> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '', errorRef: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected rendering error occurred.',
      errorRef: makeErrorRef(),
    };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '', errorRef: '' });
    }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(
      `[InterviewOS ErrorBoundary:${this.props.scope || 'application'}:${this.state.errorRef}]`,
      error,
      info.componentStack
    );
  }

  render() {
    if (this.state.hasError) {
      const isViewScope = this.props.scope === 'view';
      return (
        <div
          className={
            isViewScope
              ? 'min-h-[360px] flex items-center justify-center p-6'
              : 'min-h-screen bg-[#FFFFFF] flex items-center justify-center p-6'
          }
          role="alert"
        >
          <div className="max-w-lg w-full bg-white border border-[#E8EAED] rounded-xl p-8 shadow-editorial">
            <div className="flex items-center justify-between gap-3">
              <h1 className="font-display text-xl font-medium text-[#121317]">
                {isViewScope ? 'This view could not load' : 'Something went wrong'}
              </h1>
              {this.state.errorRef && (
                <span className="font-mono text-[11px] text-[#5F6368]">{this.state.errorRef}</span>
              )}
            </div>
            <p className="mt-2 text-sm text-[#5F6368] leading-relaxed">
              {isViewScope
                ? 'Your navigation and saved workspace data remain intact. Retry this section or switch to another view.'
                : 'The interface encountered an unexpected issue. Your saved data remains safe in your account.'}
            </p>
            <p className="mt-4 p-3 rounded-md bg-[#F8F9FA] border border-[#E8EAED] text-xs font-mono text-[#5F6368] break-words">
              {this.state.errorMessage.slice(0, 320)}
            </p>
            <div className="mt-6 flex items-center gap-3">
              {isViewScope && (
                <button
                  type="button"
                  onClick={() => this.setState({ hasError: false, errorMessage: '', errorRef: '' })}
                  className="px-4 py-2 bg-[#121317] text-[#F8F9FA] text-sm font-medium rounded-md hover:bg-[#292524] transition-colors"
                >
                  Retry view
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, errorMessage: '', errorRef: '' });
                  window.location.reload();
                }}
                className={
                  isViewScope
                    ? 'px-4 py-2 bg-[#F8F9FA] border border-[#DADCE0] text-[#121317] text-sm font-medium rounded-md hover:bg-[#F1F3F4] transition-colors'
                    : 'px-4 py-2 bg-[#121317] text-[#F8F9FA] text-sm font-medium rounded-md hover:bg-[#292524] transition-colors'
                }
              >
                Reload Application
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
