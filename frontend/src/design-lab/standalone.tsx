// Entrada independente do laboratório de design (prévia hospedada ou aberta localmente, sem API).
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import DesignLab from './DesignLab';
import '../styles/global.css';

createRoot(document.getElementById('root')!).render(<StrictMode><DesignLab standalone /></StrictMode>);
