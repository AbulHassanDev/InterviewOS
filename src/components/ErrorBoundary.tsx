import React from 'react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('InterviewOS ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FFFFFF] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#E8EAED] rounded-xl p-8 shadow-editorial">
            <h1 className="font-display text-xl font-medium text-[#121317]">Something went wrong</h1>
            <p className="mt-2 text-sm text-[#5F6368] leading-relaxed">
              The interface encountered an unexpected issue. Your saved data remains secure in your account.
            </p>
            <p className="mt-4 p-3 rounded-md bg-[#F8F9FA] border border-[#E8EAED] text-xs font-mono text-[#5F6368] break-words">
              {this.state.errorMessage.slice(0, 320)}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                window.location.reload();
              }}
              className="mt-6 px-4 py-2 bg-[#121317] text-[#F8F9FA] text-sm font-medium rounded-md hover:bg-[#292524] transition-colors"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
