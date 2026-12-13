/**
 * Catches a crash in part of the page (or a lazy chunk that fails to download) and shows nothing
 * there instead of blanking the whole page. `onError` lets the page switch to something simpler.
 */
import { Component } from 'react';

export class FailSafe extends Component<{ onError(): void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
