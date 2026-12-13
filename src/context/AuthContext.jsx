import { createContext, useContext, useState, useCallback } from 'react';

const AuthContext = createContext(null);

const rawApiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');
const API_BASE = rawApiUrl.endsWith('/api') ? rawApiUrl : `${rawApiUrl}/api`;
const API_URL = `${API_BASE}/auth`;

const readStoredUser = () => {
  try {
    const raw = localStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem('token') || null);
  const [user, setUser] = useState(() => readStoredUser());
  const [isLoading, setIsLoading] = useState(false);

  const isAuthenticated = Boolean(token);

  const saveSession = useCallback((data, fallbackName) => {
    const nextToken = data.token || null;
    const nextUser = data.user || (fallbackName ? { name: fallbackName } : null);

    if (nextToken) {
      localStorage.setItem('token', nextToken);
      localStorage.setItem('isAuth', 'true');
    }

    if (nextUser) {
      localStorage.setItem('user', JSON.stringify(nextUser));
      localStorage.setItem('username', nextUser.name || fallbackName || '');
      localStorage.setItem('userBadge', nextUser.badge || 'Premium');
    }

    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const updateUser = useCallback((updatedUser) => {
    setUser(updatedUser);
    if (updatedUser) {
      localStorage.setItem('user', JSON.stringify(updatedUser));
      if (updatedUser.name) {
        localStorage.setItem('username', updatedUser.name);
      }
    } else {
      localStorage.removeItem('user');
      localStorage.removeItem('username');
    }
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('isAuth');
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('username');
    localStorage.removeItem('userBadge');
    setToken(null);
    setUser(null);
  }, []);

  const register = useCallback(
    async (name, email, password) => {
      setIsLoading(true);
      try {
        const response = await fetch(`${API_URL}/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, password }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          return { ok: false, message: data.message || 'Помилка реєстрації' };
        }

        saveSession(data, name);
        return { ok: true };
      } catch (error) {
        console.error(error);
        return {
          ok: false,
          message: 'Не вдалося з’єднатися з сервером. Перевірте, чи запущено сервер.',
        };
      } finally {
        setIsLoading(false);
      }
    },
    [saveSession]
  );

  const login = useCallback(
    async (email, password) => {
      setIsLoading(true);
      try {
        const response = await fetch(`${API_URL}/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          return { ok: false, message: data.message || 'Невірний email або пароль' };
        }

        saveSession(data, email.split('@')[0]);
        return { ok: true };
      } catch (error) {
        console.error(error);
        return {
          ok: false,
          message: 'Не вдалося з’єднатися з сервером. Перевірте, чи запущено сервер.',
        };
      } finally {
        setIsLoading(false);
      }
    },
    [saveSession]
  );

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthenticated,
        isLoading,
        login,
        register,
        logout,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth має використовуватися всередині AuthProvider');
  }
  return context;
};