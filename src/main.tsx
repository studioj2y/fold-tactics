import { render } from 'preact';
import './style.css';
import { App } from './ui/App';

const root = document.getElementById('app');
if (root) {
  render(<App />, root);
}
