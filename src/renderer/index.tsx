import { createRoot } from 'react-dom/client';
import App from './App';
import CompanionTheme from './theme';

const container = document.getElementById('root') as HTMLElement;
const root = createRoot(container);
root.render(
  <CompanionTheme>
    <App />
  </CompanionTheme>,
);
