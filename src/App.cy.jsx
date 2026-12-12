import App from './App';

const mockUser = {
  name: 'Іван Тест',
  email: 'ivan@example.com',
  badge: '★ Premium',
};

const mockWeatherData = {
  current_weather: {
    temperature: 20,
    windspeed: 14,
    weathercode: 0,
  },
  daily: {
    time: [
      '2026-05-01',
      '2026-05-02',
      '2026-05-03',
      '2026-05-04',
      '2026-05-05',
      '2026-05-06',
      '2026-05-07',
    ],
    temperature_2m_min: [10, 9, 8, 7, 11, 12, 13],
    temperature_2m_max: [20, 18, 15, 12, 19, 21, 22],
    weathercode: [0, 2, 61, 71, 99, 0, 80],
    uv_index_max: [6, 5, 3, 2, 4, 7, 5],
    sunrise: Array(7).fill('2026-05-01T05:30'),
    sunset: Array(7).fill('2026-05-01T20:15'),
  },
};

describe('App Routing', () => {
  beforeEach(() => {
    localStorage.clear();

    cy.intercept('GET', '**/api/users/me', {
      statusCode: 200,
      body: mockUser,
    }).as('getMe');

    cy.intercept('GET', '**/api/favorites', {
      statusCode: 200,
      body: [],
    }).as('getFavorites');

    cy.intercept('GET', '**/v1/forecast*', {
      statusCode: 200,
      body: mockWeatherData,
    }).as('getWeather');

    // Заглушка для Leaflet на сторінці Home
    cy.window().then((win) => {
      const mockMarker = {
        addTo: () => mockMarker,
        bindPopup: () => mockMarker,
        openPopup: () => mockMarker,
        setLatLng: () => mockMarker,
      };
      const mockMap = {
        setView: () => mockMap,
        on: () => {},
        remove: () => {},
      };
      win.L = {
        map: () => mockMap,
        tileLayer: () => ({ addTo: () => {} }),
        marker: () => mockMarker,
      };
    });
  });

  const mountAtRoute = (path) => {
    cy.window().then((win) => {
      win.history.pushState({}, '', path);
    });
    cy.mount(<App />);
  };

  it('відображає сторінку Auth на маршруті /', () => {
    mountAtRoute('/');
    cy.get('form').should('be.visible');
  });

  it('перенаправляє неавторизованого користувача з /profile на /', () => {
    mountAtRoute('/profile');
    cy.location('pathname').should('eq', '/');
  });

  it('відкриває /profile для авторизованого користувача', () => {
    localStorage.setItem('token', 'fake-jwt-token');
    localStorage.setItem('isAuth', 'true');
    localStorage.setItem('user', JSON.stringify(mockUser));

    mountAtRoute('/profile');
    cy.wait('@getWeather');

    cy.location('pathname').should('eq', '/profile');
    cy.contains('Іван Тест').should('be.visible');
  });

  it('відображає сторінку Home на маршруті /home', () => {
    mountAtRoute('/home');
    cy.wait('@getWeather');

    cy.contains('Прогноз на 7 днів').should('be.visible');
  });

  it('відображає сторінку 404 для неіснуючого маршруту', () => {
    mountAtRoute('/some-unknown-page');
    cy.contains('h1', '404').should('be.visible');
  });
});
