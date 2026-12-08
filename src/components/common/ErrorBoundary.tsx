import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected application error occurred.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('[Portal ErrorBoundary]', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#FECACA] rounded-lg p-6 shadow-sm space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded bg-[#FEF2F2] text-[#D42026] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display font-bold text-base text-[#0B192C]">
                  Portal Interface Interrupted
                </h1>
                <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                  An error occurred while communicating with Firebase services or rendering this view.
                </p>
              </div>
            </div>

            <div className="p-3 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-mono text-[#991B1B] break-words">
              {this.state.message}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#0B192C] text-white text-xs font-semibold hover:bg-[#1E3E62] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reload Portal
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
