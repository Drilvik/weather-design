import { MemoryRouter } from 'react-router-dom';
import NotFound from './NotFound';

describe('NotFound Component', () => {
  it('відображає заголовок 404 та посилання на головну', () => {
    cy.mount(
      <MemoryRouter>
        <NotFound />
      </MemoryRouter>
    );

    cy.contains('h1', '404').should('be.visible');
    cy.contains('a', 'Повернутися на Головну')
      .should('be.visible')
      .and('have.attr', 'href', '/home');
  });
});