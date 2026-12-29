import { Component, type ReactNode } from 'react';

// If any component fails, show a reload button instead of a blank page.
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="crash"><h2>Something went wrong / কিছু একটা সমস্যা হয়েছে</h2><button onClick={() => location.reload()}>Reload / আবার লোড করুন</button></div>;
  }
}
