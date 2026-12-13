import { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';

const WeatherContext = createContext(null);

const rawApiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');
const API_BASE_URL = rawApiUrl.endsWith('/api') ? rawApiUrl : `${rawApiUrl}/api`;

const DEFAULT_CITY = {
  name: 'Ужгород',
  country: 'Україна',
  lat: 48.62,
  lon: 22.28,
};

const getCityNameFromObj = (obj) => {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  return obj.name || obj.cityName || obj.city || '';
};

const cleanCityName = (cityInput) => {
  const name = getCityNameFromObj(cityInput);
  if (!name) return '';
  return name.split(',')[0].trim().toLowerCase();
};

export const WeatherProvider = ({ children }) => {
  const { token, isAuthenticated, logout, updateUser } = useAuth();

  const [city, setCityState] = useState(DEFAULT_CITY);
  const [favoriteCities, setFavoriteCities] = useState([]);
  const [tempUnit, setTempUnitState] = useState('C');
  const [windUnit, setWindUnitState] = useState('kmh');
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(false);

  const getAuthHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }),
    [token]
  );

  const resetUserData = useCallback(() => {
    setCityState(DEFAULT_CITY);
    setFavoriteCities([]);
    setTempUnitState('C');
    setWindUnitState('kmh');
    setUserProfile(null);
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      resetUserData();
      setLoading(false);
      return;
    }

    let isCancelled = false;

    async function loadUserData() {
      try {
        setLoading(true);
        const headers = {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        };

        const [userRes, favRes] = await Promise.all([
          fetch(`${API_BASE_URL}/users/me`, { headers }),
          fetch(`${API_BASE_URL}/favorites`, { headers }),
        ]);

        if (isCancelled) return;

        if (userRes.status === 401 || favRes.status === 401) {
          logout();
          return;
        }

        if (userRes.ok) {
          const userData = await userRes.json();
          setUserProfile(userData);
          updateUser(userData);

          setTempUnitState(userData.tempUnit || 'C');
          setWindUnitState(userData.windUnit || 'kmh');

          if (userData.cityName && userData.lat !== undefined && userData.lon !== undefined) {
            setCityState({
              name: String(userData.cityName).split(',')[0].trim(),
              country: userData.country || '',
              lat: Number(userData.lat),
              lon: Number(userData.lon),
            });
          } else {
            setCityState(DEFAULT_CITY);
          }
        } else {
          console.error('Помилка завантаження профілю:', userRes.status);
        }

        if (favRes.ok) {
          const favData = await favRes.json();
          const normalizedFavs = Array.isArray(favData)
            ? favData.map((item) => ({
                ...item,
                name: getCityNameFromObj(item),
              }))
            : [];
          setFavoriteCities(normalizedFavs);
        } else {
          setFavoriteCities([]);
          console.error('Помилка завантаження улюблених міст:', favRes.status);
        }
      } catch (err) {
        if (!isCancelled) {
          console.error('Помилка завантаження даних:', err);
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }

    loadUserData();

    return () => {
      isCancelled = true;
    };
  }, [token, isAuthenticated, logout, resetUserData, updateUser]);

  const updateUserOnServer = async (updates) => {
    if (!token) {
      return { ok: false, message: 'Сесія не знайдена. Увійдіть у свій акаунт.' };
    }

    try {
      const res = await fetch(`${API_BASE_URL}/users/me`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(updates),
      });

      if (res.status === 401) {
        logout();
        return { ok: false, message: 'Термін сесії вийшов. Увійдіть у свій акаунт знову.' };
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, message: data.message || 'Не вдалося оновити налаштування' };
      }

      setUserProfile(data);
      updateUser(data);
      return { ok: true, data };
    } catch (err) {
      console.error('Помилка оновлення профілю на сервері:', err);
      return { ok: false, message: 'Помилка з’єднання із сервером' };
    }
  };

  const setCity = async (newCity) => {
    if (!newCity) return;
    const cityNameRaw = getCityNameFromObj(newCity);
    if (!cityNameRaw) return;

    const formattedCity = {
      name: cityNameRaw.split(',')[0].trim(),
      country: newCity.country || '',
      lat: Number(newCity.lat ?? newCity.latitude ?? DEFAULT_CITY.lat),
      lon: Number(newCity.lon ?? newCity.longitude ?? DEFAULT_CITY.lon),
    };

    setCityState(formattedCity);

    if (token) {
      await updateUserOnServer({
        cityName: formattedCity.name,
        country: formattedCity.country,
        lat: String(formattedCity.lat),
        lon: String(formattedCity.lon),
      });
    }
  };

  const isFavorite = (cityName) => {
    if (!cityName) return false;
    const target = cleanCityName(cityName);
    if (!target) return false;
    return favoriteCities.some((c) => cleanCityName(c) === target);
  };

  const addFavorite = async (cityToAdd) => {
    if (!cityToAdd) return;
    const rawName = getCityNameFromObj(cityToAdd);
    if (!rawName) return;

    const targetName = rawName.split(',')[0].trim();
    if (isFavorite(targetName)) return;

    if (!token) {
      alert('Щоб зберігати улюблені міста, увійдіть у свій акаунт.');
      return;
    }

    const tempId = `temp-${Date.now()}`;
    const newFavObj = {
      name: targetName,
      cityName: targetName,
      country: cityToAdd.country || '',
      lat: String(cityToAdd.lat ?? cityToAdd.latitude ?? 0),
      lon: String(cityToAdd.lon ?? cityToAdd.longitude ?? 0),
    };

    setFavoriteCities((prev) => [...prev, { ...newFavObj, id: tempId }]);

    try {
      const res = await fetch(`${API_BASE_URL}/favorites`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(newFavObj),
      });

      if (res.status === 401) {
        logout();
        return;
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setFavoriteCities((prev) => prev.filter((item) => item.id !== tempId));
        console.error('Не вдалося додати місто:', errData.message || res.status);
        return;
      }

      const savedFav = await res.json();
      const normalizedSaved = {
        ...savedFav,
        name: savedFav.name || savedFav.cityName || targetName,
      };
      setFavoriteCities((prev) =>
        prev.map((item) => (item.id === tempId ? normalizedSaved : item))
      );
    } catch (err) {
      setFavoriteCities((prev) => prev.filter((item) => item.id !== tempId));
      console.error('Помилка відправки в улюблені:', err);
    }
  };

  const removeFavorite = async (cityName) => {
    if (!cityName) return;

    const target = cleanCityName(cityName);
    if (!target) return;

    const previousList = favoriteCities;
    const existing = favoriteCities.find((c) => cleanCityName(c) === target);

    setFavoriteCities((prev) => prev.filter((item) => cleanCityName(item) !== target));

    if (!existing?.id || String(existing.id).startsWith('temp-') || !token) return;

    try {
      const res = await fetch(`${API_BASE_URL}/favorites/${existing.id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });

      if (res.status === 401) {
        logout();
        return;
      }

      if (!res.ok) {
        setFavoriteCities(previousList);
        console.error('Не вдалося видалити місто на сервері:', res.status);
      }
    } catch (err) {
      setFavoriteCities(previousList);
      console.error('Помилка видалення з улюблених:', err);
    }
  };

  const toggleFavorite = async (targetCity) => {
    if (!targetCity) return;
    const rawName = getCityNameFromObj(targetCity);
    if (isFavorite(rawName)) {
      await removeFavorite(rawName);
    } else {
      await addFavorite(targetCity);
    }
  };

  const setTempUnit = async (unit) => {
    const prevUnit = tempUnit;
    setTempUnitState(unit);
    if (token) {
      const result = await updateUserOnServer({ tempUnit: unit });
      if (!result.ok) setTempUnitState(prevUnit);
    }
  };

  const setWindUnit = async (unit) => {
    const prevUnit = windUnit;
    setWindUnitState(unit);
    if (token) {
      const result = await updateUserOnServer({ windUnit: unit });
      if (!result.ok) setWindUnitState(prevUnit);
    }
  };

  const toggleNotification = async (key, currentValue) => {
    const updatedValue = !currentValue;
    setUserProfile((prev) => ({ ...(prev || {}), [key]: updatedValue }));
    if (token) {
      const result = await updateUserOnServer({ [key]: updatedValue });
      if (!result.ok) {
        setUserProfile((prev) => ({ ...(prev || {}), [key]: currentValue }));
      }
    }
  };

  const updateAvatar = async (base64Image) => {
    const prevAvatar = userProfile?.avatar || '';
    setUserProfile((prev) => ({ ...(prev || {}), avatar: base64Image }));
    if (token) {
      const result = await updateUserOnServer({ avatar: base64Image });
      if (!result.ok) {
        setUserProfile((prev) => ({ ...(prev || {}), avatar: prevAvatar }));
      }
    }
  };

  return (
    <WeatherContext.Provider
      value={{
        city,
        setCity,
        tempUnit,
        setTempUnit,
        windUnit,
        setWindUnit,
        favoriteCities,
        addFavorite,
        removeFavorite,
        isFavorite,
        toggleFavorite,
        userProfile,
        setUserProfile,
        toggleNotification,
        updateAvatar,
        loading,
      }}
    >
      {children}
    </WeatherContext.Provider>
  );
};

export const useWeather = () => {
  const context = useContext(WeatherContext);
  if (!context) {
    throw new Error('useWeather має використовуватися всередині WeatherProvider');
  }
  return context;
};