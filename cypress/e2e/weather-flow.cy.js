const mockUser = {
  id: 1,
  name: 'Іван Тест',
  email: 'ivan@example.com',
  badge: '★ Premium',
};

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'access-control-allow-headers': 'Content-Type, Authorization',
};

const parseBody = (body) => {
  if (!body) return {};
  return typeof body === 'string' ? JSON.parse(body) : body;
};

const mockWeatherData = {
  current_weather: {
    temperature: 20,
    windspeed: 14,
    weathercode: 0,
  },
  daily: {
    time: Array.from({ length: 16 }, (_, i) => {
      const day = String(i + 1).padStart(2, '0');
      return `2026-05-${day}`;
    }),
    temperature_2m_min: [10, 9, 8, 7, 11, 12, 13, 12, 11, 10, 9, 12, 13, 14, 15, 11],
    temperature_2m_max: [20, 18, 15, 12, 19, 21, 22, 21, 20, 18, 17, 22, 24, 25, 26, 20],
    weathercode: [0, 2, 61, 71, 99, 0, 80, 0, 1, 3, 61, 0, 0, 2, 0, 80],
    uv_index_max: Array(16).fill(5),
    sunrise: Array(16).fill('2026-05-01T05:30'),
    sunset: Array(16).fill('2026-05-01T20:15'),
  },
};

describe('E2E: Основний сценарій роботи з погодою', () => {
  let favorites;
  let currentUser;

  const visitAuthorized = (path) => {
    cy.visit(path, {
      onBeforeLoad(win) {
        win.localStorage.setItem('token', 'fake-jwt-token');
        win.localStorage.setItem('isAuth', 'true');
        win.localStorage.setItem('user', JSON.stringify(currentUser));
      },
    });
  };

  beforeEach(() => {
    favorites = [];
    currentUser = { ...mockUser };
    cy.clearLocalStorage();

    cy.intercept('OPTIONS', '**/api/**', {
      statusCode: 204,
      headers: corsHeaders,
    });

    cy.intercept('GET', '**/v1/forecast*', {
      statusCode: 200,
      body: mockWeatherData,
    }).as('getWeather');

    cy.intercept('GET', '**/v1/search*', {
      statusCode: 200,
      body: {
        results: [
          {
            name: 'Київ',
            admin1: 'Київ',
            country: 'Україна',
            latitude: 50.45,
            longitude: 30.52,
          },
        ],
      },
    }).as('searchCity');

    cy.intercept('GET', '**/api/users/me', (req) => {
      req.reply({ statusCode: 200, headers: corsHeaders, body: currentUser });
    }).as('getMe');

    cy.intercept('PUT', '**/api/users/me', (req) => {
      currentUser = { ...currentUser, ...parseBody(req.body) };
      req.reply({ statusCode: 200, headers: corsHeaders, body: currentUser });
    }).as('updateMe');

    cy.intercept('GET', '**/api/favorites', (req) => {
      req.reply({ statusCode: 200, headers: corsHeaders, body: favorites });
    }).as('getFavorites');

    cy.intercept('POST', '**/api/favorites', (req) => {
      const created = { id: `fav-${favorites.length + 1}`, ...parseBody(req.body) };
      favorites.push(created);
      req.reply({ statusCode: 201, headers: corsHeaders, body: created });
    }).as('addFavorite');

    cy.intercept('DELETE', '**/api/favorites/*', (req) => {
      const param = decodeURIComponent(req.url.split('/').pop());
      favorites = favorites.filter((item) => String(item.id) !== param && item.name !== param);
      req.reply({ statusCode: 200, headers: corsHeaders, body: {} });
    }).as('deleteFavorite');
  });

  it('шукає місто на головній і зберігає вибір при переході на прогноз та профіль', () => {
    visitAuthorized('/home');
    cy.wait(['@getWeather', '@getMe', '@getFavorites']);

    cy.get('input[placeholder="Оберіть місто..."]').type('Київ');
    cy.wait('@searchCity');
    cy.contains('li', 'Київ').click();
    cy.contains('h2', 'Київ').should('be.visible');

    cy.get('a[href="/forecast"]').first().click();
    cy.location('pathname').should('eq', '/forecast');
    cy.contains('Прогноз на 30 днів').should('be.visible');
    cy.contains('Київ, Україна').should('be.visible');

    cy.get('a[href="/profile"]').first().click();
    cy.location('pathname').should('eq', '/profile');
    cy.contains('h2', 'Київ').should('be.visible');
  });

  it('додає місто до улюблених на головній та видаляє його у профілі', () => {
    visitAuthorized('/home');
    cy.wait(['@getWeather', '@getMe', '@getFavorites']);
    cy.contains('Прогноз на 7 днів').should('be.visible');
    cy.wait(300);

    cy.get('button[title="Додати в улюблені"]').click();
    cy.wait('@addFavorite').its('response.statusCode').should('eq', 201);
    cy.get('button[title="Видалити з улюблених"]').should('be.visible');

    cy.get('a[href="/profile"]').first().click();
    cy.location('pathname').should('eq', '/profile');
    cy.contains('Список улюблених міст порожній.').should('not.exist');

    cy.get('button[title="Видалити зі списку"]').first().click();
    cy.wait('@deleteFavorite').its('response.statusCode').should('eq', 200);
    cy.contains('Список улюблених міст порожній.').should('be.visible');
  });

  it('змінює одиниці вимірювання та сповіщення у профілі', () => {
    visitAuthorized('/profile');
    cy.wait(['@getMe', '@getWeather', '@getFavorites']);

    cy.contains('20°C').should('be.visible');
    cy.contains('button', '°F').click();
    cy.wait('@updateMe');
    cy.contains('68°F').should('be.visible');

    cy.contains('button', 'м/с').click();
    cy.wait('@updateMe');
    cy.contains('Дощ і мокрий сніг').click();
    cy.wait('@updateMe');
    cy.contains('Сильний вітер').should('be.visible');
  });

  it('відображає сторінку 404 для неіснуючої адреси', () => {
    cy.visit('/unknown-weather-route');
    cy.contains('h1', '404').should('be.visible');
  });
});
