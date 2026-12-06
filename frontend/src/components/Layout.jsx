import { Link, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <Link to="/" className="flex items-center gap-2">
              <div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-sm">EG</span>
              </div>
              <span className="font-bold text-xl text-gray-900">ExpressGo</span>
            </Link>

            <nav className="flex items-center gap-4">
              <Link to="/" className="text-gray-600 hover:text-primary-600 text-sm font-medium">
                Search Buses
              </Link>
              {user?.role === 'customer' && (
                <Link to="/my-bookings" className="text-gray-600 hover:text-primary-600 text-sm font-medium">
                  My Bookings
                </Link>
              )}
              {user?.role === 'bus_owner' && (
                <Link to="/owner" className="text-gray-600 hover:text-primary-600 text-sm font-medium">
                  My Expresses
                </Link>
              )}
              {user?.role === 'admin' && (
                <Link to="/admin" className="text-gray-600 hover:text-primary-600 text-sm font-medium">
                  Admin
                </Link>
              )}
              {user ? (
                <div className="flex items-center gap-3">
                  <span className="text-sm text-gray-500">{user.full_name}</span>
                  <button onClick={handleLogout} className="btn-secondary text-sm py-1.5">
                    Logout
                  </button>
                </div>
              ) : (
                <Link to="/login" className="btn-primary text-sm py-1.5">
                  Login
                </Link>
              )}
            </nav>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="bg-white border-t border-gray-200 py-6">
        <div className="max-w-7xl mx-auto px-4 text-center text-sm text-gray-500">
          ExpressGo Bus Booking System &mdash; Distributed Microservices Demo
        </div>
      </footer>
    </div>
  );
}
