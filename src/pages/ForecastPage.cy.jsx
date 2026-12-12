import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { WeatherProvider } from '../context/WeatherContext';
import ForecastPage from './ForecastPage';

const mockWeatherData = {
  current_weather: {
    temperature: 22,
    weathercode: 0,
  },
  daily: {
    time: Array.from({ length: 16 }, (_, i) => {
      const day = String(i + 1).padStart(2, '0');
      return `2026-05-${day}`;
    }),
    temperature_2m_min: [12, 10, 8, 5, 11, 13, 14, 12, 11, 10, 9, 12, 13, 14, 15, 11],
    temperature_2m_max: [22, 19, 15, 10, 20, 23, 25, 21, 20, 18, 17, 22, 24, 25, 26, 20],
    weathercode: [0, 2, 61, 71, 99, 0, 80, 0, 1, 3, 61, 0, 0, 2, 0, 80],
    uv_index_max: Array(16).fill(5),
    sunrise: Array(16).fill('2026-05-01T05:30'),
    sunset: Array(16).fill('2026-05-01T20:15'),
  },
};

describe('ForecastPage Component', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('token', 'test-token');

    cy.intercept('GET', '**/api/users/me', {
      statusCode: 200,
      body: {},
    });

    cy.intercept('PUT', '**/api/users/me', (req) => {
      req.reply({ statusCode: 200, body: req.body });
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
  });

  const mountForecast = () => {
    cy.mount(
      <AuthProvider>
        <MemoryRouter>
          <WeatherProvider>
            <ForecastPage />
          </WeatherProvider>
        </MemoryRouter>
      </AuthProvider>,
    );
  };

  it('відображає прогноз на 7 та 30 днів після завантаження даних', () => {
    cy.intercept('GET', '**/v1/forecast*', {
      statusCode: 200,
      body: mockWeatherData,
    }).as('getWeather');

    mountForecast();
    cy.wait('@getWeather');

    cy.contains('Прогноз на 7 днів').should('be.visible');
    cy.contains('Прогноз на 30 днів').should('be.visible');
    cy.contains('22°').should('be.visible');
    cy.contains('Ясно').should('be.visible');
    cy.contains('Сьогодні').should('be.visible');
    cy.contains('дощових').should('be.visible');
    cy.contains('ясних').should('be.visible');
  });

  it('додає та видаляє місто з улюблених', () => {
    cy.intercept('GET', '**/v1/forecast*', {
      statusCode: 200,
      body: mockWeatherData,
    }).as('getWeather');

    mountForecast();
    cy.wait(['@getWeather', '@getFavorites']);

    cy.contains('button', '🤍').click();
    cy.wait('@addFavorite');
    cy.contains('button', '❤️').should('be.visible');
    cy.contains('button', '❤️').click();
    cy.wait('@deleteFavorite');
    cy.contains('button', '🤍').should('be.visible');
  });

  it('шукає місто через пошуковий рядок та обирає його зі списку', () => {
    cy.intercept('GET', '**/v1/forecast*', {
      statusCode: 200,
      body: mockWeatherData,
    }).as('getWeather');

    cy.intercept('GET', '**/v1/search*', {
      statusCode: 200,
      body: {
        results: [
          {
            name: 'Львів',
            admin1: 'Львівська область',
            country: 'Україна',
            latitude: 49.84,
            longitude: 24.03,
          },
        ],
      },
    }).as('searchCity');

    mountForecast();
    cy.wait('@getWeather');

    cy.get('input[placeholder="Оберіть місто..."]').type('Львів');
    cy.wait('@searchCity');

    cy.contains('li', 'Львів').click();
    cy.contains('Львів, Україна').should('be.visible');
  });

  it('відображає повідомлення про помилку при збої API', () => {
    cy.intercept('GET', '**/v1/forecast*', {
      statusCode: 500,
      body: { error: true },
    }).as('getWeatherError');

    mountForecast();
    cy.wait('@getWeatherError');

    cy.contains('Помилка:').should('be.visible');
  });
});
