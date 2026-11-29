import {AlertTriangle, RefreshCw} from 'lucide-react';
import {Component, type ErrorInfo, type ReactNode} from 'react';

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{children: ReactNode}, State> {
  state: State = {error: null};

  static getDerivedStateFromError(error: Error): State {
    return {error};
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled render error:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
        <div className="editorial-card max-w-md w-full p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-crimson-soft text-crimson border border-crimson-border mx-auto flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-serif text-lg font-bold text-ink">页面渲染遇到异常</h1>
            <p className="text-xs text-ink-secondary leading-relaxed">
              系统捕获到未预期的界面错误，您的数据未受影响。可以尝试恢复视图或刷新页面。
            </p>
            {this.state.error.message && (
              <p className="mt-2 rounded-xl bg-canvas border border-stone-subtle px-3 py-2 text-[11px] font-mono text-crimson break-all">
                {this.state.error.message}
              </p>
            )}
          </div>
          <div className="flex items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => this.setState({error: null})}
              className="btn-secondary btn-sm"
            >
              尝试恢复
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-primary btn-sm"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>刷新页面</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
