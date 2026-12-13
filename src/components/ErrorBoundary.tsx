import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const raw = error instanceof Error ? error.message : String(error);
    let friendly = raw;
    try {
      const parsed = JSON.parse(raw) as { error?: string; operationType?: string };
      if (parsed && typeof parsed.error === 'string') {
        friendly = parsed.error.includes('Missing or insufficient permissions')
          ? 'ບໍ່ມີສິດເຂົ້າເຖິງຂໍ້ມູນໃນຖານຂໍ້ມູນ ກະລຸນາເຂົ້າສູ່ລະບົບໃໝ່ອີກຄັ້ງ (Permission Denied)'
          : parsed.error;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, errorMessage: friendly };
  }

  componentDidCatch(error: unknown) {
    console.error('Application ErrorBoundary caught:', error);
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F6FBFE] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-sky-200 rounded-3xl p-6 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 mx-auto flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                ເກີດຂໍ້ຜິດພາດໃນການໂຫຼດຂໍ້ມູນ
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed break-words">
                {this.state.errorMessage || 'ກະລຸນາໂຫຼດໜ້າເວັບໃໝ່ອີກຄັ້ງ'}
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>ໂຫຼດໜ້າເວັບໃໝ່ / รีโหลด</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
