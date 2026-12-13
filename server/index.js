require('dotenv').config();
const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const pool = require('./db');

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const JWT_SECRET = process.env.JWT_SECRET;
const ALLOWED_ORIGINS = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (!JWT_SECRET) {
  console.error('ПОМИЛКА: не задано JWT_SECRET у файлі server/.env');
  process.exit(1);
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Middleware
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || ALLOWED_ORIGINS.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Доступ заборонено політикою CORS'));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));

// Перетворення рядка з таблиці users у формат, який очікує фронтенд
const formatUser = (row) => ({
  id: String(row.id),
  name: row.name,
  email: row.email,
  badge: row.badge || 'Premium',
  joinedYear: row.created_at
    ? String(new Date(row.created_at).getFullYear())
    : String(new Date().getFullYear()),
  tempUnit: row.temp_unit || 'C',
  windUnit: row.wind_unit || 'kmh',
  cityName: row.city_name || 'Ужгород',
  country: row.country || 'Україна',
  lat: String(row.lat ?? '48.62'),
  lon: String(row.lon ?? '22.28'),
  avatar: row.avatar || '',
  notifRain: Boolean(row.notif_rain),
  notifWind: Boolean(row.notif_wind),
  notifMorning: Boolean(row.notif_morning),
  notifUv: Boolean(row.notif_uv),
});

// Перетворення рядка з таблиці favorites у формат, який очікує фронтенд
const formatFavorite = (row) => ({
  id: String(row.id),
  userId: String(row.user_id),
  name: row.name,
  cityName: row.name,
  country: row.country || '',
  lat: String(row.lat),
  lon: String(row.lon),
});

// Middleware для перевірки JWT-токена
const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Немає токена авторизації' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const userId = Number(decoded.userId);

    if (!Number.isInteger(userId) || userId <= 0 || userId > 2147483647) {
      return res.status(401).json({ message: 'Невалідний токен авторизації' });
    }

    req.userId = userId;
    next();
  } catch {
    return res.status(401).json({ message: 'Невалідний або прострочений токен' });
  }
};

// Реєстрація
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, username, email, password } = req.body || {};
    const finalName = typeof (name || username) === 'string' ? (name || username).trim() : '';
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!finalName || !normalizedEmail || typeof password !== 'string' || !password) {
      return res.status(400).json({ message: 'Заповніть усі обов’язкові поля' });
    }

    if (finalName.length < 2 || finalName.length > 60) {
      return res.status(400).json({ message: 'Ім’я має містити від 2 до 60 символів' });
    }

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({ message: 'Введіть коректний email' });
    }

    if (password.length < 8) {
      return res.status(400).json({ message: 'Пароль має містити щонайменше 8 символів' });
    }

    const [existingUsers] = await pool.query(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      [normalizedEmail]
    );

    if (existingUsers.length > 0) {
      return res.status(409).json({ message: 'Користувач із таким email вже існує' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const [result] = await pool.query(
      `INSERT INTO users (name, email, password)
       VALUES (?, ?, ?)`,
      [finalName, normalizedEmail, hashedPassword]
    );

    const [createdRows] = await pool.query(
      'SELECT * FROM users WHERE id = ? LIMIT 1',
      [result.insertId]
    );

    const user = formatUser(createdRows[0]);
    const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '7d' });

    return res.status(201).json({ token, user });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Користувач із таким email вже існує' });
    }
    console.error('Помилка реєстрації:', err);
    return res.status(500).json({ message: 'Помилка сервера при реєстрації' });
  }
});

// Вхід
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!normalizedEmail || typeof password !== 'string' || !password) {
      return res.status(400).json({ message: 'Введіть email та пароль' });
    }

    const [rows] = await pool.query(
      'SELECT * FROM users WHERE email = ? LIMIT 1',
      [normalizedEmail]
    );

    if (rows.length === 0) {
      return res.status(401).json({ message: 'Невірний email або пароль' });
    }

    const dbUser = rows[0];
    const isMatch = await bcrypt.compare(password, dbUser.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Невірний email або пароль' });
    }

    const user = formatUser(dbUser);
    const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '7d' });

    return res.json({ token, user });
  } catch (err) {
    console.error('Помилка входу:', err);
    return res.status(500).json({ message: 'Помилка сервера при вході' });
  }
});

// Отримати профіль поточного користувача
app.get('/api/users/me', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM users WHERE id = ? LIMIT 1',
      [req.userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Користувача не знайдено' });
    }

    return res.json(formatUser(rows[0]));
  } catch (err) {
    console.error('Помилка отримання профілю:', err);
    return res.status(500).json({ message: 'Помилка сервера при отриманні профілю' });
  }
});

// Оновити профіль поточного користувача (лише дозволені поля)
app.put('/api/users/me', authMiddleware, async (req, res) => {
  try {
    const body = req.body || {};
    const fields = [];
    const values = [];

    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 60) {
        return res.status(400).json({ message: 'Некоректне ім’я користувача' });
      }
      fields.push('name = ?');
      values.push(body.name.trim());
    }

    if (body.tempUnit !== undefined) {
      if (!['C', 'F'].includes(body.tempUnit)) {
        return res.status(400).json({ message: 'tempUnit має бути C або F' });
      }
      fields.push('temp_unit = ?');
      values.push(body.tempUnit);
    }

    if (body.windUnit !== undefined) {
      if (!['kmh', 'ms'].includes(body.windUnit)) {
        return res.status(400).json({ message: 'windUnit має бути kmh або ms' });
      }
      fields.push('wind_unit = ?');
      values.push(body.windUnit);
    }

    if (body.cityName !== undefined) {
      if (typeof body.cityName !== 'string' || !body.cityName.trim()) {
        return res.status(400).json({ message: 'Некоректна назва міста' });
      }
      fields.push('city_name = ?');
      values.push(body.cityName.trim());
    }

    if (body.country !== undefined) {
      if (typeof body.country !== 'string') {
        return res.status(400).json({ message: 'Некоректна назва країни' });
      }
      fields.push('country = ?');
      values.push(body.country.trim());
    }

    if (body.lat !== undefined) {
      const latNum = Number(body.lat);
      if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
        return res.status(400).json({ message: 'Некоректна широта (lat)' });
      }
      fields.push('lat = ?');
      values.push(latNum);
    }

    if (body.lon !== undefined) {
      const lonNum = Number(body.lon);
      if (!Number.isFinite(lonNum) || lonNum < -180 || lonNum > 180) {
        return res.status(400).json({ message: 'Некоректна довгота (lon)' });
      }
      fields.push('lon = ?');
      values.push(lonNum);
    }

    if (body.avatar !== undefined) {
      if (
        typeof body.avatar !== 'string' ||
        (body.avatar !== '' && !body.avatar.startsWith('data:image/'))
      ) {
        return res.status(400).json({ message: 'Аватар має бути зображенням у форматі base64' });
      }
      fields.push('avatar = ?');
      values.push(body.avatar);
    }

    const notifMap = {
      notifRain: 'notif_rain',
      notifWind: 'notif_wind',
      notifMorning: 'notif_morning',
      notifUv: 'notif_uv',
    };

    for (const [jsKey, dbCol] of Object.entries(notifMap)) {
      if (body[jsKey] !== undefined) {
        if (typeof body[jsKey] !== 'boolean') {
          return res.status(400).json({ message: `Поле ${jsKey} має бути булевим значенням` });
        }
        fields.push(`${dbCol} = ?`);
        values.push(body[jsKey] ? 1 : 0);
      }
    }

    if (fields.length === 0) {
      return res.status(400).json({ message: 'Немає валідних полів для оновлення' });
    }

    values.push(req.userId);
    const [updateResult] = await pool.query(
      `UPDATE users SET ${fields.join(', ')} WHERE id = ?`,
      values
    );

    if (updateResult.affectedRows === 0) {
      return res.status(404).json({ message: 'Користувача не знайдено' });
    }

    const [rows] = await pool.query(
      'SELECT * FROM users WHERE id = ? LIMIT 1',
      [req.userId]
    );

    return res.json(formatUser(rows[0]));
  } catch (err) {
    console.error('Помилка оновлення профілю:', err);
    return res.status(500).json({ message: 'Помилка сервера при оновленні профілю' });
  }
});

// Отримати улюблені міста поточного користувача
app.get('/api/favorites', authMiddleware, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM favorites WHERE user_id = ? ORDER BY created_at ASC',
      [req.userId]
    );

    return res.json(rows.map(formatFavorite));
  } catch (err) {
    console.error('Помилка отримання улюблених міст:', err);
    return res.status(500).json({ message: 'Помилка сервера при отриманні улюблених міст' });
  }
});

// Додати місто в улюблені
app.post('/api/favorites', authMiddleware, async (req, res) => {
  try {
    const { name, cityName, country, lat, lon } = req.body || {};
    const rawName = typeof (name || cityName) === 'string' ? (name || cityName).trim() : '';
    const finalName = rawName.split(',')[0].trim();

    if (!finalName) {
      return res.status(400).json({ message: 'Вкажіть назву міста' });
    }

    const latNum = Number(lat);
    const lonNum = Number(lon);
    if (
      !Number.isFinite(latNum) ||
      latNum < -90 ||
      latNum > 90 ||
      !Number.isFinite(lonNum) ||
      lonNum < -180 ||
      lonNum > 180
    ) {
      return res.status(400).json({ message: 'Некоректні координати міста' });
    }

    const [existing] = await pool.query(
      'SELECT id, name FROM favorites WHERE user_id = ?',
      [req.userId]
    );

    const normalizedTarget = finalName.toLowerCase();
    const isDuplicate = existing.some(
      (item) => String(item.name || '').split(',')[0].trim().toLowerCase() === normalizedTarget
    );

    if (isDuplicate) {
      return res.status(409).json({ message: 'Це місто вже є в улюблених' });
    }

    const cleanCountry = typeof country === 'string' ? country.trim() : '';

    const [result] = await pool.query(
      `INSERT INTO favorites (user_id, name, country, lat, lon)
       VALUES (?, ?, ?, ?, ?)`,
      [req.userId, finalName, cleanCountry, latNum, lonNum]
    );

    const [createdRows] = await pool.query(
      'SELECT * FROM favorites WHERE id = ? LIMIT 1',
      [result.insertId]
    );

    return res.status(201).json(formatFavorite(createdRows[0]));
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Це місто вже є в улюблених' });
    }
    console.error('Помилка додавання міста:', err);
    return res.status(500).json({ message: 'Помилка сервера при додаванні міста' });
  }
});

// Видалити місто з улюблених
app.delete('/api/favorites/:id', authMiddleware, async (req, res) => {
  try {
    const favoriteId = Number(req.params.id);
    if (!Number.isInteger(favoriteId) || favoriteId <= 0) {
      return res.status(400).json({ message: 'Некоректний ID міста' });
    }

    const [result] = await pool.query(
      'DELETE FROM favorites WHERE id = ? AND user_id = ?',
      [favoriteId, req.userId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Місто не знайдено' });
    }

    return res.json({ message: 'Місто видалено' });
  } catch (err) {
    console.error('Помилка видалення міста:', err);
    return res.status(500).json({ message: 'Помилка сервера при видаленні міста' });
  }
});

app.get('/', (req, res) => {
  res.json({ status: 'ok', service: 'weathry-api' });
});

async function initDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT NOT NULL AUTO_INCREMENT,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(255) NOT NULL,
      password VARCHAR(255) NOT NULL,
      badge VARCHAR(50) NOT NULL DEFAULT 'Premium',
      temp_unit ENUM('C','F') NOT NULL DEFAULT 'C',
      wind_unit ENUM('kmh','ms') NOT NULL DEFAULT 'kmh',
      city_name VARCHAR(100) NOT NULL DEFAULT 'Ужгород',
      country VARCHAR(100) NOT NULL DEFAULT 'Україна',
      lat DECIMAL(9,6) NOT NULL DEFAULT 48.620000,
      lon DECIMAL(9,6) NOT NULL DEFAULT 22.280000,
      avatar MEDIUMTEXT,
      notif_rain TINYINT(1) NOT NULL DEFAULT 1,
      notif_wind TINYINT(1) NOT NULL DEFAULT 1,
      notif_morning TINYINT(1) NOT NULL DEFAULT 1,
      notif_uv TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY email (email)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS favorites (
      id INT NOT NULL AUTO_INCREMENT,
      user_id INT NOT NULL,
      name VARCHAR(100) NOT NULL,
      country VARCHAR(100) NOT NULL DEFAULT '',
      lat DECIMAL(9,6) NOT NULL,
      lon DECIMAL(9,6) NOT NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY unique_user_city (user_id, name),
      CONSTRAINT fk_favorites_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

// Запуск сервера після перевірки підключення до MySQL
async function startServer() {
  try {
    await pool.query('SELECT 1');
    await initDatabase();
    console.log('Підключення до MySQL та перевірка таблиць успішні');

    app.listen(PORT, () => {
      console.log(`Сервер успішно запущено на порті ${PORT}`);
    });
  } catch (err) {
    console.error('Не вдалося підключитись до MySQL:', err.message);
    process.exit(1);
  }
}

startServer();