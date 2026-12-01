import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-light-surface text-light-on-surface flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-DEFAULT bg-light-surface-container-lowest border border-light-outline-variant p-8 flex flex-col gap-4 text-center">
            <span className="material-symbols-outlined text-headline-lg text-light-error mx-auto" aria-hidden="true">
              error_outline
            </span>
            <h1 className="font-headline text-title-lg text-light-on-surface">
              কিছু একটা সমস্যা হয়েছে
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              অপ্রত্যাশিত ত্রুটির কারণে পেজটি লোড হতে পারেনি। অনুগ্রহ করে রিলোড করে আবার চেষ্টা করুন।
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-2 inline-flex items-center justify-center rounded-sm bg-light-primary text-light-on-primary px-6 py-2.5 font-label text-label-md hover:bg-light-primary-container transition-colors cursor-pointer"
            >
              পুনরায় চেষ্টা করুন
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
