import React from 'react';

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      error: null,
    };
  }

  static getDerivedStateFromError(error) {
    return {
      error,
    };
  }

  componentDidCatch(error) {
    console.error('Doer UI crashed:', error);
  }

  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    return (
      <div className="app-error-shell">
        <div className="app-error-card">
          <span className="mono-kicker">Recovery mode</span>
          <h1>Doer hit a client-side render problem.</h1>
          <p>
            The dashboard did not load correctly in this browser session. You can
            reload the app or reset the saved local dashboard state.
          </p>

          <div className="app-error-actions">
            <button
              className="source-action"
              onClick={() => window.location.reload()}
              type="button"
            >
              Reload app
            </button>
            <button
              className="source-action source-action-ghost"
              onClick={this.props.onReset}
              type="button"
            >
              Reset saved state
            </button>
          </div>

          <pre className="app-error-meta">
            {this.state.error?.message ?? 'Unknown dashboard error'}
          </pre>
        </div>
      </div>
    );
  }
}

export default AppErrorBoundary;
