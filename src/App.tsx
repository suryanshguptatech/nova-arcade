import { Routes, Route } from 'react-router-dom';
import { Home } from './pages/Home';
import { GamePage } from './pages/GamePage';
import { Shop } from './pages/Shop';

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/play/:gameId" element={<GamePage />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </>
  );
}
