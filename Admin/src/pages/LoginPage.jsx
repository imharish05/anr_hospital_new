import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { loginAdmin, clearError } from '../redux/slices/authSlice';
import Logo from '../components/Logo';
import { useFormValidation, ERROR_INPUT_CLASS } from '../utils/formValidation';

const LoginPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading, error, isAuthenticated } = useSelector((s) => s.auth);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const { fieldErrors, clearFieldError, validateFields } = useFormValidation();

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/dashboard', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    dispatch(clearError());

    const isValid = validateFields([
      { key: 'email', id: 'admin-email', invalid: !email.trim(), message: 'Email address is required.' },
      { key: 'password', id: 'admin-password', invalid: !password, message: 'Password is required.' },
    ]);
    if (!isValid) return;

    const result = await dispatch(loginAdmin({ email, password }));
    if (loginAdmin.fulfilled.match(result)) {
      navigate('/dashboard', { replace: true });
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gray-50 px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8 bg-white p-8 sm:p-10 rounded-2xl shadow-lg border border-gray-100">
        {/* Logo & Header */}
        <div className="text-center">
          <div className="flex justify-center mb-4">
            <Logo size="lg" />
          </div>
          <h2 className="font-playfair text-2xl sm:text-[32px] font-bold text-gray-900 tracking-tight">
            Admin Sign In
          </h2>
          <p className="font-playfair text-sm text-gray-500 mt-1">
            Welcome to ANR Hospitals
          </p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="mt-8 space-y-6" noValidate>
          {/* Error Message */}
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          <div className="space-y-4">
            {/* Email Field */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1" htmlFor="admin-email">
                Email Address
              </label>
              <div className="relative flex items-center">
                <div className="absolute left-3.5 text-gray-400">
                  <Mail size={18} />
                </div>
                <input
                  id="admin-email"
                  type="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); clearFieldError('email'); }}
                  className={`w-full pl-10 pr-4 py-3 bg-gray-50 border rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#1a175a] focus:bg-white focus:border-transparent transition-all ${fieldErrors.email ? ERROR_INPUT_CLASS : 'border-gray-200'}`}
                  placeholder="Enter your email address"
                  required
                  autoComplete="email"
                />
              </div>
              {fieldErrors.email && <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors.email}</p>}
            </div>

            {/* Password Field */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1" htmlFor="admin-password">
                Password
              </label>
              <div className="relative flex items-center">
                <div className="absolute left-3.5 text-gray-400">
                  <Lock size={18} />
                </div>
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); clearFieldError('password'); }}
                  className={`w-full pl-10 pr-12 py-3 bg-gray-50 border rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#1a175a] focus:bg-white focus:border-transparent transition-all ${fieldErrors.password ? ERROR_INPUT_CLASS : 'border-gray-200'}`}
                  placeholder="Enter your password"
                  required
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 text-gray-400 hover:text-gray-600 p-1"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {fieldErrors.password && <p className="text-xs font-semibold text-red-600 mt-1">{fieldErrors.password}</p>}
            </div>
          </div>

          {/* Submit Button */}
          <div>
            <button
              type="submit"
              disabled={loading}
              id="admin-login-submit"
              className="w-full py-3.5 px-4 bg-[#1a175a] hover:bg-[#120f40] text-white font-semibold text-sm rounded-xl shadow-md transition-colors focus:outline-none focus:ring-2 focus:ring-[#1a175a] focus:ring-offset-2 disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
            >
              {loading ? (
                <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                'Sign In'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default LoginPage;
