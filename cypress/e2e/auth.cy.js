/* global expect */
const mockUser = {
  id: 1,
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

describe('E2E: Авторизація та захист маршрутів', () => {
  beforeEach(() => {
    cy.clearLocalStorage();

    cy.intercept('GET', '**/v1/forecast*', {
      statusCode: 200,
      body: mockWeatherData,
    }).as('getWeather');

    cy.intercept('GET', '**/api/users/me', {
      statusCode: 200,
      body: mockUser,
    }).as('getMe');

    cy.intercept('GET', '**/api/favorites', {
      statusCode: 200,
      body: [],
    }).as('getFavorites');
  });

  it('перенаправляє неавторизованого користувача з /profile на сторінку входу', () => {
    cy.visit('/profile');
    cy.location('pathname').should('eq', '/');
    cy.contains('З поверненням').should('be.visible');
  });

  it('перевіряє валідацію форми та перемикання видимості пароля', () => {
    cy.visit('/');

    cy.get('#auth-password').should('have.attr', 'type', 'password');
    cy.get('button[aria-label="Показати пароль"]').click();
    cy.get('#auth-password').should('have.attr', 'type', 'text');

    cy.contains('Продовжити з Google').click();
    cy.get('[role="alert"]').should('contain', 'Вхід через Google тимчасово недоступний');

    cy.contains('button', 'Зареєструватися').click();
    cy.contains('Створити акаунт').should('be.visible');

    cy.get('button[type="submit"]').click();
    cy.get('[role="alert"]').should('contain', 'Будь ласка, введіть ваше ім’я (мінімум 2 символи)');

    cy.get('#auth-name').type('Дарія');
    cy.get('#auth-email').type('wrong-email');
    cy.get('button[type="submit"]').click();
    cy.get('[role="alert"]').should('contain', 'Будь ласка, введіть коректний email');

    cy.get('#auth-email').clear().type('daria@example.com');
    cy.get('#auth-password').type('12345');
    cy.get('button[type="submit"]').click();
    cy.get('[role="alert"]').should('contain', 'Пароль має містити щонайменше 8 символів');
  });

  it('реєструє нового користувача і перенаправляє на /home', () => {
    cy.intercept('POST', '**/api/auth/register', {
      statusCode: 201,
      body: {
        token: 'fake-register-token',
        user: { name: 'Дарія Лаврюк', email: 'daria@example.com', badge: '★ Premium' },
      },
    }).as('registerReq');

    cy.visit('/');
    cy.contains('button', 'Зареєструватися').click();

    cy.get('#auth-name').type('Дарія Лаврюк');
    cy.get('#auth-email').type('daria@example.com');
    cy.get('#auth-password').type('password123');
    cy.get('button[type="submit"]').click();

    cy.wait('@registerReq');
    cy.location('pathname').should('eq', '/home');
    cy.wait('@getWeather');
    cy.contains('Прогноз на 7 днів').should('be.visible');

    cy.window().then((win) => {
      expect(win.localStorage.getItem('token')).to.eq('fake-register-token');
    });
  });

  it('виконує вхід, перехід у профіль та вихід з акаунту', () => {
    cy.intercept('POST', '**/api/auth/login', {
      statusCode: 200,
      body: {
        token: 'fake-login-token',
        user: mockUser,
      },
    }).as('loginReq');

    cy.visit('/');
    cy.get('#auth-email').type('ivan@example.com');
    cy.get('#auth-password').type('password123');
    cy.get('button[type="submit"]').click();

    cy.wait('@loginReq');
    cy.location('pathname').should('eq', '/home');
    cy.wait('@getWeather');

    cy.get('a[href="/profile"]').first().click();
    cy.location('pathname').should('eq', '/profile');
    cy.contains('Іван Тест').should('be.visible');
    cy.contains('ivan@example.com').should('be.visible');

    cy.contains('button', 'Вийти').click();
    cy.location('pathname').should('eq', '/');

    cy.window().then((win) => {
      expect(win.localStorage.getItem('token')).to.be.null;
    });
  });
});
