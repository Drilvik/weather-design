import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { WeatherProvider } from '../context/WeatherContext';
import Profile from './Profile';

const mockUser = {
  name: 'Іван Тест',
  email: 'ivan@example.com',
  badge: '★ Premium',
};

const mockWeatherData = {
  current_weather: {
    temperature: 20,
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
  },
};

describe('Profile Component', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('token', 'test-token');
    localStorage.setItem('user', JSON.stringify(mockUser));

    cy.intercept('GET', '**/api/users/me', {
      statusCode: 200,
      body: mockUser,
    }).as('getMe');

    cy.intercept('PUT', '**/api/users/me', (req) => {
      req.reply({
        statusCode: 200,
        body: { ...mockUser, ...req.body },
      });
    });

    cy.intercept('GET', '**/api/favorites', {
      statusCode: 200,
      body: [],
    }).as('getFavorites');

    cy.intercept('POST', '**/api/favorites', (req) => {
      req.reply({
        statusCode: 201,
        body: { id: 'fav-1', ...req.body },
      });
    }).as('addFavorite');

    cy.intercept('DELETE', '**/api/favorites/*', {
      statusCode: 200,
      body: {},
    }).as('deleteFavorite');

    cy.intercept('GET', '**/v1/forecast*', {
      statusCode: 200,
      body: mockWeatherData,
    }).as('getWeather');
  });

  const mountProfile = () => {
    cy.mount(
      <AuthProvider>
        <MemoryRouter>
          <WeatherProvider>
            <Profile />
          </WeatherProvider>
        </MemoryRouter>
      </AuthProvider>,
    );
  };

  it('відображає дані профілю та панель погоди', () => {
    mountProfile();
    cy.wait(['@getMe', '@getWeather', '@getFavorites']);

    cy.contains('Іван Тест').should('be.visible');
    cy.contains('ivan@example.com').should('be.visible');
    cy.contains('20°C').should('be.visible');
    cy.contains('Прогноз на 7 днів').should('be.visible');
    cy.contains('Список улюблених міст порожній.').should('be.visible');
  });

  it('перемикає одиниці температури з °C на °F', () => {
    mountProfile();
    cy.wait(['@getMe', '@getWeather', '@getFavorites']);

    cy.contains('20°C').should('be.visible');
    cy.contains('button', '°F').click();
    cy.contains('68°F').should('be.visible');
  });

  it('додає місто до улюблених та видаляє його зі списку', () => {
    mountProfile();
    cy.wait(['@getMe', '@getWeather', '@getFavorites']);

    cy.get('button[title="Додати до улюблених"]').click();
    cy.wait('@addFavorite');
    cy.contains('Список улюблених міст порожній.').should('not.exist');
    cy.get('button[title="Видалити зі списку"]').should('be.visible');
    cy.get('button[title="Видалити зі списку"]').click();
    cy.wait('@deleteFavorite');
    cy.contains('Список улюблених міст порожній.').should('be.visible');
  });

  it('відображає картки сповіщень та налаштувань', () => {
    mountProfile();
    cy.wait(['@getMe', '@getWeather', '@getFavorites']);

    cy.contains('Дощ і мокрий сніг').should('be.visible').click();
    cy.contains('Сильний вітер').should('be.visible');
    cy.contains('button', 'м/с').click();
    cy.contains('button', 'Вийти').should('be.visible');
  });
});
