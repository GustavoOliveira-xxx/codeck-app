import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import LabV2 from './LabV2';

createRoot(document.getElementById('root')!).render(<StrictMode><LabV2 standalone /></StrictMode>);
