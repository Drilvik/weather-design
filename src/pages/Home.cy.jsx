import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { WeatherProvider } from '../context/WeatherContext';
import Home from './Home';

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

describe('Home Component', () => {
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

    // Заглушка для Leaflet, щоб карта не тягнула зовнішні скрипти під час тесту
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

  const mountHome = () => {
    cy.mount(
      <AuthProvider>
        <MemoryRouter>
          <WeatherProvider>
            <Home />
          </WeatherProvider>
        </MemoryRouter>
      </AuthProvider>,
    );
  };

  it('відображає поточну погоду, прогноз на 7 днів та статистику', () => {
    cy.intercept('GET', '**/v1/forecast*', {
      statusCode: 200,
      body: mockWeatherData,
    }).as('getWeather');

    mountHome();
    cy.wait('@getWeather');

    cy.contains('20°').should('be.visible');
    cy.contains('Ясно').should('be.visible');
    cy.contains('Прогноз на 7 днів').should('be.visible');
    cy.contains('Швидкість вітру').should('be.visible');
    cy.contains('14').should('be.visible');
    cy.contains('УФ Індекс').should('be.visible');
    cy.contains('Схід та Захід Сонця').should('be.visible');
  });

  it('додає та видаляє місто з улюблених', () => {
    cy.intercept('GET', '**/v1/forecast*', {
      statusCode: 200,
      body: mockWeatherData,
    }).as('getWeather');

    mountHome();
    cy.wait(['@getWeather', '@getFavorites']);

    cy.contains('button', '🤍').click();
    cy.wait('@addFavorite');
    cy.contains('button', '❤️').should('be.visible').click();
    cy.wait('@deleteFavorite');
    cy.contains('button', '🤍').should('be.visible');
  });

  it('шукає місто через пошук та обирає його зі списку', () => {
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

    mountHome();
    cy.wait('@getWeather');

    cy.get('input[placeholder="Оберіть місто..."]').type('Київ');
    cy.wait('@searchCity');

    cy.contains('li', 'Київ').click();
    cy.contains('h2', 'Київ').should('be.visible');
  });

  it('відображає повідомлення про помилку при збої API', () => {
    cy.intercept('GET', '**/v1/forecast*', {
      statusCode: 500,
      body: { error: true },
    }).as('getWeatherError');

    mountHome();
    cy.wait('@getWeatherError');

    cy.contains('Помилка:').should('be.visible');
  });
});
