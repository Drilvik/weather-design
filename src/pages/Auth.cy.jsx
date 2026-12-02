import { MemoryRouter } from 'react-router-dom';
import AuthPage from './Auth';

describe('AuthPage Component', () => {
  const mountAuth = () => {
    cy.mount(
      <MemoryRouter>
        <AuthPage />
      </MemoryRouter>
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

  it('перевіряє валідацію полів та показує alert-повідомлення', () => {
    mountAuth();
    const alertStub = cy.stub().as('alert');
    cy.on('window:alert', alertStub);

    // Кнопка Google
    cy.contains('Продовжити з Google').click();
    cy.get('@alert').should('have.been.calledWith', 'Вхід через Google тимчасово недоступний');

    // Режим реєстрації: порожнє ім'я
    cy.contains('button', 'Зареєструватися').click();
    cy.get('form').invoke('attr', 'novalidate', true);
    cy.get('button[type="submit"]').click();
    cy.get('@alert').should('have.been.calledWith', "Будь ласка, введіть ваше ім'я!");

    // Некоректний email
    cy.get('#auth-name').type('Дарія');
    cy.get('#auth-email').type('invalid-email');
    cy.get('button[type="submit"]').click();
    cy.get('@alert').should('have.been.calledWith', 'Будь ласка, введіть коректний email (має містити @)!');

    // Занадто короткий пароль
    cy.get('#auth-email').clear().type('test@gmail.com');
    cy.get('#auth-password').type('12345');
    cy.get('button[type="submit"]').click();
    cy.get('@alert').should('have.been.calledWith', 'Пароль має містити щонайменше 8 символів!');
  });

  it('відправляє запит на вхід при валідних даних', () => {
    cy.intercept('POST', '**/api/auth/login', {
      statusCode: 401,
      body: { message: 'Невірні дані' },
    }).as('loginReq');

    mountAuth();
    cy.on('window:alert', cy.stub());

    cy.get('#auth-email').type('test@gmail.com');
    cy.get('#auth-password').type('password123');
    cy.get('button[type="submit"]').click();

    cy.wait('@loginReq');
  });
});