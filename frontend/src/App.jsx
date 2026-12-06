import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Search from './pages/Search';
import SeatSelection from './pages/SeatSelection';
import Payment from './pages/Payment';
import MyBookings from './pages/MyBookings';
import OwnerDashboard from './pages/OwnerDashboard';
import AdminDashboard from './pages/AdminDashboard';

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex justify-center p-12">Loading...</div>;
  if (!user) return <Navigate to="/login" />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Layout />}>
        <Route index element={<Search />} />
        <Route path="seats/:expressId" element={
          <ProtectedRoute roles={['customer']}>
            <SeatSelection />
          </ProtectedRoute>
        } />
        <Route path="payment/:bookingId" element={
          <ProtectedRoute roles={['customer']}>
            <Payment />
          </ProtectedRoute>
        } />
        <Route path="my-bookings" element={
          <ProtectedRoute roles={['customer']}>
            <MyBookings />
          </ProtectedRoute>
        } />
        <Route path="owner" element={
          <ProtectedRoute roles={['bus_owner', 'admin']}>
            <OwnerDashboard />
          </ProtectedRoute>
        } />
        <Route path="admin" element={
          <ProtectedRoute roles={['admin']}>
            <AdminDashboard />
          </ProtectedRoute>
        } />
      </Route>
    </Routes>
  );
}
