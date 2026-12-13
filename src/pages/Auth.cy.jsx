import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import AuthPage from './Auth';

describe('AuthPage Component', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  const mountAuth = () => {
    cy.mount(
      <AuthProvider>
        <MemoryRouter>
          <AuthPage />
        </MemoryRouter>
      </AuthProvider>,
    );
  };

  it('відображає форму входу за замовчуванням', () => {
    mountAuth();
    cy.contains('Weathry').should('be.visible');
    cy.contains('З поверненням').should('be.visible');
    cy.get('#auth-email').should('be.visible');
    cy.get('#auth-password').should('be.visible');
    cy.contains('button[type="submit"]', 'Увійти').should('be.visible');
    cy.contains('Забули пароль?').should('be.visible');
  });

  it('перемикає видимість пароля при кліку на іконку ока', () => {
    mountAuth();
    cy.get('#auth-password').should('have.attr', 'type', 'password');
    cy.get('button[type="button"]').first().click();
    cy.get('#auth-password').should('have.attr', 'type', 'text');
    cy.get('button[type="button"]').first().click();
    cy.get('#auth-password').should('have.attr', 'type', 'password');
  });

  it('перемикається між режимами Входу та Реєстрації', () => {
    mountAuth();
    cy.contains('button', 'Зареєструватися').click();
    cy.contains('Створити акаунт').should('be.visible');
    cy.get('#auth-name').should('be.visible');
    cy.contains('button[type="submit"]', 'Зареєструватися').should('be.visible');

    cy.contains('button', 'Увійти').click();
    cy.contains('З поверненням').should('be.visible');
    cy.get('#auth-name').should('not.exist');
  });

  it('перевіряє валідацію полів та показує повідомлення про помилки', () => {
    mountAuth();

    // Кнопка Google
    cy.contains('Продовжити з Google').click();
    cy.get('[role="alert"]').should('contain', 'Вхід через Google тимчасово недоступний');

    // Режим реєстрації: порожнє ім'я
    cy.contains('button', 'Зареєструватися').click();
    cy.get('button[type="submit"]').click();
    cy.get('[role="alert"]').should('contain', 'Будь ласка, введіть ваше ім’я (мінімум 2 символи)');

    // Некоректний email
    cy.get('#auth-name').type('Дарія');
    cy.get('#auth-email').type('invalid-email');
    cy.get('button[type="submit"]').click();
    cy.get('[role="alert"]').should('contain', 'Будь ласка, введіть коректний email');

    // Занадто короткий пароль
    cy.get('#auth-email').clear().type('test@gmail.com');
    cy.get('#auth-password').type('12345');
    cy.get('button[type="submit"]').click();
    cy.get('[role="alert"]').should('contain', 'Пароль має містити щонайменше 8 символів');
  });

  it('відправляє запит на вхід при валідних даних', () => {
    cy.intercept('POST', '**/api/auth/login', {
      statusCode: 401,
      body: { message: 'Невірні дані' },
    }).as('loginReq');

    mountAuth();

    cy.get('#auth-email').type('test@gmail.com');
    cy.get('#auth-password').type('password123');
    cy.get('button[type="submit"]').click();

    cy.wait('@loginReq');
    cy.get('[role="alert"]').should('contain', 'Невірні дані');
  });
});
