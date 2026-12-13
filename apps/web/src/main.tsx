import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import { startAuth } from './auth';
import { FriendsLayer } from './components/friends/ChallengeToast';
import { Catalogue } from './pages/Catalogue';
import { FriendInvite } from './pages/FriendInvite';
import { NotFound } from './pages/NotFound';
import { LocalGameRoute, OnlineGameRoute } from './pages/PlayRoutes';
import './styles.css';

startAuth();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Catalogue />} />
        <Route path="/play/:variant" element={<LocalGameRoute />} />
        <Route path="/game/:id" element={<OnlineGameRoute />} />
        <Route path="/friend/:code" element={<FriendInvite />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <FriendsLayer />
    </BrowserRouter>
  </StrictMode>,
);
