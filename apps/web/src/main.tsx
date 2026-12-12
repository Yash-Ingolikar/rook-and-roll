import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import { Catalogue } from './pages/Catalogue';
import { EvolutionGame } from './pages/EvolutionGame';
import { NotFound } from './pages/NotFound';
import { TerritoryGame } from './pages/TerritoryGame';
import { UnoGame } from './pages/UnoGame';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Catalogue />} />
        <Route path="/play/evolution" element={<EvolutionGame />} />
        <Route path="/play/uno" element={<UnoGame />} />
        <Route path="/play/territory" element={<TerritoryGame />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
